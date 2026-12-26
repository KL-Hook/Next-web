# QT-Hook 桌面应用概览

桌面端位于独立仓库 `QT-Hook`。它在本机管理下载、采集资源指标并统计应用使用时长，不依赖 `Next-web` 启动。站点只接收看板数据，不负责执行下载任务。下文的 `packages/` 相对桌面仓库，`app/` 和 `lib/` 相对站点仓库。

## 构建入口

根包 `qt-hook-ui` 使用 Leptos 0.8 CSR，由 Trunk 编译为 WebAssembly。原生进程由 Tauri 2 启动，业务库只在系统目标上运行。

| 工作空间成员 | 职责与源码入口 |
| --- | --- |
| `src/` | Leptos 页面与路由，负责界面状态及命令调用。 |
| `src-tauri/` | Tauri 命令、系统窗口、托盘和后台服务。 |
| `packages/core` | 管理设置和代理。 |
| `packages/download` | 解析链接与选集，管理鉴权、任务和历史；`managed.rs`、`release.rs` 处理媒体工具和发布资源。 |
| `packages/monitor` | 采集 CPU、内存、磁盘和网络指标，供桌面图表及看板使用。 |
| `packages/usage` | 识别运行中的应用，维护使用记录和排除项。 |
| `packages/dashboard` | `src/lib.rs` 管理配对、设备会话与上报，`payload.rs` 组织设备信息和应用统计。 |

## 启动和本机联调

按 [Windows](../../content/docs/development/windows.md)、[Linux](../../content/docs/development/linux.md) 或 [macOS](../../content/docs/development/macos.md) 指南准备工具链。桌面仓库根目录运行 `cargo tauri dev`，Tauri 启动 Trunk 并加载 1420 端口。单独打开前端页面不能验证原生调用。

在同一用户的另一个终端进入 Next-web，执行 `bun run dev`。桌面端开启资源监控并在「设置 → 看板连接」打开本地直连。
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

桌面端在本地数据目录的 `dashboard.json` 保存配对会话及共享开关，启动时尝试恢复。上报收到 401 时清除失效配对，403 时停止共享但保留配对。关闭上传不会删除已上报的数据。桌面端可凭设备令牌自行解绑。共享内容包括设备信息、资源指标及可选的应用时长汇总；下载队列和 Cookie 不属于看板数据。

## 检查与打包

在桌面仓库执行 `trunk build --release --locked` 验证前端，使用 `cargo tauri build` 生成本机安装包。应用标识为 `top.hook`。目标平台、检查命令和标签规则见[持续交付](../../content/docs/delivery/ci.md)。
