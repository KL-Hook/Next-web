---
title: 桌面端架构：四层、进程与后台任务
---

本文面向维护者，描述 QT-Hook 桌面应用的分层、进程模型与启动/退出流程。命令清单见 [Tauri 命令契约](/docs/internals/desktop-commands)，文件与数据库见 [本地数据模型](/docs/internals/data-model)。系统两端（桌面端 + 网站）的边界见[项目架构与数据流](/docs/web/architecture)。

## 1. 四层结构

```text
L1 界面层   src/（Leptos 0.8 CSR，编译为 WASM 运行在 WebView）
            下载页/选集弹窗/任务卡、监控图表、应用统计、设置、看板配对
      │ window.__TAURI__.core.invoke / listen（src/ipc.rs 封装）
      ▼
L2 原生桥接 src-tauri/src/（Tauri 2，19 个 command、窗口/托盘/自启/深链）
            下载编排、采样调度、本地 Socket/管道、远程上报 worker
      │ 直接 Rust 调用（workspace 内部 crate，不经过 IPC）
      ▼
L3 业务库   packages/（5 个纯 Rust crate）
            core · download · monitor · usage · dashboard
      │ 子进程 / HTTP / 系统 API
      ▼
L4 外部能力 yt-dlp、FFmpeg/ffprobe、Node（YouTube 签名）、curl/tar、
            系统密钥环、B站 HTTP API、GitHub Releases、OS 电源/通知
```

业务库只由原生端引用（根 `Cargo.toml` 明确说明避免系统依赖编译进 WASM）；Leptos 侧只做展示与状态，通过 `src/ipc.rs` 的 `call(cmd, args)` 调命令，`desktop()` 为 false（Trunk 独立预览）时所有写操作只在内存演示。

## 2. 五个业务 crate 的职责边界

| Crate | 行数级 | 职责 | 主要文件 |
| --- | --- | --- | --- |
| `download` | 最大（约 8.4k 行） | 链接分类、B站原生解析、Cookie 认证、队列、快照、yt-dlp/FFmpeg 托管与媒体后处理 | `bilibili/`、`auth/`、`queue.rs`、`media.rs`、`managed.rs`、`release.rs` |
| `core` | 约 3.6k 行 | 设置模型与校验、8 种语言 i18n、代理、更新器 | `lib.rs`、`locales/`、`proxy.rs`、`updates/` |
| `usage` | 约 1.4k 行 | 跨平台应用探测、时长累计、排除项、图标 | `detect.rs`、`windows.rs`、`macos.rs`、`store.rs`、`web_icon.rs` |
| `dashboard` | 约 0.8k 行 | 远程看板的配对会话、payload 契约、HTTP 上报 | `lib.rs`、`payload.rs` |
| `monitor` | 约 0.3k 行 | CPU/内存/磁盘/网络指标采集 | `lib.rs` |

L2 与 L3 的分工：`src-tauri/src/downloads/` 负责任务编排、状态快照与封面缓存；真正的解析与下载逻辑在 `packages/download`。`sampling/` 负责采集循环与对外传输（本地服务/远程 worker），指标本体在 `monitor`、应用统计本体在 `usage`。

## 3. 进程与并发模型

- **单进程单实例**：`tauri-plugin-single-instance` 保证只有一个主进程；二次启动只唤回窗口（`lib.rs` 的 setup）。
- **一个 WebView 主窗口**：Leptos CSR 构建产物（`dist/`）由 Trunk 生成，`frontend_ready` 命令在首帧挂载后同步窗口背景色并控制显隐（启动后最多 6 秒兜底显示）。
- **Tokio 运行时**：Tauri 自带 async runtime，后台常驻任务均由 `tauri::async_runtime::spawn` 启动：

| 任务 | 位置 | 周期/触发 | 输出 |
| --- | --- | --- | --- |
| 下载状态同步循环 | `downloads::setup` | 每 500 ms `sync()` | 有 revision 变化时 emit `downloads-changed`（u64） |
| 监控采集 | `sampling::monitor_loop` | `monitor_seconds`（1/2/3/5/10），`monitor_enabled` 关闭时不采 | watch 通道 + 本地服务快照 + `monitor-changed` |
| 应用统计 | `sampling::usage_loop` | `usage_minutes`（1/5/10/30 分钟） | `app-usage.json` 原子写 + `usage-changed` |
| 本地看板服务 | `sampling/dashboard.rs` | `local_dashboard(true)` 时启动 | Unix socket / Windows 命名管道（见下） |
| 远程上报 worker | `sampling/dashboard/remote_dashboard.rs` | 配对后按 5/10/30 秒 | HTTPS 上报，`dashboard-changed` |
| 下载执行槽 | `download` 队列 | `Semaphore(3)` 并发上限 | yt-dlp 子进程 + FFmpeg 后处理 |
| 依赖安装 | `dependencies.rs` | 命令触发 | `tauri::ipc::Channel<Phase>` 进度流 |

