---
title: B 站接口与解析：11 个原生 API 如何驱动下载
---

本文面向维护者，说明 B 站链接从分类、分集解析、清晰度探测到入队的完整机制。认证细节见 [Cookie 认证机制](/docs/internals/download-auth)，用户操作见 [Bilibili 下载](/docs/download/bilibili)。

## 1. 为什么是"原生优先，yt-dlp 兜底"

B 站链接先走 `api.bilibili.com` 原生接口：响应结构化、无需启动外部进程即可拿到几百集列表与 DASH 清晰度。当接口不支持、字段缺失、登录受限或清晰度异常时，由 yt-dlp 复核与下载；元数据与播放权限分开处理——即使拿不到流，也保留标题、封面和时长。

入口：`packages/download/src/bilibili/mod.rs`，统一由 `playlist::preview`（选集）与 `bilibili::probe`（清晰度）调用。

## 2. 链接分类（先分类，再选接口）

| URL 形态 | 目标类型 | 处理模块 |
| --- | --- | --- |
| `/video/BV…`、`/video/av…`（支持 `?p=`，范围 1..100000） | UGC 视频/多 P/内嵌合集 | `playlist.rs` |
| `/bangumi/play/ss…` / `ep…` | 番剧整季 / 单集 | `bangumi.rs` |
| `/cheese/play/ep…` | 课程（PUGV） | `mod.rs::course_*` |
| `space.bilibili.com/<mid>`、`/video`、`/lists`，及 `www.bilibili.com/space/<mid>` | UP 主投稿 / 合集系列 | `space.rs` |
| 其他站点 | 不解析，直接 yt-dlp | `playlist.rs` |

`?p=` 超出分 P 范围时回退第 1 集（`valid_page`）；`requires_playlist` 决定是否弹选集窗口（普通视频不弹）。

## 3. 11 个原生 API 总表

去重后代码中恰好 11 个 `api.bilibili.com` 端点，按五类内容形态组织。所有请求经 `api.rs` 统一发出。

### 一、普通视频 / 多 P（UGC）

| # | 方法与路径 | 触发阶段 | 关键入参 | 消费字段 | 代码 |
| --- | --- | --- | --- | --- | --- |
| 1 | `GET /x/web-interface/view` | 选集解析、清晰度探测 | `bvid=` 或 `aid=` | `title`、`pic`、`duration`、`cid`、`pages[]`（`cid/part/duration`）、`ugc_season.sections[].episodes[]` | `playlist.rs` |
| 2 | `GET /x/player/playurl` | 清晰度探测 | `bvid/aid` + `cid` + `qn=127&fnval=4048&fnver=0&fourk=1` | `dash.video[]`（`baseUrl`、`height`、`bandwidth`、`frameRate`） | `quality.rs` |
| 3 | `GET /x/web-interface/nav` | 低清/受限后判定登录态 | 无（带 Cookie） | `data.isLogin`；`code=-101` 视为未登录 | `quality.rs::nav_login` |

### 二、番剧 / 影视（PGC）

| # | 方法与路径 | 触发阶段 | 关键入参 | 消费字段 | 代码 |
| --- | --- | --- | --- | --- | --- |
| 4 | `GET /pgc/view/web/season` | 整季/单集解析、清晰度元数据 | `season_id=` 或 `ep_id=` | 顶层 `episodes[]`，空时回退 `section[].episodes[]`；`id/title/long_title/cover/duration` | `bangumi.rs`、`quality.rs` |
| 5 | `GET /pgc/player/web/playurl` | 清晰度探测 | `ep_id=` + 同一组 `qn/fnval` 参数 | `dash.video[]`、`is_preview`（试看标记） | `quality.rs` |

注意响应信封不同：UGC 取 `code/data`，PGC 取 `code/result`（`api::api` 与 `api::pgc` 两个解析器）。

### 三、课程（PUGV）

