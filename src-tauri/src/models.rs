use serde::{Deserialize, Serialize};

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

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppStoreData {
    #[serde(default)]
    pub projects: Vec<Project>,
    #[serde(default)]
    pub commands: Vec<CommandConfig>,
    #[serde(default = "default_true")]
    pub notify_on_finish: bool,
}

impl Default for AppStoreData {
    fn default() -> Self {
        Self {
            projects: Vec::new(),
            commands: Vec::new(),
            notify_on_finish: true,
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
