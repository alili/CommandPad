use crate::models::{
    AppStoreData, CommandConfig, GlobalShortcutConfig, PackageManager, Project, ProjectScript,
    ScriptAbGroup, TrayPopoverConfig,
};
use chrono::Utc;
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use uuid::Uuid;

pub struct StoreManager {
    file_path: PathBuf,
    data: Mutex<AppStoreData>,
}

impl StoreManager {
    pub fn new(app_data_dir: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&app_data_dir)
            .map_err(|e| format!("创建应用数据目录失败: {}", e))?;
        let file_path = app_data_dir.join("commandpad_store.json");
        let mut data = if file_path.exists() {
            let content = fs::read_to_string(&file_path)
                .map_err(|e| format!("读取持久化配置失败: {}", e))?;
            serde_json::from_str::<AppStoreData>(&content).unwrap_or_default()
        } else {
            AppStoreData::default()
        };
        for grp in &mut data.script_groups {
            grp.state = "idle".to_string();
        }

        Ok(Self {
            file_path,
            data: Mutex::new(data),
        })
    }

    fn persist_locked(&self, data: &AppStoreData) -> Result<(), String> {
        let json = serde_json::to_string_pretty(data)
            .map_err(|e| format!("序列化配置失败: {}", e))?;
        let tmp_path = self.file_path.with_extension("json.tmp");
        fs::write(&tmp_path, json).map_err(|e| format!("写入临时配置文件失败: {}", e))?;
        fs::rename(&tmp_path, &self.file_path)
            .map_err(|e| format!("原子保存配置文件失败: {}", e))?;
        Ok(())
    }

    pub fn get_store(&self) -> AppStoreData {
        self.data.lock().unwrap().clone()
    }

    pub fn is_notify_on_finish(&self) -> bool {
        self.data.lock().unwrap().notify_on_finish
    }

    pub fn set_notify_on_finish(&self, enabled: bool) -> Result<bool, String> {
        let mut guard = self.data.lock().unwrap();
        guard.notify_on_finish = enabled;
        self.persist_locked(&guard)?;
        Ok(enabled)
    }

    pub fn set_color_labels(
        &self,
        color_labels: HashMap<String, String>,
    ) -> Result<HashMap<String, String>, String> {
        let cleaned: HashMap<String, String> = color_labels
            .into_iter()
            .filter_map(|(k, v)| {
                let key = k.trim().to_string();
                let val = v.trim().to_string();
                if key.is_empty() || val.is_empty() {
                    None
                } else {
                    Some((key, val))
                }
            })
            .collect();
        let mut guard = self.data.lock().unwrap();
        guard.color_labels = cleaned.clone();
        self.persist_locked(&guard)?;
        Ok(cleaned)
    }

    pub fn add_or_refresh_project(&self, dir_path: &str) -> Result<Project, String> {
        let parsed = parse_package_json(dir_path)?;
        let now = Utc::now().timestamp_millis();
        let mut guard = self.data.lock().unwrap();

        if let Some(existing) = guard.projects.iter_mut().find(|p| p.path == parsed.path) {
            let old_args: HashMap<String, String> = existing
                .scripts
                .iter()
                .map(|s| (s.name.clone(), s.default_args.clone()))
                .collect();

            existing.name = parsed.name;
            existing.version = parsed.version;
            existing.scripts = parsed
                .scripts
                .into_iter()
                .map(|mut s| {
                    if let Some(prev) = old_args.get(&s.name) {
                        s.default_args = prev.clone();
                    }
                    s
                })
                .collect();
            existing.updated_at = now;
            let updated = existing.clone();
            self.persist_locked(&guard)?;
            return Ok(updated);
        }

        let project = Project {
            id: Uuid::new_v4().to_string(),
            name: parsed.name,
            version: parsed.version,
            path: parsed.path,
            package_manager: parsed.package_manager,
            scripts: parsed.scripts,
            created_at: now,
            updated_at: now,
        };
        guard.projects.push(project.clone());
        self.persist_locked(&guard)?;
        Ok(project)
    }

    pub fn refresh_project(&self, project_id: &str) -> Result<Project, String> {
        let path = {
            let guard = self.data.lock().unwrap();
            guard
                .projects
                .iter()
                .find(|p| p.id == project_id)
                .map(|p| p.path.clone())
                .ok_or_else(|| "未找到指定项目".to_string())?
        };
        self.add_or_refresh_project(&path)
    }

    pub fn update_project_pm(
        &self,
        project_id: &str,
        package_manager: PackageManager,
    ) -> Result<Project, String> {
        let mut guard = self.data.lock().unwrap();
        let project = guard
            .projects
            .iter_mut()
            .find(|p| p.id == project_id)
            .ok_or_else(|| "未找到指定项目".to_string())?;
        project.package_manager = package_manager;
        project.updated_at = Utc::now().timestamp_millis();
        let updated = project.clone();
        self.persist_locked(&guard)?;
        Ok(updated)
    }

    pub fn update_script_default_args(
        &self,
        project_id: &str,
        script_name: &str,
        default_args: String,
    ) -> Result<Project, String> {
        let mut guard = self.data.lock().unwrap();
        let project = guard
            .projects
            .iter_mut()
            .find(|p| p.id == project_id)
            .ok_or_else(|| "未找到指定项目".to_string())?;
        let script = project
            .scripts
            .iter_mut()
            .find(|s| s.name == script_name)
            .ok_or_else(|| format!("未找到脚本: {}", script_name))?;
        script.default_args = default_args;
        project.updated_at = Utc::now().timestamp_millis();
        let updated = project.clone();
        self.persist_locked(&guard)?;
        Ok(updated)
    }

    pub fn delete_project(&self, project_id: &str) -> Result<(), String> {
        let mut guard = self.data.lock().unwrap();
        let before = guard.projects.len();
        guard.projects.retain(|p| p.id != project_id);
        if guard.projects.len() == before {
            return Err("未找到要删除的项目".to_string());
        }
        self.persist_locked(&guard)
    }

    pub fn save_command(&self, mut command: CommandConfig) -> Result<CommandConfig, String> {
        if command.name.trim().is_empty() {
            return Err("指令名称不能为空".to_string());
        }
        if command.command.trim().is_empty() {
            return Err("执行命令不能为空".to_string());
        }
        if command.cwd.trim().is_empty() {
            return Err("工作路径不能为空".to_string());
        }
        let now = Utc::now().timestamp_millis();
        let mut guard = self.data.lock().unwrap();

        if command.id.trim().is_empty() {
            command.id = Uuid::new_v4().to_string();
            command.created_at = now;
            command.updated_at = now;
            guard.commands.push(command.clone());
        } else if let Some(existing) = guard.commands.iter_mut().find(|c| c.id == command.id) {
            command.created_at = existing.created_at;
            command.updated_at = now;
            *existing = command.clone();
        } else {
            command.created_at = now;
            command.updated_at = now;
            guard.commands.push(command.clone());
        }

        self.persist_locked(&guard)?;
        Ok(command)
    }

    pub fn delete_command(&self, command_id: &str) -> Result<(), String> {
        let mut guard = self.data.lock().unwrap();
        let before = guard.commands.len();
        guard.commands.retain(|c| c.id != command_id);
        if guard.commands.len() == before {
            return Err("未找到要删除的指令".to_string());
        }
        self.persist_locked(&guard)
    }

    pub fn set_shortcuts(
        &self,
        shortcuts: GlobalShortcutConfig,
    ) -> Result<GlobalShortcutConfig, String> {
        let clean = |v: Option<String>| -> Option<String> {
            v.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
        };
        let cleaned = GlobalShortcutConfig {
            toggle_tray_popover: clean(shortcuts.toggle_tray_popover),
            cycle_tray_script: clean(shortcuts.cycle_tray_script),
            show_main_window: clean(shortcuts.show_main_window),
            stop_all: clean(shortcuts.stop_all),
        };
        let mut guard = self.data.lock().unwrap();
        guard.shortcuts = cleaned.clone();
        self.persist_locked(&guard)?;
        Ok(cleaned)
    }

    pub fn save_script_group(&self, mut group: ScriptAbGroup) -> Result<ScriptAbGroup, String> {
        if group.name.trim().is_empty() {
            return Err("指令名称不能为空".to_string());
        }
        if group.cwd.trim().is_empty() {
            return Err("项目工作路径不能为空".to_string());
        }
        if group.start_command.trim().is_empty() {
            return Err("启动脚本不能为空".to_string());
        }
        let clean_opt = |v: Option<String>| -> Option<String> {
            v.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
        };
        group.name = group.name.trim().to_string();
        group.description = group.description.trim().to_string();
        group.cwd = group.cwd.trim().to_string();
        group.start_command = group.start_command.trim().to_string();
        group.start_args = group.start_args.trim().to_string();
        group.start_label = if group.start_label.trim().is_empty() {
            "运行".to_string()
        } else {
            group.start_label.trim().to_string()
        };
        group.stop_command = group.stop_command.trim().to_string();
        group.stop_args = group.stop_args.trim().to_string();
        group.stop_label = if group.stop_label.trim().is_empty() {
            "停止".to_string()
        } else {
            group.stop_label.trim().to_string()
        };
        group.toggle_shortcut = clean_opt(group.toggle_shortcut);
        group.start_shortcut = clean_opt(group.start_shortcut);
        group.stop_shortcut = clean_opt(group.stop_shortcut);

        let now = Utc::now().timestamp_millis();
        let mut guard = self.data.lock().unwrap();

        if group.id.trim().is_empty() {
            group.id = Uuid::new_v4().to_string();
            group.state = "idle".to_string();
            group.created_at = now;
            group.updated_at = now;
            guard.script_groups.push(group.clone());
        } else if let Some(existing) = guard.script_groups.iter_mut().find(|g| g.id == group.id) {
            group.created_at = existing.created_at;
            group.state = existing.state.clone();
            group.updated_at = now;
            *existing = group.clone();
        } else {
            group.state = "idle".to_string();
            group.created_at = now;
            group.updated_at = now;
            guard.script_groups.push(group.clone());
        }

        self.persist_locked(&guard)?;
        Ok(group)
    }

    pub fn delete_script_group(&self, group_id: &str) -> Result<(), String> {
        let mut guard = self.data.lock().unwrap();
        let before = guard.script_groups.len();
        guard.script_groups.retain(|g| g.id != group_id);
        if guard.script_groups.len() == before {
            return Err("未找到要删除的 AB 组".to_string());
        }
        self.persist_locked(&guard)
    }

    pub fn set_script_group_state(
        &self,
        group_id: &str,
        state: &str,
    ) -> Result<Vec<ScriptAbGroup>, String> {
        let mut guard = self.data.lock().unwrap();
        if let Some(group) = guard.script_groups.iter_mut().find(|g| g.id == group_id) {
            group.state = state.to_string();
            group.updated_at = Utc::now().timestamp_millis();
            self.persist_locked(&guard)?;
        }
        Ok(guard.script_groups.clone())
    }

    pub fn get_script_group(&self, group_id: &str) -> Option<ScriptAbGroup> {
        let guard = self.data.lock().unwrap();
        guard
            .script_groups
            .iter()
            .find(|g| g.id == group_id)
            .cloned()
    }

    pub fn set_tray_config(
        &self,
        mut config: TrayPopoverConfig,
    ) -> Result<TrayPopoverConfig, String> {
        if config.in_app_cycle_key.trim().is_empty() {
            config.in_app_cycle_key = "Tab".to_string();
        } else {
            config.in_app_cycle_key = config.in_app_cycle_key.trim().to_string();
        }
        config.script_shortcuts.retain(|item| {
            !item.shortcut.trim().is_empty() && !item.target_id.trim().is_empty()
        });
        let mut guard = self.data.lock().unwrap();
        guard.tray_config = config.clone();
        self.persist_locked(&guard)?;
        Ok(config)
    }
}

