use crate::models::PortInfo;
use crate::runner::ProcessManager;
use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};
use std::process::Command;
use std::sync::Arc;
use std::thread;
use std::time::Duration;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter};

pub fn spawn_monitor(app: AppHandle, pm: Arc<ProcessManager>) {
    thread::spawn(move || {
        let mut sys = System::new();
        let mut had_active = false;

        loop {
            let active = pm.active_root_pids();
            if active.is_empty() {
                if had_active {
                    had_active = false;
                    let snapshot = pm.get_snapshot();
                    crate::tray::update_tray_display(&app, &snapshot);
                    let _ = app.emit("dashboard-metrics", &snapshot);
                }
                thread::sleep(Duration::from_secs(2));
                continue;
            }
            had_active = true;

            sys.refresh_processes_specifics(
                ProcessesToUpdate::All,
                true,
                ProcessRefreshKind::nothing().with_cpu().with_memory(),
            );

            // 构建 ppid -> children 映射
            let mut children_map: HashMap<u32, Vec<u32>> = HashMap::new();
            let mut proc_stats: HashMap<u32, (f32, f64)> = HashMap::new();

            for (pid, process) in sys.processes() {
                let pid_u32 = pid.as_u32();
                let mem_mb = process.memory() as f64 / (1024.0 * 1024.0);
                proc_stats.insert(pid_u32, (process.cpu_usage(), mem_mb));
                if let Some(parent) = process.parent() {
                    children_map
                        .entry(parent.as_u32())
                        .or_default()
                        .push(pid_u32);
                }
            }

            let mut run_trees: HashMap<String, HashSet<u32>> = HashMap::new();
            let mut pid_to_run: HashMap<u32, String> = HashMap::new();
            let mut all_pids: Vec<u32> = Vec::new();

            for (run_id, root_pid) in &active {
                let mut tree = HashSet::new();
                let mut queue = VecDeque::new();
                if proc_stats.contains_key(root_pid) {
                    tree.insert(*root_pid);
                    queue.push_back(*root_pid);
                }
                while let Some(cur) = queue.pop_front() {
                    if let Some(children) = children_map.get(&cur) {
                        for &ch in children {
                            if tree.insert(ch) {
                                queue.push_back(ch);
                            }
                        }
                    }
                }
                for &p in &tree {
                    pid_to_run.insert(p, run_id.clone());
                    all_pids.push(p);
                }
                run_trees.insert(run_id.clone(), tree);
            }

            let ports_by_pid = query_listening_ports(&all_pids);

            let mut metrics_update: HashMap<String, (f32, f64, usize, Vec<PortInfo>)> =
                HashMap::new();

            for (run_id, tree) in run_trees {
                let mut cpu_sum = 0.0f32;
                let mut mem_sum = 0.0f64;
                let mut port_dedup: BTreeMap<u16, PortInfo> = BTreeMap::new();

                for pid in &tree {
                    if let Some((c, m)) = proc_stats.get(pid) {
                        cpu_sum += *c;
                        mem_sum += *m;
                    }
                    if let Some(plist) = ports_by_pid.get(pid) {
                        for pinfo in plist {
                            port_dedup.entry(pinfo.port).or_insert_with(|| pinfo.clone());
                        }
                    }
                }

                let cpu_rounded = (cpu_sum * 10.0).round() / 10.0;
                let mem_rounded = (mem_sum * 10.0).round() / 10.0;
                let ports: Vec<PortInfo> = port_dedup.into_values().collect();
                metrics_update.insert(run_id, (cpu_rounded, mem_rounded, tree.len(), ports));
            }

            pm.update_metrics(metrics_update);
            let snapshot = pm.get_snapshot();
            crate::tray::update_tray_display(&app, &snapshot);
            let _ = app.emit("dashboard-metrics", &snapshot);

            thread::sleep(Duration::from_secs(2));
        }
    });
}

#[cfg(unix)]
fn query_listening_ports(pids: &[u32]) -> HashMap<u32, Vec<PortInfo>> {
    if pids.is_empty() {
        return HashMap::new();
    }
    let pid_arg = pids
        .iter()
        .map(|p| p.to_string())
        .collect::<Vec<_>>()
        .join(",");

    let output = match Command::new("lsof")
        .args(["-nP", "-a", "-p", &pid_arg, "-iTCP", "-sTCP:LISTEN", "-F", "pn"])
        .output()
    {
        Ok(out) => out,
        Err(_) => return HashMap::new(),
    };

    // lsof 在无匹配套接字时返回退出码 1 与空 stdout，属于正常现象
    let stdout = String::from_utf8_lossy(&output.stdout);
    parse_lsof_pn_output(&stdout)
}

