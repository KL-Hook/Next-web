---
title: Tauri 命令契约（19 个）与事件
---

本文是桌面端前后端边界的唯一清单，与 `src-tauri/src/lib.rs` 的 `generate_handler!` 一一对应，当前共 **19** 个命令。前端通过 `src/ipc.rs::call(cmd, args)` 调用，JSON 键使用 Rust 参数名（snake_case）。错误一律为字符串错误码，前端按码做 i18n，不展示原始异常。

## 1. 窗口与生命周期（2）

### `frontend_ready(background?: [u8;3]) -> ()`

首屏 React/Leptos 挂载后调用。同步窗口背景色（RGB），非 main 窗口直接忽略。由 `src/ipc.rs::revealWorkspace` 触发；启动 6 秒后另有原生兜底显示。

### `login_autostart(enable?: bool) -> { enabled: bool, legacy_entry: bool }`

`enable` 省略时只查询当前状态。开启前若检测到旧版自启项（Linux `.desktop`、Windows `QT-Hook.cmd`、macOS plist）存在则返回错误「仍存在旧版登录自启项」，避免重复注册。非桌面平台返回 `unsupported` 类错误。

## 2. 设置与代理（4）

### `load_settings() -> LoadResult`

```json
{ "settings": Settings, "defaults": Settings,
  "config": "<配置目录绝对路径>", "data": "<数据目录绝对路径>",
  "protected": false, "platform": "linux · x86_64" }
```

`protected=true` 表示 `settings.json` 损坏，此时所有保存被拒绝。

### `save_settings(settings: Settings) -> Settings`

校验间隔（监控 `1/2/3/5/10` 秒，应用统计 `1/5/10/30` 分钟）后原子写回；若磁盘上的文件已被其他写入者改动返回 `changed`，损坏返回 `protected`。保存代理会同步给下载库（`set_proxy`）。

### `test_proxy(proxy: Proxy) -> u64`

通过下载库实测代理连通性，返回耗时毫秒；失败错误码 `proxy`。

### `tray_active() -> bool`

当前系统托盘是否可用/已启用；非桌面平台固定 false。

