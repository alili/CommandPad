use crate::models::{
    DashboardSnapshot, LogLine, LogStream, PortInfo, RunInstanceInfo, RunStatus, StartCommandPayload,
};
use chrono::Utc;
use std::collections::{HashMap, VecDeque};
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;
use uuid::Uuid;

#[cfg(unix)]
use std::os::unix::process::CommandExt;

const MAX_LOG_LINES: usize = 3000;
static LOG_SEQ: AtomicU64 = AtomicU64::new(1);
static LOGIN_PATH_CACHE: OnceLock<String> = OnceLock::new();

pub fn get_login_path() -> &'static str {
    LOGIN_PATH_CACHE.get_or_init(|| {
        #[cfg(unix)]
        {
            let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string());
            if let Ok(out) = Command::new(&shell)
                .args(["-lc", "printf '%s' \"$PATH\""])
                .output()
            {
                if out.status.success() {
                    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    if !s.is_empty() {
                        return s;
                    }
                }
            }
            let current = std::env::var("PATH").unwrap_or_default();
            let home = std::env::var("HOME").unwrap_or_default();
            format!(
                "{}:/opt/homebrew/bin:/usr/local/bin:{}/.cargo/bin:{}/Library/pnpm",
                current, home, home
            )
        }
        #[cfg(not(unix))]
        {
            std::env::var("PATH").unwrap_or_default()
        }
    })
}

pub struct ManagedProcess {
    pub info: RunInstanceInfo,
    #[allow(dead_code)]
    pub child: Arc<Mutex<Option<Child>>>,
    pub stdin: Arc<Mutex<Option<ChildStdin>>>,
    pub logs: Arc<Mutex<VecDeque<LogLine>>>,
    pub stop_requested: Arc<AtomicBool>,
}

pub struct ProcessManager {
    runs: Arc<Mutex<HashMap<String, ManagedProcess>>>,
    order: Arc<Mutex<Vec<String>>>,
    notify_on_finish: Arc<AtomicBool>,
}

impl ProcessManager {
    pub fn new(notify_on_finish: bool) -> Self {
        Self {
            runs: Arc::new(Mutex::new(HashMap::new())),
            order: Arc::new(Mutex::new(Vec::new())),
            notify_on_finish: Arc::new(AtomicBool::new(notify_on_finish)),
        }
    }

    pub fn set_notify_on_finish(&self, enabled: bool) {
        self.notify_on_finish.store(enabled, Ordering::SeqCst);
    }

    pub fn start_command(
        &self,
        app: &AppHandle,
        payload: StartCommandPayload,
    ) -> Result<RunInstanceInfo, String> {
        let cwd_path = Path::new(&payload.cwd);
        if !cwd_path.exists() || !cwd_path.is_dir() {
            return Err(format!("工作路径不存在或不是文件夹: {}", payload.cwd));
        }

        let trimmed_cmd = payload.command.trim();
        if trimmed_cmd.is_empty() {
            return Err("执行命令不能为空".to_string());
        }
        let trimmed_args = payload.args.trim();
        let display_cmd = if trimmed_args.is_empty() {
            trimmed_cmd.to_string()
        } else {
            format!("{} {}", trimmed_cmd, trimmed_args)
        };

        let mut cmd = if payload.use_shell {
            #[cfg(unix)]
            {
                let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string());
                let mut c = Command::new(shell);
                c.arg("-c").arg(&display_cmd);
                c
            }
            #[cfg(not(unix))]
            {
                let mut c = Command::new("cmd");
                c.arg("/C").arg(&display_cmd);
                c
            }
        } else {
            let parsed_args = if trimmed_args.is_empty() {
                Vec::new()
            } else {
                shell_words::split(trimmed_args)
                    .map_err(|e| format!("参数解析失败，请检查引号匹配: {}", e))?
            };
            let mut c = Command::new(trimmed_cmd);
            c.args(parsed_args);
            c
        };