| # | 方法与路径 | 触发阶段 | 消费字段 | 代码 |
| --- | --- | --- | --- | --- |
| 6 | `GET /pugv/view/web/season` | 课程选集（不带 Cookie） | `episodes[]`（`id/title/duration`）、`title`、`cover`；时长为秒 | `mod.rs::course_*` |

### 四、UP 主空间（投稿、合集、系列，4 个）

| # | 方法与路径 | 用途 | 分页常量 | 代码 |
| --- | --- | --- | --- | --- |
| 7 | `GET /x/series/recArchivesByKeywords` | 投稿视频（`order=pubdate`） | `pn/ps=30`，最多翻 20 页 | `space.rs::read_uploads` |
| 8 | `GET /x/polymer/web-space/seasons_series_list` | 合集/系列分组清单（先拿分组 ID 与类型） | `page_num/page_size=20`，最多 50 页 | `space.rs::fetch_all` |
| 9 | `GET /x/polymer/web-space/seasons_archives_list` | 合集（Season）内稿件 | `season_id`，`ps=30`，每组最多 40 页 | `space.rs::fetch_group` |
| 10 | `GET /x/series/archives` | 系列（Series）内稿件 | `series_id`，`pn/ps=30`，每组最多 40 页 | `space.rs::fetch_group` |

分组内联了 `archives` 且数量已达 `meta.total` 时跳过第 9/10 个请求；分组稿件以 4 并发（`buffer_unordered(4)`）拉取后按原顺序合并。

### 五、观看历史（1 个）

| # | 方法与路径 | 用途 | 代码 |
| --- | --- | --- | --- |
| 11 | `GET /x/web-interface/history/cursor?ps=30&business=pgc&max=&view_at=` | 番剧整季链接定位最近观看集；最多 3 页，`cursor.max/view_at` 不推进时停止 | `api.rs::watched_episodes` |

第 11 个接口**只在整季（ss）链接时**与 season 解析并发预取；单集（ep）链接不请求。

两个"合集"不要混淆：`view` 响应里的 `ugc_season` 是**内嵌字段**（不额外发请求，按 `bvid` 去重）；UP 主空间的合集/系列才需要第 8–10 个接口分页。

## 4. 请求横切机制（`api.rs`）

- **Referer**：按内容形态伪装为对应播放页或 `space.bilibili.com/<mid>/lists`、`/account/history`；需要登录的接口才带 Cookie 头（番剧选集列表 `pgc/view/web/season` 在列表阶段**不带 Cookie**，播放接口才带）。
- **超时**：清晰度客户端 8 秒（`quality.rs::TIMEOUT`），列表与课程封面客户端 15 秒/8 秒；代理走 `qt-hook-core` 的 `proxy::http_client`。
- **412 风控**：最多尝试 3 次，间隔 `700 * (attempt+1)` 毫秒（700ms、1400ms）；仍 412 映射 `playlist_empty_anonymous`。
- **业务错误码**：`-352/-401/-403` 统一映射 `playlist_empty_anonymous`（需要登录/受限）；其他非 0 与网络/解析失败映射 `playlist_unavailable`。错误码通过 `PlaylistError.code` 传给前端做 i18n。

## 5. 统一数据契约

五种来源最终都转换为同一个结构（`packages/download/src/playlist.rs`），前端只有一个选集弹窗：

```rust
PlaylistEntry { index, id, title, url, duration: Option<f64> }
PlaylistPreview {
    title, total, truncated, next_start: Option<usize>,
    focus_id: Option<String>, warnings: Vec<String>, entries
}
```

- `duration` 单位在解析层统一为**秒**：UGC `pages[].duration` 本身是秒；PGC `episodes[].duration` 是毫秒，除以 1000；课程是秒，不换算。
- 去重：番剧按 `id`（`ep_id`），UGC 内嵌合集按 `bvid`，均用 `HashSet`；跨页合并用 `PlaylistEntry::identity()`（BV 链接规范化、YouTube `v`/`youtu.be` 等）。
- 分页：首批 `FIRST_PAGE=100`、续页 `NEXT_PAGE=50`（`playlist.rs` 常量），`paginate` 负责按 `start/limit` 截断并设置 `truncated/next_start`；源序号冲突只重排新行，不改变已勾选。
- 焦点：多 P 定位 `?p=` 对应项；番剧 ep 链接定位该集；整季优先用观看历史；UGC 合集定位当前 BV。

