# CommandPad

基于 **Tauri 2 + React + Rust** 构建的可视化终端指令启动器与进程监控面板，专为 macOS 打造（支持系统状态栏常驻、实时进程/端口监控、自定义指令颜色分组、标签文字自定义与运行结束全局通知）。

> 🌐 项目官网首页位于 [`docs/index.html`](docs/index.html)（可直接用于 GitHub Pages 部署或本地浏览器打开预览）。

## 软件截图

### 运行看板 & 实时监控（深色主题）
集中展示所有运行中与已结束的指令进程、全局 CPU / 内存占用趋势及监听端口，支持一键跳转本地服务或打开交互式控制台。

![CommandPad 运行看板](docs/screenshots/dashboard.png)

### 自定义指令 & 颜色标签文字自定义（浅色主题）
支持 8 种预设颜色卡片与自定义标签文字（如「前端服务」「API 服务」「构建任务」「生产发布」），并可按颜色标签快速筛选。

![CommandPad 自定义指令与颜色标签](docs/screenshots/custom-commands.png)

### 项目脚本管理 & 状态栏常驻弹窗
<details open>
<summary>点击展开 / 收起更多界面截图</summary>

| 项目脚本管理 (`package.json`) | 系统状态栏弹窗 (Tray Popover) |
| --- | --- |
| ![项目脚本管理](docs/screenshots/project-scripts.png) | ![系统状态栏弹窗](docs/screenshots/tray-popover.png) |

</details>

## 适用场景

- **多仓库 / 前后端微服务联调**：同时启动前端 Vite、Rust/Go/Node 网关与本地容器依赖，无需在十几个终端窗口间来回切换；在一个看板中实时查看每个服务的 PID、CPU/内存与监听端口（如 `:5173`、`:8080`），点击端口即可在浏览器打开。
- **高频自定义运维与构建脚本**：把常用的构建、数据库迁移、内网穿透、预发布同步等长命令保存为可视化卡片，预设工作目录与环境变量，并通过「自定义颜色标签文字」赋予清晰语义（如「生产」「测试」「构建」），防止误操作。
- **前端工程 `package.json` 统一管理**：一键导入多个本地项目，自动识别 `pnpm` / `npm` / `yarn` / `bun` 与脚本列表，支持为每个脚本配置默认启动参数或运行时临时传参。
- **菜单栏轻量常驻运维**：关闭主窗口后自动驻留 macOS 状态栏，菜单栏角标实时显示运行中进程数；点击托盘图标即可快速启停服务、查看资源占用或一键全部停止。
- **长耗时任务无人值守**：开启「运行结束全局通知」后，构建或测试命令自然结束或异常退出时会自动触发 macOS 系统通知并附带退出码与耗时。

## 核心特性

- **项目脚本管理**：一键导入本地项目并自动解析 `package.json` 中的 `scripts`，支持切换 `pnpm` / `npm` / `yarn` / `bun` 及配置默认启动参数。
- **自定义指令与颜色标签**：自由配置常用命令、工作目录、环境变量与 Shell 模式；支持 8 种预设颜色标识及**自定义标签文字**，并在主界面与状态栏下拉框中实时同步显示。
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
