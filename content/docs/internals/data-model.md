---
title: 本地数据模型：配置、JSON 文件与服务端 SQLite
---

本文列出 QT-Hook 桌面端在本机写入的全部持久化位置与结构，以及网站侧共享数据库的归属。命令如何读写这些文件见 [Tauri 命令契约](/docs/internals/desktop-commands)。

## 1. 根目录与平台路径

沿用旧版目录名 `qt-hook-desktop`，不随 Tauri 应用标识变化。两个根目录：

| 用途 | API | Linux | Windows | macOS |
| --- | --- | --- | --- | --- |
| 配置根 | `dirs::config_dir()` | `~/.config/qt-hook-desktop` | `%APPDATA%\qt-hook-desktop` | `~/Library/Application Support/qt-hook-desktop` |
| 数据根 | `dirs::data_local_dir()` | `~/.local/share/qt-hook-desktop` | `%LOCALAPPDATA%\qt-hook-desktop` | `~/Library/Application Support/qt-hook-desktop` |

所有 JSON 写入均采用「同目录临时文件 + `sync_all` + `persist`」原子替换；写入前若发现原文件损坏，`settings.json` 会进入 `protected` 只读保护，用量文件损坏则拒绝覆盖。

## 2. 配置目录文件

### `settings.json`

`qt_hook_core::Settings` 序列化（camelCase），保存时额外写入 `usage_excluded` 与 `version`：

```json
{
  "theme": "system", "language": "zh",
  "close_to_tray": true, "show_tray": true,
  "remember_window_size": true, "always_on_top": false,
  "check_updates_on_start": true, "auto_download_updates": false,
  "skipped_update": null, "hardware_acceleration": true,
  "prevent_sleep": false, "notify_download": false,
  "proxy": "auto",
  "monitor_enabled": false, "monitor_background": true, "monitor_seconds": 3,
  "usage_enabled": false, "usage_minutes": 5,
  "usage_excluded": ["example-app"], "version": 1
}
```

约束：`monitor_seconds ∈ {1,2,3,5,10}`、`usage_minutes ∈ {1,5,10,30}`，非法值拒绝保存。排除项大小写不敏感匹配应用 id 或名称。

## 3. 数据目录文件

### `download-auth.json`

下载认证与下载目录设置（`auth/mod.rs`，`deny_unknown_fields`）：

```json
{
  "mode": "off | browser | file",
  "browser": "chrome", "profile": "/abs/path/Default",
  "cookieFile": "/abs/path/cookies.txt",
  "cookieTtlMinutes": 10080,
  "destination": { "folder": "~/Downloads", "rate": 0,
                   "prevent_sleep": false, "notify_download": false }
}
```

`rate` 单位 MiB/s，0 为不限速。`mode=off` 保存时清空 browser/profile/file；详细生命周期见 [Cookie 认证机制](/docs/internals/download-auth)。

### `imported-cookies/cookie-*.txt`

通过界面粘贴导入的 Netscape Cookie 副本（仅 `file` 模式）。替换 Cookie 文件时旧副本删除；文件本身是凭据，权限随用户目录。

### `download-tasks.json`

`Vec<SavedTask>` 数组，任务卡与队列的唯一快照。整批校验后才恢复（任一 URL 非法或目录非绝对路径则整体失败，避免半截卡片）。`SavedTask` 字段：

- `job: JobSnapshot`（`packages/download/src/snapshot.rs`：URL、媒体信息、目录、队列位置 `queue_order`、状态等）；
- `created_at`（毫秒时间戳）、`quality: Option<u16>`、`heights: Vec<u16>`；
- `formats: Vec<PreviewFormat>`、`selection_fallback`、`needs_auth`；
- `preview_incomplete`（探测中/失败的标记，默认 false）。

恢复后队列默认暂停；运行中的任务回到等待状态，不自动重下。

### `downloads.json`

`Vec<Record>` 下载历史，仅保留成功/失败记录：

```json
{ "title": "...", "directory": "/path", "timestamp": 1700000000000, "success": true }
```

由 `History` 单写者（mpsc + watch）维护，原子写。

### `app-usage.json`

`usage::Store`：

```json
{
  "excluded": ["app-id-or-name"],
  "days": { "2027-01-01": { "com.example.app": 3600 } },
  "names": { "com.example.app": "示例应用" }
}
```

- `days` 键必须是 `YYYY-MM-DD`（本地时区），值为各应用当日秒数；加载时修剪为最近 **62 天**（`KEEP_DAYS`）。
- `excluded` 去重并 trim，匹配 id 或名称（大小写不敏感）。
- 保存前先重新加载校验，损坏文件不会被空数据覆盖。

### `dashboard.json`

远程看板配置，顶层为：

```json
{
  "sharing_enabled": true,
  "session": { "url": "https://hook.top", "device": { },
               "id": "<设备UUID>", "token": "<43 位 Base64URL>",
               "interval": 5 }
}
```