        cmd.current_dir(&payload.cwd)
            .env("PATH", get_login_path())
            .env("FORCE_COLOR", "1")
            .env("CLICOLOR_FORCE", "1")
            .env("TERM", "xterm-256color")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        for env_var in &payload.env {
            let key = env_var.key.trim();
            if !key.is_empty() {
                cmd.env(key, &env_var.value);
            }
        }

        #[cfg(unix)]
        cmd.process_group(0);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("启动指令失败 ({}): {}", display_cmd, e))?;

        let pid = child.id();
        let stdin = child.stdin.take();
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        let run_id = Uuid::new_v4().to_string();
        let now = Utc::now().timestamp_millis();

        let info = RunInstanceInfo {
            run_id: run_id.clone(),
            source_type: payload.source_type,
            source_id: payload.source_id,
            project_id: payload.project_id,
            project_name: payload.project_name,
            name: payload.name,
            command_line: display_cmd.clone(),
            command: payload.command,
            cwd: payload.cwd.clone(),
            args: payload.args,
            use_shell: payload.use_shell,
            env: payload.env,
            pid: Some(pid),
            status: RunStatus::Running,
            exit_code: None,
            started_at: now,
            ended_at: None,
            cpu_usage: 0.0,
            memory_mb: 0.0,
            process_count: 1,
            ports: Vec::new(),
        };

        let logs_arc = Arc::new(Mutex::new(VecDeque::with_capacity(256)));
        let child_arc = Arc::new(Mutex::new(Some(child)));
        let stdin_arc = Arc::new(Mutex::new(stdin));
        let stop_flag = Arc::new(AtomicBool::new(false));

        {
            let mut runs = self.runs.lock().unwrap();
            runs.insert(
                run_id.clone(),
                ManagedProcess {
                    info: info.clone(),
                    child: child_arc.clone(),
                    stdin: stdin_arc,
                    logs: logs_arc.clone(),
                    stop_requested: stop_flag.clone(),
                },
            );
            let mut order = self.order.lock().unwrap();
            order.insert(0, run_id.clone());
        }

        push_log(
            app,
            &logs_arc,
            &run_id,
            LogStream::System,
            format!("▶ 启动指令: {}  (目录: {}, PID: {})", display_cmd, payload.cwd, pid),
        );

        if let Some(out) = stdout {
            spawn_log_reader(app.clone(), logs_arc.clone(), run_id.clone(), LogStream::Stdout, out);
        }
        if let Some(err) = stderr {
            spawn_log_reader(app.clone(), logs_arc.clone(), run_id.clone(), LogStream::Stderr, err);
        }

        // 进程退出监听线程
        let runs_ref = self.runs.clone();
        let app_clone = app.clone();
        let run_id_clone = run_id.clone();
        let notify_flag = self.notify_on_finish.clone();
        thread::spawn(move || {
            loop {
                thread::sleep(Duration::from_millis(120));
                let mut child_guard = child_arc.lock().unwrap();
                let status_res = match child_guard.as_mut() {
                    Some(ch) => ch.try_wait(),
                    None => break,
                };
                match status_res {
                    Ok(Some(exit_status)) => {
                        *child_guard = None;
                        drop(child_guard);
                        let code = exit_status.code();
                        let was_stopped = stop_flag.load(Ordering::SeqCst);
                        let final_status = if was_stopped {
                            RunStatus::Stopped
                        } else if exit_status.success() {
                            RunStatus::Exited
                        } else {
                            RunStatus::Failed
                        };

                        let ended = Utc::now().timestamp_millis();
                        let mut updated_info = None;
                        {
                            let mut runs = runs_ref.lock().unwrap();
                            if let Some(proc_entry) = runs.get_mut(&run_id_clone) {
                                proc_entry.info.status = final_status.clone();
                                proc_entry.info.exit_code = code;
                                proc_entry.info.ended_at = Some(ended);
                                proc_entry.info.cpu_usage = 0.0;
                                proc_entry.info.memory_mb = 0.0;
                                proc_entry.info.process_count = 0;
                                proc_entry.info.ports.clear();
                                *proc_entry.stdin.lock().unwrap() = None;
                                updated_info = Some(proc_entry.info.clone());
                            }
                        }

                        let msg = match final_status {
                            RunStatus::Stopped => "■ 指令已被手动停止".to_string(),
                            RunStatus::Exited => format!(
                                "✓ 指令执行完成 (退出码: {})",
                                code.unwrap_or(0)
                            ),
                            RunStatus::Failed => format!(
                                "✕ 指令异常退出 (退出码: {})",
                                code.unwrap_or(-1)
                            ),
                            RunStatus::Running => String::new(),
                        };
                        if !msg.is_empty() {
                            push_log(&app_clone, &logs_arc, &run_id_clone, LogStream::System, msg);
                        }
                        if let Some(info) = updated_info {
                            let _ = app_clone.emit("command-status", &info);
                            if notify_flag.load(Ordering::SeqCst) {
                                send_finish_notification(&app_clone, &info, ended);
                            }
                            if let Some(st) = app_clone.try_state::<crate::AppState>() {
                                if info.source_type == "ab_group_stop" {
                                    if let Ok(groups) =
                                        st.store.set_script_group_state(&info.source_id, "idle")
                                    {
                                        let _ = app_clone.emit("script-groups-changed", &groups);
                                    }
                                } else if info.source_type == "ab_group_start"
                                    && matches!(
                                        info.status,
                                        RunStatus::Failed | RunStatus::Stopped
                                    )
                                {
                                    if let Some(grp) = st.store.get_script_group(&info.source_id) {
                                        if grp.state == "running" {
                                            if let Ok(groups) = st
                                                .store
                                                .set_script_group_state(&info.source_id, "idle")
                                            {
                                                let _ =
                                                    app_clone.emit("script-groups-changed", &groups);
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        if let Some(st) = app_clone.try_state::<crate::AppState>() {
                            let snap = st.pm.get_snapshot();
                            crate::tray::update_tray_display(&app_clone, &snap);
                        }
                        break;
                    }
                    Ok(None) => continue,
                    Err(_) => break,
                }
            }
        });

        let _ = app.emit("command-status", &info);
        crate::tray::update_tray_display(app, &self.get_snapshot());
        Ok(info)
    }

    pub fn stop_command(&self, run_id: &str) -> Result<(), String> {
        let (pid_opt, stop_flag) = {
            let runs = self.runs.lock().unwrap();
            let entry = runs
                .get(run_id)
                .ok_or_else(|| "未找到对应的运行实例".to_string())?;
            if entry.info.status != RunStatus::Running {
                return Ok(());
            }
            (entry.info.pid, entry.stop_requested.clone())
        };

        stop_flag.store(true, Ordering::SeqCst);

        if let Some(pid) = pid_opt {
            terminate_process_group(pid);
        }
        Ok(())
    }

    pub fn stop_all(&self) {
        let running_ids: Vec<String> = {
            let runs = self.runs.lock().unwrap();
            runs.iter()
                .filter(|(_, p)| p.info.status == RunStatus::Running)
                .map(|(id, _)| id.clone())
                .collect()
        };
        for id in running_ids {
            let _ = self.stop_command(&id);
        }
    }

    pub fn send_stdin(&self, app: &AppHandle, run_id: &str, input: &str) -> Result<(), String> {
        let (stdin_arc, logs_arc, is_running) = {
            let runs = self.runs.lock().unwrap();
            let entry = runs
                .get(run_id)
                .ok_or_else(|| "未找到对应的运行实例".to_string())?;
            (
                entry.stdin.clone(),
                entry.logs.clone(),
                entry.info.status == RunStatus::Running,
            )
        };

        if !is_running {
            return Err("指令已停止，无法发送输入".to_string());
        }

        let mut guard = stdin_arc.lock().unwrap();
        let writer = guard
            .as_mut()
            .ok_or_else(|| "该进程标准输入已关闭".to_string())?;
        writer
            .write_all(format!("{}\n", input).as_bytes())
            .and_then(|_| writer.flush())
            .map_err(|e| format!("发送输入失败: {}", e))?;

        push_log(app, &logs_arc, run_id, LogStream::System, format!("› {}", input));
        Ok(())
    }

    pub fn get_run_logs(&self, run_id: &str) -> Vec<LogLine> {
        let runs = self.runs.lock().unwrap();
        runs.get(run_id)
            .map(|entry| entry.logs.lock().unwrap().iter().cloned().collect())
            .unwrap_or_default()
    }

    pub fn clear_run_logs(&self, run_id: &str) {
        let runs = self.runs.lock().unwrap();
        if let Some(entry) = runs.get(run_id) {
            entry.logs.lock().unwrap().clear();
        }
    }

    pub fn remove_run(&self, run_id: &str) -> Result<(), String> {
        let mut runs = self.runs.lock().unwrap();
        if let Some(entry) = runs.get(run_id) {
            if entry.info.status == RunStatus::Running {
                return Err("请先停止正在运行的指令再移除记录".to_string());
            }
        }
        runs.remove(run_id);
        let mut order = self.order.lock().unwrap();
        order.retain(|id| id != run_id);
        Ok(())
    }

    pub fn clear_finished_runs(&self) {
        let mut runs = self.runs.lock().unwrap();
        let finished_ids: Vec<String> = runs
            .iter()
            .filter(|(_, p)| p.info.status != RunStatus::Running)
            .map(|(id, _)| id.clone())
            .collect();
        for id in &finished_ids {
            runs.remove(id);
        }
        let mut order = self.order.lock().unwrap();
        order.retain(|id| runs.contains_key(id));
    }

    pub fn active_root_pids(&self) -> Vec<(String, u32)> {
        let runs = self.runs.lock().unwrap();
        runs.iter()
            .filter(|(_, p)| p.info.status == RunStatus::Running)
            .filter_map(|(id, p)| p.info.pid.map(|pid| (id.clone(), pid)))
            .collect()
    }

    pub fn update_metrics(
        &self,
        metrics: HashMap<String, (f32, f64, usize, Vec<PortInfo>)>,
    ) {
        let mut runs = self.runs.lock().unwrap();
        for (run_id, entry) in runs.iter_mut() {
            if entry.info.status != RunStatus::Running {
                continue;
            }
            if let Some((cpu, mem, count, ports)) = metrics.get(run_id) {
                entry.info.cpu_usage = *cpu;
                entry.info.memory_mb = *mem;
                entry.info.process_count = *count;
                entry.info.ports = ports.clone();
            }
        }
    }

    pub fn get_snapshot(&self) -> DashboardSnapshot {
        let runs_map = self.runs.lock().unwrap();
        let order = self.order.lock().unwrap();

        let mut list = Vec::with_capacity(order.len());
        let mut running_count = 0usize;
        let mut total_cpu = 0.0f32;
        let mut total_memory_mb = 0.0f64;
        let mut port_set = std::collections::BTreeSet::new();

        for id in order.iter() {
            if let Some(entry) = runs_map.get(id) {
                let info = &entry.info;
                if info.status == RunStatus::Running {
                    running_count += 1;
                    total_cpu += info.cpu_usage;
                    total_memory_mb += info.memory_mb;
                    for p in &info.ports {
                        port_set.insert(p.port);
                    }
                }
                list.push(info.clone());
            }
        }

        DashboardSnapshot {
            runs: list,
            running_count,
            total_ports: port_set.len(),
            total_cpu: (total_cpu * 10.0).round() / 10.0,
            total_memory_mb: (total_memory_mb * 10.0).round() / 10.0,
            timestamp: Utc::now().timestamp_millis(),
        }
    }
}

fn push_log(
    app: &AppHandle,
    logs: &Arc<Mutex<VecDeque<LogLine>>>,
    run_id: &str,
    stream: LogStream,
    content: String,
) {
    let line = LogLine {
        id: LOG_SEQ.fetch_add(1, Ordering::Relaxed),
        run_id: run_id.to_string(),
        stream,
        content,
        timestamp: Utc::now().timestamp_millis(),
    };
    {
        let mut guard = logs.lock().unwrap();
        if guard.len() >= MAX_LOG_LINES {
            guard.pop_front();
        }
        guard.push_back(line.clone());
    }
    let _ = app.emit("command-log", &line);
}

fn spawn_log_reader<R: std::io::Read + Send + 'static>(
    app: AppHandle,
    logs: Arc<Mutex<VecDeque<LogLine>>>,
    run_id: String,
    stream: LogStream,
    reader: R,
) {
    thread::spawn(move || {
        let mut buf_reader = BufReader::new(reader);
        let mut bytes = Vec::new();
        loop {
            bytes.clear();
            match buf_reader.read_until(b'\n', &mut bytes) {
                Ok(0) => break,
                Ok(_) => {
                    while matches!(bytes.last(), Some(b'\n' | b'\r')) {
                        bytes.pop();
                    }
                    let text = String::from_utf8_lossy(&bytes).to_string();
                    // 处理进度条回车覆盖，保留最后有效非空段
                    let normalized = if text.contains('\r') {
                        text.rsplit('\r')
                            .find(|seg| !seg.trim().is_empty())
                            .unwrap_or("")
                            .to_string()
                    } else {
                        text
                    };
                    push_log(&app, &logs, &run_id, stream.clone(), normalized);
                }
                Err(_) => break,
            }
        }
    });
}

#[cfg(unix)]
fn terminate_process_group(pid: u32) {
    let pgid = -(pid as libc::pid_t);
    unsafe {
        libc::kill(pgid, libc::SIGTERM);
    }
    thread::spawn(move || {
        for _ in 0..30 {
            thread::sleep(Duration::from_millis(50));
            let alive = unsafe { libc::kill(pgid, 0) == 0 };
            if !alive {
                return;
            }
        }
        unsafe {
            libc::kill(pgid, libc::SIGKILL);
        }
    });
}

#[cfg(not(unix))]
fn terminate_process_group(pid: u32) {
    let _ = Command::new("taskkill")
        .args(["/PID", &pid.to_string(), "/T", "/F"])
        .output();
}

fn format_elapsed_duration(started_at: i64, ended_at: i64) -> String {
    let secs = ((ended_at - started_at).max(0)) / 1000;
    if secs < 1 {
        "<1s".to_string()
    } else if secs < 60 {
        format!("{}s", secs)
    } else if secs < 3600 {
        format!("{}m {}s", secs / 60, secs % 60)
    } else {
        format!("{}h {}m", secs / 3600, (secs % 3600) / 60)
    }
}

fn send_finish_notification(app: &AppHandle, info: &RunInstanceInfo, ended_at: i64) {
    let duration = format_elapsed_duration(info.started_at, ended_at);
    let (title, body) = match info.status {
        RunStatus::Exited => (
            "指令执行完成",
            format!(
                "{} 已完成 (退出码: {} · 耗时 {})",
                info.name,
                info.exit_code.unwrap_or(0),
                duration
            ),
        ),
        RunStatus::Failed => (
            "指令异常退出",
            format!(
                "{} 执行失败 (退出码: {} · 耗时 {})",
                info.name,
                info.exit_code.unwrap_or(-1),
                duration
            ),
        ),
        _ => return,
    };

    if app
        .notification()
        .builder()
        .title(title)
        .body(&body)
        .show()
        .is_err()
    {
        #[cfg(target_os = "macos")]
        {
            let esc = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
            let script = format!(
                "display notification \"{}\" with title \"{}\"",
                esc(&body),
                esc(title)
            );
            let _ = Command::new("osascript").args(["-e", &script]).spawn();
        }
    }
}
