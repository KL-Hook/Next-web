# HTTP 接口参考

站点有 22 个路由处理器：2 个公开内容接口、3 个本机监控接口、8 个账号认证接口和 9 个私有看板接口。页面路由与渲染方式见[站点架构](architecture.md)，桌面端如何产生数据见[资源监控](monitor.md)。

## 公开内容

### GET /api/blog-search

[搜索接口](../../app/api/blog-search/route.ts)不接收搜索词。成功返回 `200` 和 JSON 数组，每篇文章对应一个条目：

| 字段 | 来源 |
| --- | --- |
| `href` | 根据文章 slug 生成的详情地址 |
| `label` | 文章标题 |
| `keywords` | 分类与各标签用空格拼接的字符串 |

[文章索引](../../lib/blog/posts.ts)不包含正文全文。接口动态生成响应并设置 `Cache-Control: no-store`，但搜索弹窗可在 60 秒内复用已加载的条目。文章更新后，接口与已打开的页面可能短暂显示不同结果。

### GET /blog-assets/[slug]/[...asset]

[图片接口](../../app/blog-assets/%5Bslug%5D/%5B...asset%5D/route.ts)只读取目录式文章的配图。例如，文章 `example` 引用 `./images/cover.webp` 时，页面请求 `/blog-assets/example/images/cover.webp`。

- `200`：返回图片字节和对应的 `Content-Type`，设置 `X-Content-Type-Options: nosniff` 与 `Cache-Control: no-cache`。
- `404`：文章或文件不存在、同名独立文章优先、路径段非法、解析后的路径越界，或目标不是允许的普通图片文件。

支持 PNG、JPG、JPEG、WebP、AVIF、GIF。文章源文件不通过此接口提供。资源路径的改写规则见[内容管线](content-pipeline.md)。

## 本机监控

三个接口都要求 `NODE_ENV=development`、`Host` 为 `localhost`、`127.0.0.1` 或 `[::1]`（可带端口），并且 `Sec-Fetch-Site` 为 `same-origin`。条件不满足返回 `404`。快照和事件流的 `minutes` 只允许 `1`、`5`、`15`、`30`，非法参数返回 `400`。

### GET /api/monitor

[单次快照](../../app/api/monitor/route.ts)默认读取 **30 分钟**。`after` 为非负安全整数，表示上一条样本的 Unix 毫秒时间，默认 `0`。例如 `?minutes=5&after=0` 请求最近 5 分钟的完整窗口。

成功返回 `200`、`application/json` 和 `Cache-Control: no-store`。`running` 表示采集状态，`intervalMs` 表示采样间隔，`samples` 是样本数组。`reset: true` 时用返回的数组替换历史，否则追加增量。按实际响应读取 `device`、`apps`，不要假设每次都有。套接字读取失败返回 `503`。

### GET /api/monitor/stream

[本机 SSE](../../app/api/monitor/stream/route.ts)默认读取 **5 分钟**，游标由服务端维护。浏览器按事件名订阅，`data` 为 JSON：

| 事件 | 触发条件 | 客户端处理 |
| --- | --- | --- |
| `snapshot` | 首次连接或游标失效 | 替换历史；首次读取失败时收到 `{ running: false, reset: true, samples: [] }` |
| `samples` | 取得新样本 | 追加 `samples`，更新 `running`、`intervalMs` 和可用的 `apps` |
| `status` | 无增量或后续读取失败 | 正常时更新状态，不追加样本；失败时收到 `{ running: false, disconnected: true }` |

流建立后的套接字错误通过事件表达，不再返回新的 HTTP 状态码。

### GET /api/monitor/icon

以 `?icon=` 传入应用列表中的 SHA-256 摘要（64 位小写十六进制）。[本机图标接口](../../app/api/monitor/icon/route.ts)沿用快照的访问限制，返回 WebP。参数格式错误返回 `400`，图标不可用或摘要不符返回 `404`，套接字读取失败返回 `503`。

## 账号与认证

认证与看板共用 `QT_DASHBOARD_SECRET`/`QT_DASHBOARD_DB`，数据表为 `auth_*`，会话 Cookie 为 `qt_session`（HttpOnly、SameSite=Lax、30 天）。所有路由 `runtime = nodejs`，响应 `private, no-store`，经 CDN `/api/` 不缓存规则覆盖。

| 方法与路径 | 身份 | 正文 | 结果 |
| --- | --- | --- | --- |
| `POST code` | 公开 | `{email}` | 发送 6 位验证码邮件；冷却/日限按邮箱 |
| `POST verify` | 公开 | `{email,code}` | 成功建用户并写会话 Cookie |
| `POST login` | 公开 | `{email,password}` | 成功写 Cookie；无密码账号 409 `no_password` |
| `POST password` | 登录 | `{newPassword,currentPassword?}` | 设置/修改密码；首设免原密码 |
| `POST forgot` | 公开 | `{email}` | 无论邮箱是否存在都返回相同结果；发重置邮件 |
| `POST reset` | 公开 | `{token,password}` | 重置并吊销全部旧会话、签发新会话 |
| `POST logout` | 公开 | 无 | 删会话并清 Cookie，始终 200 |
| `GET me` | 登录 | 无 | `{user}`（含 `hasPassword`），未登录 401 |