#[cfg(not(unix))]
fn query_listening_ports(_pids: &[u32]) -> HashMap<u32, Vec<PortInfo>> {
    HashMap::new()
}

#[cfg(unix)]
pub fn kill_port(port: u16) -> Result<Vec<u32>, String> {
    if port == 0 {
        return Err("端口号必须大于 0".to_string());
    }
    let listen_spec = format!("-iTCP:{}", port);
    let mut output = Command::new("lsof")
        .args(["-nP", &listen_spec, "-sTCP:LISTEN", "-t"])
        .output()
        .map_err(|e| format!("执行 lsof 失败: {}", e))?;

    let mut stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if stdout.is_empty() {
        let any_spec = format!("-i:{}", port);
        output = Command::new("lsof")
            .args(["-nP", &any_spec, "-t"])
            .output()
            .map_err(|e| format!("执行 lsof 失败: {}", e))?;
        stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    }

    let self_pid = std::process::id();
    let mut pids: Vec<u32> = stdout
        .lines()
        .filter_map(|line| line.trim().parse::<u32>().ok())
        .filter(|&pid| pid != self_pid)
        .collect();
    pids.sort_unstable();
    pids.dedup();

    if pids.is_empty() {
        return Err(format!("端口 {} 当前没有被其他进程占用", port));
    }

    for &pid in &pids {
        unsafe {
            libc::kill(pid as libc::pid_t, libc::SIGTERM);
        }
    }

    thread::sleep(Duration::from_millis(120));

    for &pid in &pids {
        let alive = unsafe { libc::kill(pid as libc::pid_t, 0) == 0 };
        if alive {
            unsafe {
                libc::kill(pid as libc::pid_t, libc::SIGKILL);
            }
        }
    }

    Ok(pids)
}

#[cfg(not(unix))]
pub fn kill_port(_port: u16) -> Result<Vec<u32>, String> {
    Err("当前平台暂不支持按端口杀死进程".to_string())
}

pub fn parse_lsof_pn_output(output: &str) -> HashMap<u32, Vec<PortInfo>> {
    let mut result: HashMap<u32, Vec<PortInfo>> = HashMap::new();
    let mut current_pid: Option<u32> = None;

    for raw_line in output.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        if let Some(pid_str) = line.strip_prefix('p') {
            current_pid = pid_str.parse::<u32>().ok();
        } else if let Some(addr_str) = line.strip_prefix('n') {
            if let Some(pid) = current_pid {
                if let Some((host_raw, port_str)) = addr_str.rsplit_once(':') {
                    if let Ok(port) = port_str.parse::<u16>() {
                        let cleaned_host = host_raw.trim_matches(|c| c == '[' || c == ']');
                        let host = match cleaned_host {
                            "*" | "0.0.0.0" | "::" | "" => "localhost".to_string(),
                            other => other.to_string(),
                        };
                        let entry = result.entry(pid).or_default();
                        if !entry.iter().any(|p| p.port == port) {
                            entry.push(PortInfo {
                                port,
                                host,
                                protocol: "TCP".to_string(),
                                pid,
                            });
                        }
                    }
                }
            }
        }
    }

    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_lsof_pn_output_ipv4_ipv6_wildcard() {
        let sample = "\
p1234
f11
n*:5173
f12
n127.0.0.1:3000
p5678
f20
n[::1]:8080
f21
n[::]:9000
";
        let map = parse_lsof_pn_output(sample);
        assert_eq!(map.get(&1234).unwrap().len(), 2);
        assert_eq!(map.get(&1234).unwrap()[0].port, 5173);
        assert_eq!(map.get(&1234).unwrap()[0].host, "localhost");
        assert_eq!(map.get(&1234).unwrap()[1].port, 3000);
        assert_eq!(map.get(&1234).unwrap()[1].host, "127.0.0.1");

        let p5678 = map.get(&5678).unwrap();
        assert_eq!(p5678.len(), 2);
        assert_eq!(p5678[0].port, 8080);
        assert_eq!(p5678[0].host, "::1");
        assert_eq!(p5678[1].port, 9000);
        assert_eq!(p5678[1].host, "localhost");
    }
}