pub struct ParsedPackageJson {
    pub name: String,
    pub version: Option<String>,
    pub path: String,
    pub package_manager: PackageManager,
    pub scripts: Vec<ProjectScript>,
}

pub fn parse_package_json(dir_path: &str) -> Result<ParsedPackageJson, String> {
    let dir = Path::new(dir_path);
    if !dir.exists() || !dir.is_dir() {
        return Err(format!("项目路径不存在或不是文件夹: {}", dir_path));
    }

    let canonical_dir = fs::canonicalize(dir).unwrap_or_else(|_| dir.to_path_buf());
    let pkg_path = canonical_dir.join("package.json");
    if !pkg_path.exists() {
        return Err(format!("该文件夹下未找到 package.json: {}", canonical_dir.display()));
    }

    let raw = fs::read_to_string(&pkg_path)
        .map_err(|e| format!("读取 package.json 失败: {}", e))?;
    let json: Value = serde_json::from_str(&raw)
        .map_err(|e| format!("解析 package.json JSON 失败: {}", e))?;

    let fallback_name = canonical_dir
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("unnamed-project")
        .to_string();

    let name = json
        .get("name")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(fallback_name);

    let version = json
        .get("version")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    let package_manager = detect_package_manager(&canonical_dir, &json);

    let mut scripts = Vec::new();
    if let Some(obj) = json.get("scripts").and_then(|v| v.as_object()) {
        for (k, v) in obj {
            if let Some(cmd_str) = v.as_str() {
                scripts.push(ProjectScript {
                    name: k.clone(),
                    script: cmd_str.to_string(),
                    default_args: String::new(),
                    description: None,
                });
            }
        }
    }

    Ok(ParsedPackageJson {
        name,
        version,
        path: canonical_dir.to_string_lossy().to_string(),
        package_manager,
        scripts,
    })
}

