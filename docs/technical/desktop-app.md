# QT-Hook 桌面应用概览

桌面端位于独立仓库 `QT-Hook`。它在本机管理下载、采集资源指标并统计应用使用时长，不依赖 `Next-web` 启动。站点只接收看板数据，不负责执行下载任务。下文的 `packages/` 相对桌面仓库，`app/` 和 `lib/` 相对站点仓库。

## 构建入口

根 `Cargo.toml` 定义 Rust 2024 工作空间，当前版本为 `0.1.0`。`rust-toolchain.toml` 指定 Rust 1.100，`Cargo.lock` 锁定 Dioxus 0.7.10。`packages/desktop/Cargo.toml` 中的包名是 `desktop`，二进制名是 `qt-hook`，默认启用 `desktop` 特性。界面使用 Dioxus Desktop 和 Router，业务调用通过 Rust 模块和服务完成，无需单独运行前端开发服务器。

| 工作空间成员 | 职责与源码入口 |
| --- | --- |
| `packages/desktop` | `src/main.rs` 创建窗口，`runtime.rs` 初始化运行环境，`shell.rs` 组装路由和服务，`lifecycle.rs` 处理窗口及托盘事件。 |
| `packages/ui` | 提供可复用的界面组件，不负责桌面进程生命周期。 |
| `packages/core` | 管理设置、窗口尺寸、代理和应用版本检查。 |
| `packages/download` | 解析链接与选集，管理鉴权、任务和历史；`managed.rs`、`release.rs` 处理媒体工具和发布资源。 |
| `packages/monitor` | 采集 CPU、内存、磁盘和网络指标，供桌面图表及看板使用。 |
| `packages/usage` | 识别运行中的应用，维护使用记录和排除项。 |
| `packages/dashboard` | `src/lib.rs` 管理配对、设备会话与上报，`payload.rs` 组织设备信息和应用统计。 |

## 从启动到采集

`runtime::start` 在系统的本地数据目录和配置目录下分别使用 `qt-hook-desktop` 子目录。启动时先获取单实例锁；已有实例时请求激活原窗口，不再启动第二套服务。主实例初始化日志、读取设置和下载目标、应用代理，再准备 WebView 数据目录。

`main.rs` 根据运行时设置决定窗口初始尺寸和置顶状态。主窗口创建时隐藏，使用自定义装饰。排查启动问题时，先看终端和数据目录的 `logs/desktop.log`。窗口尺寸在数据目录的 `window.json`，通用设置在配置目录的 `settings.json`。不要把下载鉴权文件或看板会话文件附到问题报告中。

桌面路由和网站路由互相独立。桌面 `/` 是下载页，`/dependencies` 是依赖页，`/monitor` 是资源页，`/usage` 是应用统计页，`/settings` 和 `/overview` 分别是设置与概览。媒体任务使用 yt-dlp、FFmpeg 等外部工具；工具未配置时应先检查依赖页，而不是启动站点。

资源采集条件由 `shell.rs` 决定：必须开启监控，并且允许后台采集或当前位于资源页。应用使用统计有独立开关。联调时要分别确认采样、应用统计和共享状态；看板连通不等于三者都已开启。

## 本机直连：站点读取桌面快照

Windows 和 Unix 的桌面调试版、正式版都支持本地监听，Next-web 必须运行在开发模式。以同一用户在同一台机器上分别启动两个进程。

终端一，从 `QT-Hook` 根目录执行：

```bash
cd packages/desktop
dx serve --platform desktop
```

在资源页开启监控，在「看板连接」打开「本地直连」并保存。终端二，从 `Next-web` 根目录执行：

```bash
bun install --frozen-lockfile
bun run dev
```

访问 `http://localhost:3000/dashboard`，端口以实际输出为准。数据按以下顺序流动：

1. Windows 桌面端监听 `\\.\pipe\qt-hook-dev-monitor-window-v1`，Unix 桌面端监听 `~/.qt-hook-dev/monitor-window.sock`。在 Unix 上可用 Bash 执行 `test -S "$HOME/.qt-hook-dev/monitor-window.sock" && echo OK` 检查套接字文件是否存在；这不代表采样已经开始。
2. `lib/monitor/socket.ts` 读取快照。`app/api/monitor/stream/route.ts` 仅接受开发环境、回环 Host 且 `Sec-Fetch-Site` 为 `same-origin` 的请求，否则返回 404。直接在地址栏打开接口不能替代页面联调。
3. 浏览器通过 `/api/monitor/stream` 接收 `snapshot`、`samples` 和 `status` 事件。设备列表请求 1 分钟窗口，本机详情请求 30 分钟。页面隐藏时断开连接，恢复可见后重新连接。

Windows 下请在原生终端运行 Next-web，WSL 中的服务会尝试连接 Unix 套接字。不要通过放宽站点接口检查来替代远程接入。

## 私有看板：桌面主动上报

`app/dashboard/_components/dashboard.tsx` 根据两个服务端变量决定是否显示远程入口。接口还会在 `lib/monitor/remote.ts` 校验配置。

- `QT_DASHBOARD_SECRET` 是服务端哈希密钥。可用 `openssl rand -hex 32` 生成，在服务端安全保存，不放进 `NEXT_PUBLIC_` 变量或桌面配置。
- `QT_DASHBOARD_DB` 必须是持久化 SQLite 文件的绝对路径。放在公开目录之外，限制服务账号之外的访问，确保父目录可写。`lib/monitor/remote-store.ts` 按运行时加载 SQLite。

使用 HTTPS 站点根地址；本机调试可使用 HTTP。在 `/dashboard` 无需登录即可查看设备，选择「添加设备 → 远程设备」即可生成一次性配对码。桌面端打开「上传共享」，填写站点根地址和配对码。桌面通过 `POST /api/dashboard/pair` 建立会话，随后向 `POST /api/dashboard/report` 上报。浏览器通过 `/api/dashboard/stream` 查看设备列表和详情，不直接连接远程桌面。

桌面端在本地数据目录的 `dashboard.json` 保存配对会话及共享开关，启动时尝试恢复。上报收到 401 时清除失效配对，403 时停止共享但保留配对。关闭上传不会删除已上报的数据。桌面端可凭设备令牌自行解绑。网页移除远程设备另需独立的 `QT_DASHBOARD_REVOKE_KEY`，未配置或无效时禁用网页移除。共享内容包括设备信息、资源指标及可选的应用时长汇总；下载队列和 Cookie 不属于看板数据。

## 检查、打包和版本识别

在 `QT-Hook` 根目录逐条执行，失败即停：

```bash
cargo fmt --all -- --check
cargo check --workspace --locked
cargo test --workspace --locked
cargo clippy --workspace --locked --all-targets -- -D warnings
git diff --check
```

窗口显示、路由切换、托盘恢复和实际退出需要运行桌面端确认。在 Debian 或 Ubuntu 上，从仓库根目录执行：

```bash
cd packages/desktop
dx bundle --platform desktop --release --package-types deb
```

`packages/desktop/Dioxus.toml` 的应用标识是 `app.qthook.desktop`，Debian 依赖为 `libwebkit2gtk-4.1-0`、`libgtk-3-0` 和 `libayatana-appindicator3-1`。打包命令只生成本地产物。`packages/core/src/updates.rs` 读取 GitHub Releases，按 `dioxus-v` 前缀筛选正式版本并比较语义版本号；检查更新和打开发布页不等于自动安装。

站点侧实现另见[监控链路](monitor.md)和[接口参考](api-reference.md)。
