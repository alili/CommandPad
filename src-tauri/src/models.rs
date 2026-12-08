use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PackageManager {
    Pnpm,
    Npm,
    Yarn,
    Bun,
}

impl PackageManager {
    pub fn as_cmd(&self) -> &'static str {
        match self {
            PackageManager::Pnpm => "pnpm",
            PackageManager::Npm => "npm",
            PackageManager::Yarn => "yarn",
            PackageManager::Bun => "bun",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvVar {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectScript {
    pub name: String,
    pub script: String,
    #[serde(default)]
    pub default_args: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub version: Option<String>,
    pub path: String,
    pub package_manager: PackageManager,
    pub scripts: Vec<ProjectScript>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandConfig {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    pub command: String,
    #[serde(default)]
    pub args: String,
    pub cwd: String,
    #[serde(default = "default_true")]
    pub use_shell: bool,
    #[serde(default)]
    pub env: Vec<EnvVar>,
    #[serde(default)]
    pub color: Option<String>,
    pub project_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct GlobalShortcutConfig {
    #[serde(default)]
    pub toggle_tray_popover: Option<String>,
    #[serde(default)]
    pub cycle_tray_script: Option<String>,
    #[serde(default)]
    pub show_main_window: Option<String>,
    #[serde(default)]
    pub stop_all: Option<String>,
}

fn default_start_label() -> String {
    "运行".to_string()
}

fn default_stop_label() -> String {
    "停止".to_string()
}

fn default_idle_state() -> String {
    "idle".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptAbGroup {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub cwd: String,
    #[serde(default = "default_true")]
    pub use_shell: bool,
    #[serde(default)]
    pub env: Vec<EnvVar>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub start_command: String,
    #[serde(default)]
    pub start_args: String,
    #[serde(default = "default_start_label")]
    pub start_label: String,
    #[serde(default)]
    pub stop_command: String,
    #[serde(default)]
    pub stop_args: String,
    #[serde(default = "default_stop_label")]
    pub stop_label: String,
    #[serde(default = "default_idle_state")]
    pub state: String,
    #[serde(default)]
    pub toggle_shortcut: Option<String>,
    #[serde(default)]
    pub start_shortcut: Option<String>,
    #[serde(default)]
    pub stop_shortcut: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

fn default_tab_key() -> String {
    "Tab".to_string()
}

fn default_cycle_mode() -> String {
    "tab".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayScriptShortcut {
    pub id: String,
    pub shortcut: String,
    pub target_type: String,
    pub target_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayPopoverConfig {
    #[serde(default = "default_true")]
    pub show_search: bool,
    #[serde(default = "default_true")]
    pub show_ab_groups: bool,
    #[serde(default = "default_true")]
    pub show_quick_launch: bool,
    #[serde(default = "default_tab_key")]
    pub in_app_cycle_key: String,
    #[serde(default = "default_cycle_mode")]
    pub in_app_cycle_mode: String,
    #[serde(default)]
    pub script_shortcuts: Vec<TrayScriptShortcut>,
}

impl Default for TrayPopoverConfig {
    fn default() -> Self {
        Self {
            show_search: true,
            show_ab_groups: true,
            show_quick_launch: true,
            in_app_cycle_key: default_tab_key(),
            in_app_cycle_mode: default_cycle_mode(),
            script_shortcuts: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppStoreData {
    #[serde(default)]
    pub projects: Vec<Project>,
    #[serde(default)]
    pub commands: Vec<CommandConfig>,
    #[serde(default = "default_true")]
    pub notify_on_finish: bool,
    #[serde(default)]
    pub color_labels: HashMap<String, String>,
    #[serde(default)]
    pub shortcuts: GlobalShortcutConfig,
    #[serde(default)]
    pub script_groups: Vec<ScriptAbGroup>,
    #[serde(default)]
    pub tray_config: TrayPopoverConfig,
}

impl Default for AppStoreData {
    fn default() -> Self {
        Self {
            projects: Vec::new(),
            commands: Vec::new(),
            notify_on_finish: true,
            color_labels: HashMap::new(),
            shortcuts: GlobalShortcutConfig::default(),
            script_groups: Vec::new(),
            tray_config: TrayPopoverConfig::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum RunStatus {
    Running,
    Stopped,
    Exited,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub struct PortInfo {
    pub port: u16,
    pub host: String,
    pub protocol: String,
    pub pid: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LogStream {
    Stdout,
    Stderr,
    System,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogLine {
    pub id: u64,
    pub run_id: String,
    pub stream: LogStream,
    pub content: String,
    pub timestamp: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunInstanceInfo {
    pub run_id: String,
    pub source_type: String,
    pub source_id: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub name: String,
    pub command_line: String,
    pub command: String,
    pub cwd: String,
    pub args: String,
    pub use_shell: bool,
    pub env: Vec<EnvVar>,
    pub pid: Option<u32>,
    pub status: RunStatus,
    pub exit_code: Option<i32>,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub cpu_usage: f32,
    pub memory_mb: f64,
    pub process_count: usize,
    pub ports: Vec<PortInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartCommandPayload {
    pub source_type: String,
    pub source_id: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub name: String,
    pub command: String,
    #[serde(default)]
    pub args: String,
    pub cwd: String,
    #[serde(default = "default_true")]
    pub use_shell: bool,
    #[serde(default)]
    pub env: Vec<EnvVar>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSnapshot {
    pub runs: Vec<RunInstanceInfo>,
    pub running_count: usize,
    pub total_ports: usize,
    pub total_cpu: f32,
    pub total_memory_mb: f64,
    pub timestamp: i64,
}
