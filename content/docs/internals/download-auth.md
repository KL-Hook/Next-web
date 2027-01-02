---
title: Cookie 认证机制：从浏览器导出到请求注入
---

本文面向维护者，说明 QT-Hook 下载认证的完整链路。用户侧的操作与排障见 [Cookie](/docs/download/cookie)，B站接口如何消费认证结果见 [B 站接口与解析](/docs/internals/bilibili-api)。

## 1. 三种模式与持久化

设置保存在应用数据目录的 `download-auth.json`（原子写，上限 1 MiB），由 `packages/download/src/auth/mod.rs` 管理：

| 模式 | 含义 | 关键字段 |
| --- | --- | --- |
| `off`（默认） | 不使用登录 Cookie | 保存时清空 browser/profile/file |
| `browser` | 从系统浏览器导出 | `browser` + `profile` |
| `file` | 使用 Netscape 格式文件 | 绝对路径 `cookie_file`，或粘贴文本导入 |

`cookieTtlMinutes` 控制**本机缓存有效期**，不是网站登录有效期。默认 `10080`（7 天），前端预设为 10/30/60/180/1440/10080/43200 分钟，后端校验区间 `1..43200`（30 天），非法值回退默认。

粘贴的 Cookie 文本先过严格的 Netscape 七字段校验（首行必须是 `# Netscape HTTP Cookie File` 或 `# HTTP Cookie File`，拒绝 JSON 导出），写入 `imported-cookies/cookie-*.txt` 后才保存设置；替换文件时旧导入副本会被删除。

## 2. 浏览器探测与 selector

`auth/browser.rs` 探测 9 种浏览器（Chrome、Chromium、Edge、Brave、Opera、Vivaldi、Whale、Firefox、Safari），并枚举 profile：

- Chromium 系读 `<root>/Preferences` 的 `profile.name`，`Default` 排最前；Cookie 库位于 `Network/Cookies`（旧版为 `Cookies`）。
- Firefox 解析 `profiles.ini` 的 `Path/IsRelative/Name`，Cookie 库为 `cookies.sqlite`，并额外搜索 snap/flatpak 路径。
- macOS 检查 `.app` 是否存在；Windows 按 `ProgramFiles`/`LOCALAPPDATA` 定位可执行文件。
- Safari 的 selector 只有 `safari`（不指定 profile）。

yt-dlp 的 selector 格式：

```text
<browser>:<profile 绝对路径>          # 非 Linux
<browser>+gnomekeyring:<profile 路径> # Linux 上 7 种 Chromium 系
safari                                # macOS Safari
```

Linux 的 `+gnomekeyring` 是固定规则（Chromium 系全部适用，Firefox 不追加）；去掉它会让 yt-dlp 误选 `BASICTEXT` keyring，报 `cannot decrypt v11 cookies`。profile 校验拒绝 `::`、控制字符、`$`、Windows 下的 `%`，防止注入与环境变量展开歧义。

## 3. 导出、过滤与登录态判定

`auth/jar.rs` 通过托管或系统的 yt-dlp 子进程导出，命令固定为：

```text
yt-dlp --ignore-config --skip-download --flat-playlist --quiet
       --socket-timeout 10
       --cookies-from-browser <selector>
       --cookies <临时输出文件> -- https://www.bilibili.com/
```

超时 20 秒（超时杀进程），stderr 最多读 16 KiB 用于分类。导出结果立刻用 `filter_cookie_jar(text, "bilibili.com")` **只保留匹配域**（支持 `.bilibili.com` 前导点与子域）的行，其他站点 Cookie 不落盘。

登录态只认三个字段：`SESSDATA`、`bili_jct`、`DedeUserID`。判定规则（`bilibili_login_state_at`）：

- 没有任何非空 `SESSDATA` → `Anonymous`；
- 三个字段中任一过期时间 ≤ 当前时间 + 5 分钟（`EXPIRY_SKEW`）→ `Expired`；
- 否则 `LoggedIn`，`expires_at` 取三字段最早过期时间（`expiry=0` 视为会话级，不参与）。

stderr 被分类为 7 种 `CookieIssue`：`Decrypt`（DPAPI/App-Bound/keyring）、`Locked`（数据库占用）、`MissingProfile`、`Failed`、`NotLoggedIn`、`PreviewOnly`、`Restricted`、`LoginUnknown`。分类只匹配英文关键字，不回显 Cookie 内容。

