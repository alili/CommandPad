# CommandPad

基于 **Tauri 2 + React + Rust** 构建的可视化终端指令启动器与进程监控面板，专为 macOS 打造（支持系统状态栏常驻、实时进程/端口监控、自定义指令颜色分组与运行结束全局通知）。

## 核心特性

- **项目脚本管理**：一键导入本地项目并自动解析 `package.json` 中的 `scripts`，支持切换 `pnpm` / `npm` / `yarn` / `bun` 及配置默认启动参数。
- **自定义指令与颜色标签**：自由配置常用命令、工作目录、环境变量与 Shell 模式，支持 8 种预设颜色标识并在主界面与状态栏下拉框中同步显示。
- **实时进程与端口监控**：在监控面板实时查看运行中进程的 CPU、内存占用曲线以及监听端口，支持一键在浏览器打开对应本地端口。
- **交互式控制台 Dock**：支持多标签页实时查看 ANSI 彩色日志输出、向运行中的进程发送 `stdin` 输入、快速重启或停止进程。
- **系统状态栏常驻 (Tray Popover)**：菜单栏实时显示运行中进程数角标，点击展开紧凑面板即可查看资源占用、一键启停指令或打开主界面。
- **运行结束全局通知**：支持开启/关闭运行结束系统通知，命令自然结束或异常退出时自动弹出系统通知并附带退出码与耗时。
- **浅色 / 深色主题**：支持主窗口与状态栏下拉框主题同步切换。

## 技术栈

- **桌面框架**：Tauri 2 (`tray-icon`, `dialog`, `opener`, `notification`)
- **后端核心**：Rust (`sysinfo`, `chrono`, `serde`, `shell-words`)
- **前端界面**：React 19, TypeScript, Tailwind CSS v4, Lucide React
- **构建工具**：Vite, pnpm

## 本地开发与构建

### 环境要求

- Node.js >= 20 & pnpm
- Rust 工具链 (`rustup`, `cargo`)
- macOS Xcode Command Line Tools

### 常用命令

```bash
# 安装前端依赖
pnpm install

# 启动开发环境（热重载）
pnpm tauri dev

# 构建 Release 安装包（.app 与 .dmg）
pnpm tauri build
```

## GitHub Actions 自动打包与 Apple 开发者签名

仓库已配置 [`.github/workflows/release.yml`](.github/workflows/release.yml)，在推送 `v*` 标签（例如 `v0.1.0`）或手动触发 `workflow_dispatch` 时，会自动构建 macOS Apple Silicon (`aarch64-apple-darwin`) 与 Intel (`x86_64-apple-darwin`) 安装包并发布到 GitHub Releases。

### 配置 Apple 开发者签名与公证 Secrets

在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中添加以下 Secrets，Action 会自动导入证书并对 `.app` / `.dmg` 进行签名与 Apple 公证（Notarization）：

| Secret 名称 | 说明 |
| --- | --- |
| `APPLE_CERTIFICATE` | Base64 编码的 Developer ID Application 证书（`.p12` 文件） |
| `APPLE_CERTIFICATE_PASSWORD` | 导出 `.p12` 证书时设置的密码 |
| `APPLE_SIGNING_IDENTITY` | （可选）签名身份名称，例如 `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_ID` | Apple Developer 账号邮箱（用于公证） |
| `APPLE_PASSWORD` | Apple ID 的 App 专用密码（App-Specific Password） |
| `APPLE_TEAM_ID` | 10 位 Apple Developer Team ID |

> 提示：本地导出 `.p12` 并转为 Base64 可参考：
> ```bash
> base64 -i Certificates.p12 | pbcopy
> ```