## 6. 清晰度探测与回退决策

`quality.rs::probe` 流程：

1. 取 Cookie（浏览器模式可强制刷新），按视频/番剧选择第 2 或第 5 个接口；
2. 从 `dash.video[]` 提取候选：高度（1..16384 校验）、`bandwidth/1000` 为 kbps、`frameRate` 拼标签；格式 ID 从 `.m4s` 文件名末尾数字提取（如 `-30120.m4s` → `30120`，与 yt-dlp 格式编号一致）；
3. 回调 `on_metadata` 写入标题/封面/时长（封面经 `clean_thumbnail` 清洗）；
4. `low_quality` 判定：存在 `cookie_issue`，或所有档位 ≤ 480P；
5. 低清且未关闭 Cookie 时：`nav` 查登录态；浏览器模式且 `isLogin=false` 则强制重新导出一次 Cookie，变化后重试探一次；
6. 仍受限则写入 `CookieIssue`（`NotLoggedIn`/`Restricted`/`PreviewOnly`/`LoginUnknown`），**任务卡据此提示，下载阶段由 yt-dlp 复核**。

`is_preview=true/1` 标记试看；即使 DASH 为空，也保留元数据预览（`build_preview` 空格式列表），不丢弃条目。

## 7. 两级缓存

| 缓存 | 位置 | TTL/容量 | 键 |
| --- | --- | --- | --- |
| `view` 接口 | `playlist.rs::ViewCache`（进程内静态） | 120 秒 / 32 条 | 视频 ID + 代理 + Cookie 的 SHA-256；`OnceCell` 合并同键并发请求 |
| UP 合集/系列 | `space_cache.rs` | 120 秒 / 8 个空间 | `mid` + 认证模式/浏览器/profile/文件路径（不含代理） |

注意：Cookie jar 缓存键只有 `bilibili.com|<selector>`（见 [Cookie 认证机制](/docs/internals/download-auth#section-4-缓存与失效条件)），不要与上面两个缓存混淆。

## 8. 代码索引与测试

| 职责 | 代码 |
| --- | --- |
| 链接分类、课程、总入口 | `bilibili/mod.rs` |
| HTTP、错误码、观看历史 | `bilibili/api.rs` |
| UGC 多 P、内嵌合集、view 缓存 | `bilibili/playlist.rs` |
| 番剧 PGC 解析 | `bilibili/bangumi.rs` |
| 清晰度、DASH、登录/试看判定 | `bilibili/quality.rs` |
| UP 投稿、合集/系列 | `bilibili/space.rs`、`space_cache.rs` |
| 统一契约、分页、yt-dlp 回退入口 | `packages/download/src/playlist.rs`、`lib.rs` |

单测覆盖：链接分类、`p` 越界、时长毫秒换算、番剧 section 补齐与去重、焦点集、格式 ID 提取、试看/登录独立性、view 缓存按代理与 Cookie 隔离、合集缓存键分区、历史游标翻页。

## 9. 维护注意

- B 站调整字段时，优先改 `api.rs` 信封解析与各 `parse_*`；不要在 UI 层兼容字段。
- 新增端点后，在本页第 3 节表格补一行，并同步 `api.rs` 的错误分类。
- `qn=127/fnval=4048` 是当前取最高 DASH 的参数组合；改参数前先用真实账号验证字段与格式 ID。
- 代理、Cookie 摘要变化必须能使缓存失效（现有 `ViewKey`/`space_cache::key` 已覆盖），新增缓存时沿用同样的键设计。