密码策略为 8–128 位且含字母和数字，scrypt 存储。进程内固定桶限流（每 60 秒）：`code` 10、`verify` 30、`login` 20、`forgot` 10、`reset` 20、`password` 10；邮箱级另有 60 秒冷却与每日上限（验证码 10、重置 5）。完整状态码与字段见站内 [API 接口参考](../../content/docs/web/api.md#section-账号与认证邮箱验证码--密码)。

## 私有看板

[看板路由](../../app/api/dashboard/)共用[请求处理器](../../lib/monitor/remote.ts)。以下路径均以 `/api/dashboard/` 开头。远程请求必须使用 HTTPS；HTTP 仅允许请求 URL 和 Host 都指向回环地址。若携带 `Origin`，必须同源；若携带 `Sec-Fetch-Site`，只接受 `same-origin` 或 `none`。

需要正文时，使用 `Content-Type: application/json`，发送不超过 65,536 字节的 UTF-8 JSON 对象。下表中的字段组合表示对象结构。普通操作成功返回 `200` 和 `{ "ok": true }`，其他返回值单独标出。

| 方法与路径 | 身份 | 正文 | 成功结果 |
| --- | --- | --- | --- |
| `POST code` | 无需登录 | 无需正文 | `{ code }`，32 位十六进制配对码，5 分钟内可成功使用一次 |
| `POST pair` | 持有配对码的桌面端 | `{ code, device }` | `{ id, token }`，设备令牌仅在配对成功时返回 |
| `POST report` | 设备 | `{ id, intervalSeconds, sample, device?, apps? }` | 缺少图标时另返回 `missingIcons` 摘要数组 |
| `POST icon` | 设备 | `{ id, icon, data }` | 保存该设备当前列表引用的图标，`data` 为标准 Base64 编码的 72 × 72 WebP，解码后最多 24 KiB |
| `GET icon` | 无需登录 | 无；查询参数 `?id=设备ID&icon=摘要` | 返回该设备的 WebP 图片 |
| `POST unpair` | 设备 | `{ id }` | 解除本设备配对 |
| `GET stream` | 无需登录 | 无；可传 `?id=` | SSE 总览或指定设备详情 |

查看和生成配对码公开，无需登录。

设备请求使用 `Authorization: Bearer <token>`，且 `id` 必须与令牌对应。设备 ID 使用小写 UUID v4。

### 配对和上报字段

`device` 必须恰好包含以下 13 个字段。配对时必传，上报时省略则沿用原资料。

- 字符串：`name`、`hostname`、`os`、`osId`、`kernel`、`arch`、`cpu`、`appVersion`。每项长度不超过 256，不含控制字符。
- 非负安全整数：`cores`、`threads`、`memoryBytes`、`diskBytes`、`bootTimeMs`。

`intervalSeconds` 只接受数字 `5`、`10` 或 `30`。`sample` 必传，显式传 `null` 表示暂停采样；非空时必须恰好包含下列 10 个字段：

| 字段 | 单位和限制 |
| --- | --- |
| `time` | Unix 毫秒，非负安全整数，不得领先服务器时间超过 60 秒 |
| `cpuPercent` | 0 至 100，可带小数 |
| `memoryUsed`、`memoryTotal`、`diskUsed`、`diskTotal` | 字节，非负安全整数 |
| `diskReadBytesPerSecond`、`diskWriteBytesPerSecond` | 字节/秒，可带小数，范围为 0 至 `Number.MAX_SAFE_INTEGER` |
| `networkReceivedBytesPerSecond`、`networkTransmittedBytesPerSecond` | 接收和发送速率，单位和范围同磁盘速率 |

`apps` 最多 50 项。每项包含非空字符串 `id`、`name`（长度不超过 128，无控制字符），非负安全整数 `todaySeconds`、`weekSeconds`、`monthSeconds`，以及布尔值 `running`。可选的 `icon` 是图标内容的 SHA-256 摘要（64 位小写十六进制），事件流不包含图片本身。省略 `apps` 保留原列表，传 `[]` 清空。

### GET /api/dashboard/stream

与本机流不同，私有看板发送**不带事件名的完整快照**。使用 `EventSource.onmessage` 解析 `{ devices }`，不要把每次的 `samples` 追加到旧数组。

- 不传 `id`：按设备顺序返回最多 6 台设备，每台携带最近 1 分钟的样本。
- 传 `id`：只返回目标设备及最近 30 分钟的样本。格式错误返回 `400`；格式合法但设备不存在时，`devices` 为空数组。
- 每个设备条目含 `id`、`device`、`lastSeenMs`、`intervalSeconds`、`paused`、`apps`、`samples`。`lastSeenMs` 是服务端记录的联系时间，不是设备采样时间。

服务端立即检查一次，此后每 2 秒检查快照。数据变化时发送消息，空闲达到 15 秒时发送注释心跳。请求取消时关流。`HEAD` 通过校验后只返回响应头，不占用流连接。

### 私有看板错误与限额

| 状态码 | 含义 |
| --- | --- |
| `400` | JSON、字段类型、设备 ID 或取值不合法 |
| `401` | 配对码或设备凭据无效 |
| `403` | 传输协议或请求来源不符合要求 |
| `404` | 私有看板未配置或配置不合法 |
| `409` | 已有 6 台设备；此次失败不消耗有效配对码 |
| `413` / `415` | 正文过大 / 正文类型不是 JSON |
| `429` | 达到请求频率或并发流上限 |
| `503` | 存储或其他内部处理失败 |

限额按进程、按操作分别计数，不按用户分配。每 60 秒允许 `pair`、`code` 各 30 次，`unpair`、`stream` 各 60 次，`report` 900 次。私有看板同时最多打开 12 条流。部署与代理设置见[运维指南](operations.md)。