## 4. 缓存与失效条件

缓存目录为系统临时目录 `qt-hook-cookies/`，Unix 下权限 `0700`；文件名是 `sha256("bilibili.com|<selector>")`，**缓存键只含域与 selector**（浏览器、keyring、profile 都在 selector 内），不含代理或 Cookie 摘要。

一份 jar 只有同时满足以下条件才被复用（`jar_fresh`）：

1. 文件年龄 `< cookie_ttl`；
2. 浏览器 Cookie 库（含 `-wal`/`-journal`）mtime 不比 jar 新超过 1 秒（`browser_db_newer`，容忍时钟差）；
3. 登录态为 `LoggedIn`；`Anonymous` 只在 5 分钟内复用，`Expired` 永不复用。

导出失败时的兜底：

- Windows 上 `Decrypt/Locked/MissingProfile/Failed` 会阻止浏览器重试，并在 TTL 内复用旧的**已登录**缓存（`usable_cache_after_failure`）；
- 通用路径：新导出没有任何 cookie 行且命令失败时，保留旧 jar 不覆盖，避免临时错误清空凭据；
- 导出成功但未登录：写缓存并返回 `NotLoggedIn`，5 分钟后才允许再次尝试。

## 5. 两条消费路径

同一份过滤后的 jar 有两个去向：

1. **B 站原生 API**：`bilibili_cookie_header*` 读取 jar，经 `cookie_header_from_text` 生成 `name=value; …` 形式的 `Cookie` 头（自动跳过已过期行、同名取最后值、保持首次出现顺序），由 [B 站接口与解析](/docs/internals/bilibili-api) 注入 `Referer` 之外的请求。
2. **yt-dlp 下载**：`apply_cookie_args` 决定参数——
   - `file` 模式：复制用户文件到临时副本，传 `--cookies <副本>`，命令结束即删，原文件不被改动；
   - `browser` + B 站链接：传上面的缓存 jar（`--cookies`），与原生接口共享同一份认证；
   - `browser` + 其他站点：不使用缓存，直接 `--cookies-from-browser <selector>` 让 yt-dlp 自行解密；
   - `off`：不加任何参数。

清晰度探测发现登录失效时（`nav` 接口 `isLogin=false`），`refresh_bilibili_cookie*` 以 `force=true` 跳过缓存重新导出一次，新 Cookie 与旧值不同才重试播放接口。

## 6. 安全边界与代码索引

- 落盘内容仅 bilibili 域；缓存目录 `0700`；Cookie 原文不进日志、错误信息或 UI（界面只展示 `CookieIssue` 文案）。
- 文件模式上限 8 MiB，粘贴文本上限同为 8 MiB 且拒绝 NUL 字节。
- Cookie 数据库被占用时建议完全退出浏览器；Linux 不要手改缓存文件。

| 职责 | 代码位置 |
| --- | --- |
| 设置模型、校验、原子持久化、粘贴导入 | `packages/download/src/auth/mod.rs` |
| 浏览器探测、profile、selector | `packages/download/src/auth/browser.rs` |
| 导出、登录态、缓存、自动刷新 | `packages/download/src/auth/jar.rs` |
| Netscape 校验、域过滤、Header 生成、yt-dlp 参数 | `packages/download/src/auth/cookies.rs` |
| 刷新触发点（480P/登录判定） | `packages/download/src/bilibili/quality.rs` |
| 下载流程注入参数 | `packages/download/src/lib.rs`（`apply_site_args`） |

测试覆盖：selector 跨平台格式、profile 解析（含 snap/flatpak）、过期判定与 5 分钟 skew、stderr 分类、旧缓存复用、域过滤与 HttpOnly、文件导入副本生命周期。

## 7. 维护注意

- 调整 TTL 默认值或预设时，同步改 `auth/mod.rs` 的 `DEFAULT/MAX_COOKIE_TTL_MINUTES`、前端 `src/download/download_auth.rs` 的预设数组与用户文档。
- yt-dlp 升级后若解密报错文案变化，需要在 `classify_export_issue` 补充关键字。
- 新增浏览器时，三处要一起改：`Browser` 枚举、`detect_browsers` 平台分支、Linux keyring 名单。