- **共享状态**：Tauri `State` 管理 `Service`（`Mutex<Downloads>`）、`Preferences`、`Sampling`、`Local`、`Remote`、`Tools` 等；命令内大量使用 `spawn_blocking` 包住 std 锁与文件 IO，避免阻塞异步运行时。
- **前端更新方式**：没有逐个任务的推送通道；下载页监听 `downloads-changed` 后重新 `download_action {action:"read"}` 拉全量行（行结构见[命令契约](/docs/internals/desktop-commands)）。

## 4. 本地监控的两种传输

1. **本机直连（开发）**：`local_dashboard(true)` 启动本地服务。Linux/macOS 监听 `~/.qt-hook-dev/monitor-window.sock`，Windows 监听 `\\.\pipe\qt-hook-dev-monitor-window-v1`（管道 ACL 做了用户级加固，仅 Windows 编译）。网站开发服务器通过 `node:net` 连接，4 字节小端长度前缀 + JSON，空闲超时 1.5 秒，快照上限 1 MiB，图标 24 KiB。协议细节与 Web 端 `/api/monitor*` 见 [API 接口参考](/docs/web/api#section-本机监控)。
2. **远程共享**：桌面端主动 HTTPS 上报到 Next-web，站点存 SQLite 后由 SSE 发给浏览器；桌面端不开放入站端口。配对码与 `qt-hook://` 深链流程见 [Web API](/docs/web/api#section-配对和设备管理) 与 [架构数据流](/docs/web/architecture)。

## 5. 启动与退出

启动顺序（`settings::setup`）：解析数据/配置目录 → 初始化工具目录与下载服务（恢复 `download-tasks.json`，队列默认暂停）→ 加载 `settings.json`（损坏则 `protected=true`，拒绝任何设置写入）→ 恢复窗口尺寸/置顶/代理 → 启动采样与看板 → 注册托盘 → 处理深链（`on_open_url` 与 `get_current` 冷启动各一次）。

退出（`request_exit`）：真正退出时先暂停队列，最多等待 15 秒让运行中的任务停下并落快照，然后 `app.exit(0)`；仅关闭窗口（隐藏到托盘）不暂停、不退出。托盘退出、系统关机走同一入口。

## 6. 跨平台差异落点

| 关注点 | Windows | macOS | Linux |
| --- | --- | --- | --- |
| 浏览器 Cookie | DPAPI/App-Bound（常见解密失败） | Safari 无 profile 选择 | `+gnomekeyring` selector |
| 本地监控 | 命名管道 + ACL 加固 | Unix socket | Unix socket |
| 防休眠 | PowerShell | `caffeinate` | `systemd-inhibit` |
| 通知 | PowerShell 调用 | `osascript` | `notify-send` |
| 自启 | Startup 目录（旧 `.cmd` 兼容检测） | LaunchAgent plist | XDG autostart `.desktop` |
| 应用统计 | `windows.rs` | `macos.rs` | 通用 `/proc` 探测 |

平台分支用 `#[cfg(target_os)]`；Windows 专属的管道 ACL 代码在其他平台不参与编译，改动后必须在 Windows 上跑完整 clippy。

## 7. 代码索引

| 职责 | 位置 |
| --- | --- |
| 应用入口、命令注册、窗口显隐 | `src-tauri/src/lib.rs` |
| 设置持久化、自启 | `src-tauri/src/settings.rs`、`autostart.rs` |
| 托盘 | `src-tauri/src/tray.rs` |
| 下载编排与命令 | `src-tauri/src/downloads.rs`、`downloads/` |
| 采样循环、本地服务、远程 worker | `src-tauri/src/sampling.rs`、`sampling/` |
| 依赖托管 | `src-tauri/src/dependencies.rs` + `packages/download/src/managed.rs` |
| 前端桥接 | `src/ipc.rs` |
| 前端页面 | `src/download.rs`、`monitor.rs`、`usage.rs`、`settings.rs`、`dashboard_settings.rs` |
| 数据文件 | 见 [本地数据模型](/docs/internals/data-model) |

## 8. 维护注意

- 新增后台任务时，优先复用现有常驻循环的 watch 通道与事件命名（`*-changed`），不要为每个数据点新开高频事件。
- 任何新命令必须同时在 `lib.rs` 的 `generate_handler!` 注册，并在[命令契约](/docs/internals/desktop-commands)登记，保持命令数与文档一致（当前 19 个）。
- `packages/` 新 crate 不得依赖 `tauri`/`wry` 等会拖入 WASM 的库；系统能力放在 `src-tauri` 或平台 `#[cfg]` 后。
- workspace 开启 `unsafe_code = "deny"`、`unwrap_used/expect_used = deny`，仅窄范围 FFI（管道 ACL）允许标注例外。