`session` 缺失时视为未配对；`device` 是配对时上报的 13 字段设备资料（结构见 [Web API](/docs/web/api#section-device设备资料)）。深链配对成功后由远程 worker 原子更新。

### `window.json`

`{ "width": 1179, "height": 689 }` 逻辑尺寸；仅记录非最大化/最小化/全屏状态下的普通窗口大小，`remember_window_size` 关闭时不写。

### `tools/`

托管的 yt-dlp 与 FFmpeg 安装目录（`managed.rs`/`release.rs`），含版本清单 JSON 与原子切换的可执行文件；`tools` 同时是下载服务解析工具的根目录。

### `qt-hook/covers/*.cover`

任务封面缓存（`cover_cache.rs`）。文件名由链接/缩略图摘要生成，扩展名固定 `.cover`；缓存可跨重启复用，在线获取失败时回退占位。

## 4. 临时目录（系统 temp，非持久）

| 路径 | 内容 | 清理 |
| --- | --- | --- |
| `<temp>/qt-hook-cookies/<sha256(selector)>.txt` | 过滤后的 B 站 Cookie jar，Unix 目录权限 0700 | 按 TTL 失效覆盖，不主动删除 |
| `tempfile` 随机 `.txt` | yt-dlp 导出中转、文件模式 `--cookies` 副本 | 命令结束即删 |
| 下载临时分片/合并产物 | yt-dlp/FFmpeg 工作文件 | 完成后由下载库清理 |

## 5. 本地传输端点（非文件，但属于本地数据面）

- Unix：`~/.qt-hook-dev/monitor-window.sock`（注意在 HOME，不在数据目录）。
- Windows：`\\.\pipe\qt-hook-dev-monitor-window-v1`，带用户级 ACL。
- 协议：4 字节小端长度前缀 + JSON 快照；空闲超时 1.5 秒，快照 ≤ 1 MiB，图标 ≤ 24 KiB。这是开发期网站与桌面端的本机通道，不经过公网；远程模式不走它。

## 6. 服务端 SQLite（Next-web，不在桌面端）

看板与账号数据存放在服务器 `QT_DASHBOARD_DB` 指向的单个 SQLite（生产为 `/opt/qt-hook/data/dashboard.sqlite`，属主 qt-hook，目录 700/文件 600）。桌面端只通过 HTTPS JSON 与之交互，从不直接打开该文件。

- **看板表**：设备、样本（按设备保留 30 分钟/最多 1800 点）、图标等，结构与字段见 [API 接口参考](/docs/web/api)（含 6 设备上限、令牌与图标校验）。
- **账号表**（`lib/auth/store.ts`，与看板库同文件、`auth_` 前缀）：

| 表 | 关键字段 | 说明 |
| --- | --- | --- |
| `auth_users` | `id`(UUID)、`email` UNIQUE、`password`（scrypt 串，可空）、`createdAt/lastLoginAt` | 旧库自动 `ALTER TABLE` 补 `password` 列 |
| `auth_codes` | `email` PK、`hash`（HMAC）、`attempts`、`expires`、`createdAt` | 6 位验证码，10 分钟有效，错 5 次作废 |
| `auth_code_sends` | `email`、`time` | 验证码 60 秒冷却与每日 10 次上限的依据 |
| `auth_sessions` | `hash`（令牌 HMAC）、`userId` 外键级联、`expires`、`createdAt` | 30 天会话；登出/改密/重置即删 |
| `auth_reset_tokens` | `hash`（令牌哈希）、`userId`、`expires`、`createdAt` | 32 字节令牌，30 分钟单次；同用户新申请删旧令牌；重置后级联删会话 |
| `auth_reset_sends` | `email`、`time` | 重置邮件 60 秒冷却与每日 5 次上限的依据 |

网站侧会话 Cookie 名为 `qt_session`（HttpOnly/SameSite=Lax/Secure，30 天）；接口契约与限流见 [API 接口参考](/docs/web/api#section-账号与认证邮箱验证码--密码)。

## 7. 维护注意

- 新增持久化字段一律 `#[serde(default)]`，旧文件缺失字段时不得让整个加载失败；参照 `SavedTask.preview_incomplete`、`usage.Store` 的写法。
- 路径改动要同时更新 `settings::setup` 与本页；测试里的临时目录结构可作为事实样例（`src-tauri/src/downloads/tests.rs`、各 crate `#[cfg(test)]`）。
- 任何凭据类文件（Cookie、dashboard token）不得复制进仓库、日志或诊断包；`dashboard.json` 与 `download-auth.json` 都在用户数据目录，不随应用分发。
- 服务端数据库迁移只做向前兼容的 `ALTER`/`CREATE TABLE IF NOT EXISTS`，不删列；备份与权限由部署脚本负责（见 [CI](/docs/delivery/ci)）。