fn detect_package_manager(dir: &Path, json: &Value) -> PackageManager {
    if let Some(pm_field) = json.get("packageManager").and_then(|v| v.as_str()) {
        let lower = pm_field.to_lowercase();
        if lower.starts_with("pnpm@") || lower == "pnpm" {
            return PackageManager::Pnpm;
        }
        if lower.starts_with("yarn@") || lower == "yarn" {
            return PackageManager::Yarn;
        }
        if lower.starts_with("bun@") || lower == "bun" {
            return PackageManager::Bun;
        }
        if lower.starts_with("npm@") || lower == "npm" {
            return PackageManager::Npm;
        }
    }

    if dir.join("pnpm-lock.yaml").exists() {
        return PackageManager::Pnpm;
    }
    if dir.join("yarn.lock").exists() {
        return PackageManager::Yarn;
    }
    if dir.join("bun.lockb").exists() || dir.join("bun.lock").exists() {
        return PackageManager::Bun;
    }
    if dir.join("package-lock.json").exists() {
        return PackageManager::Npm;
    }

    PackageManager::Npm
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_package_json_and_detect_pnpm() {
        let tmp = std::env::temp_dir().join(format!("cmdpad_test_{}", Uuid::new_v4()));
        fs::create_dir_all(&tmp).unwrap();
        fs::write(
            tmp.join("package.json"),
            r#"{
                "name": "demo-app",
                "version": "1.2.3",
                "scripts": {
                    "dev": "vite --port 5173",
                    "build": "tsc && vite build"
                }
            }"#,
        )
        .unwrap();
        fs::write(tmp.join("pnpm-lock.yaml"), "lockfileVersion: '9.0'\n").unwrap();

        let parsed = parse_package_json(tmp.to_str().unwrap()).unwrap();
        assert_eq!(parsed.name, "demo-app");
        assert_eq!(parsed.version.as_deref(), Some("1.2.3"));
        assert_eq!(parsed.package_manager, PackageManager::Pnpm);
        assert_eq!(parsed.scripts.len(), 2);
        assert!(parsed.scripts.iter().any(|s| s.name == "dev"));
        assert!(parsed.scripts.iter().any(|s| s.name == "build"));

        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_detect_pm_from_package_manager_field() {
        let tmp = std::env::temp_dir().join(format!("cmdpad_test_pm_{}", Uuid::new_v4()));
        fs::create_dir_all(&tmp).unwrap();
        fs::write(
            tmp.join("package.json"),
            r#"{
                "name": "bun-app",
                "packageManager": "bun@1.1.0",
                "scripts": { "start": "bun run index.ts" }
            }"#,
        )
        .unwrap();

        let parsed = parse_package_json(tmp.to_str().unwrap()).unwrap();
        assert_eq!(parsed.package_manager, PackageManager::Bun);

        let _ = fs::remove_dir_all(&tmp);
    }
}