`Settings` 完整字段见[本地数据模型](/docs/internals/data-model#section-settingsjson)。

## 3. 依赖工具（1）

### `dependency_action(tool: Tool, action: Action, progress: Channel<Phase>) -> (Inventory, Option<String>)`

安装/切换/删除托管 yt-dlp、FFmpeg。进度不通过事件总线，而用 Tauri `Channel` 回调 `Phase`（阶段与百分比由 `dependencies.rs` 定义）。返回当前工具清单与可选的提示信息。

## 4. 下载（3）

### `download_playlist(url: string, start: usize) -> PlaylistResponse`

解析链接并返回选集预览。`start=1` 时拉首批 `FIRST_PAGE=100`，否则 `NEXT_PAGE=50`；`requires_playlist` 为真（番剧/空间/课程/多 P）或翻页时才强制解析，失败按类型返回错误：匿名受限 `Auth`、其他 `Link`。非列表链接返回：

```json
{ "single": true, "entries": [{ "url": "...", "title": "" }] }
```

多集响应字段：`single`、`title`、`entries[{index,id,title,url,duration,identity}]`、`next`（下一页游标或 null）、`focus`（默认选中 id）、`first`（YouTube 列表标记）、`season`（是否番剧整季）。

### `download_action(request: Action) -> serde_json::Value`

下载页唯一的读写入口，`Action` 以 `"action"` 标签的 snake_case 枚举：

| action | 关键字段 | 说明 |
| --- | --- | --- |
| `read` | — | 返回全部任务行（见下） |
| `add` | `items[{url,title,duration}]`、`format`、`height?` | 入队；队列默认暂停，需 `pause{false}` 才开始 |
| `options` | `folder`、`rate`、`settings`（Cookie 设置）、`pasted_cookie?` | 保存下载目录/限速/认证 |
| `pause` | `paused: bool` | 全部暂停/继续 |
| `clear_history` | — | 清空下载历史记录 |
| `read_options` | — | 读取目录、限速、Cookie 设置 |
| `pick_folder` | `folder` | 弹系统目录选择器，返回选中路径或 null |
| `logs` | `id` | 返回任务日志（仅结构化阶段信息，非工具原始输出） |
| `tasks` | `ids[]`、`operation` | 批量操作：`pause/resume/cancel/remove/retry/probe` |
| `quality` | `id`、`value` | 改单个任务清晰度（`id:<格式ID>` 或 `<高度>p`） |
| `open` | `id?` | 打开文件/目录；无 id 时打开下载目录，失败返回 `Folder` |

`read` 的任务行字段：`id,title,format,quality,resolution,duration,directory,created,status(waiting/paused/running/stopping/done/cancelled/failed),speed,error,percent,preview,fallback,choice,automatic,formats,heights,max_height,cookie_issue,editable,thumbnail,log_count,diagnostic_revision`。`cookie_issue` 为 8 种字符串之一（`Decrypt/Locked/MissingProfile/Failed/NotLoggedIn/PreviewOnly/Restricted/LoginUnknown`），与 [Cookie 机制](/docs/internals/download-auth) 的枚举同名。

### `download_cover(id: u64) -> Option<String>`

按任务 id 取封面：优先持久化封面缓存（`data/qt-hook/covers/*.cover`），缺失时按链接在线获取（B站/YouTube/课程）并缩放，返回可直接用于 `<img>` 的数据 URL；任务不存在返回 `Queue`。

## 5. 监控与应用统计（5）

### `monitor_visibility(visible: bool) -> ()`

通知采样器页面可见性（后台标签页可降频/暂停采集），只更新 watch 配置。

### `monitor_snapshot(minutes: u8) -> Value`

返回本地监控快照，`minutes` 只允许 `1/5/15/30`，否则错误 `range`。结构对齐网站 `/api/monitor`：`running`、`intervalMs`、`samples[]`、`device`、`apps` 等。

### `usage_sampling_status() -> {revision, supported, loaded, active, failed, running}`

应用统计采样状态；`supported=false` 时平台不支持（命令 `edit_usage` 会直接拒绝）。

### `usage_report(days: u8) -> Value`

按 `days`（仅 `1/7/30`）返回应用时长聚合。

### `usage_icon(id: string) -> Option<String>`

按应用图标摘要（SHA-256）返回图标数据 URL；未命中缓存时在阻塞线程内生成/提取。

### `edit_usage(edit: Edit) -> Option<Settings>`

修改排除项/触发重新加载（`Edit` 以 `kind` 标签，如 `{"kind":"reload"}` 或增删列表）。成功返回更新后的设置；平台不支持返回 `unsupported`。

## 6. 看板连接（3）

### `local_dashboard(enabled?: bool) -> bool`

启动/关闭本机 socket（Unix）或命名管道（Windows）服务，返回实际是否运行。省略参数时查询当前状态。

### `remote_dashboard(edit?: Edit) -> Status`

查询（无 `edit`）或修改远程共享。`Edit`：

```json
{ "kind": "save", "enabled": true, "interval": 5, "url": "https://hook.top", "code": "<配对码>" }
```

或 `{ "kind": "unpair" }`。`Status`：`url, interval, enabled, busy, phase(off/waiting/connected/paused/retry), error, save_failed`。配置持久化在 `dashboard.json`（见[数据模型](/docs/internals/data-model)）。

### `take_dashboard_pair_open() -> bool`

冷启动被 `qt-hook://pair` 深链拉起时，取走一次性标记；前端在看板设置页挂载时调用，true 则跳转配对界面。标记由 `handle_deep_link` 写入，事件可能早于前端监听，所以需要这个拉取命令。

## 7. 事件与通道（不是 command）

前端用 `src/ipc.rs::watch_tauri_event` 监听，回调只收到布尔「有变化」，具体数据重新拉命令：

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `downloads-changed` | u64 revision | 500ms 同步循环发现变化，或操作后立即发送 |
| `monitor-changed` | 无 | 监控采样更新 |
| `usage-changed` | 无 | 应用统计落盘/更新 |
| `tray-changed` | 无 | 托盘状态切换 |
| `dashboard-pair` | 无 | 收到配对深链（热启动），前端跳转看板设置 |
| `dashboard-changed` | 无 | 远程配置保存/会话变化 |

依赖安装进度不走事件，而走 `dependency_action` 的 `Channel<Phase>`，在 `src/ipc.rs::dependency` 里订阅并随调用结束注销。

## 8. 错误约定

- 命令返回 `Result<T, &'static str | String>`：错误是稳定错误码（如 `range`、`protected`、`proxy`、`queue`、`download_auth_*`、`playlist_empty_anonymous`），前端集中映射为中英双语；新增错误码时同步 `packages/core` 的语言表。
- 命令注册处（`lib.rs::generate_handler!`）与本文数量必须一致；增删命令后同步更新计数与表格。
- Tauri 命令默认在主线程外执行的能力由 async 函数 + `spawn_blocking` 保证；任何持有 `Mutex` 的阻塞操作不得跨 `.await`。
