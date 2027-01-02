QT-Hook 的博客索引和配图可以公开读取。本机监控只供同机开发使用；私有看板由桌面端上报，可在浏览器直接查看。接入实时数据时，先区分两种事件流：**本机按事件替换或追加样本，私有看板每次都替换整个快照**。

## 公开内容

### GET /api/blog-search

无需认证或参数。接口不接收搜索词，返回 `200 application/json` 和文章索引数组。每项的 `href` 是文章详情路径，`label` 是标题，`keywords` 是用空格连接的分类和标签。客户端自行筛选，不含正文全文。

响应设置 `Cache-Control: no-store`。站内搜索弹窗仍可在 60 秒内复用已加载的索引。假设本机站点已在默认端口运行，可直接查看当前结果：

```bash
curl --fail --silent --show-error http://localhost:3000/api/blog-search
```

### GET /blog-assets/[slug]/[...asset]

配图路径不带 `/api` 前缀。`slug` 是目录式文章标识，`asset` 是文章目录内的图片路径，例如 `/blog-assets/example/images/cover.webp`。无需认证。成功返回 `200`、图片字节和对应的 `Content-Type`，并设置 `no-cache` 和 `nosniff`。

只提供 PNG、JPG、JPEG、WebP、AVIF、GIF 普通文件。文章或图片不存在、同名独立文章优先、路径非法或越界、类型不支持时返回 `404`。此接口不提供文章源文件。

## 本机监控

三个接口都要求 `NODE_ENV=development`，`Host` 为 `localhost`、`127.0.0.1` 或 `[::1]`（可带端口），且 `Sec-Fetch-Site: same-origin`。任一条件不满足即返回 `404`。请从回环地址的开发站点发起同源请求，不要直接在地址栏打开接口。

网站开发服务与桌面端（调试版或正式版）需使用同一系统用户，桌面端开启本地直连。Windows 服务端读取命名管道 `\\.\pipe\qt-hook-dev-monitor-window-v1`，按 4 字节小端无符号长度读取响应体；Unix 服务端读取 `~/.qt-hook-dev/monitor-window.sock` 直到连接结束。两者的空闲超时为 1.5 秒，快照上限 1 MiB，图标上限 24 KiB。

### GET /api/monitor

| 查询参数 | 默认值 | 含义 |
| --- | --- | --- |
| `minutes` | `30` | 历史窗口，只允许 `1`、`5`、`15`、`30` 分钟 |
| `after` | `0` | 上一条样本的 Unix 毫秒时间，非负安全整数 |

成功返回 `200 application/json`，不缓存。`running` 表示是否采集，`intervalMs` 是采样间隔（毫秒），`samples` 是样本数组。`device` 和 `apps` 按实际返回值更新。参数非法返回 `400`，套接字读取失败或快照为空返回 `503`。

- `after=0` 或窗口内找不到游标时，`reset: true` 表示用 `samples` 替换历史，即使数组为空。
- 游标有效时，只追加 `time > after` 的样本。下次传最后一条样本的 `time`；没有新增样本时保留原游标。

在本机开发站点的浏览器控制台读取最近 5 分钟，仅显示状态和样本数：

```js
(async () => {
  const res = await fetch('/api/monitor?minutes=5&after=0')
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const { running, reset, samples } = await res.json()
  console.log({ running, reset, count: samples.length })
})()
```

### GET /api/monitor/stream

只需传可选的 `minutes`，取值同快照，但默认 **5 分钟**。非法值返回 `400`。成功返回 `200 text/event-stream`。服务端从全量快照开始，之后每 500 毫秒尝试读取一次，前一次未完成则跳过。新版桌面端按采样序号续传，旧版按时间戳续传；游标由服务端维护，浏览器不必传 `after`，也不应把样本的 `time` 当作唯一标识。

用 `EventSource.addEventListener` 监听下列事件，按 JSON 解析 `event.data`。流建立后，读取失败通过事件表示，不会改发 HTTP `503`。

| 事件 | 数据与处理 |
| --- | --- |
| `snapshot` | 首次连接或游标重置，替换历史。首次读取失败为 `{"running":false,"reset":true,"samples":[]}` |
| `samples` | 追加 `samples`，更新 `running`、`intervalMs` 和返回的 `apps` |
| `status` | 无新增样本时更新状态、间隔和可用的应用列表；后续读取失败为 `{"running":false,"disconnected":true}`，不要补零或清空曲线 |

### GET /api/monitor/icon

传 `?icon=摘要`，取自本机 `apps` 条目的 `icon`，不要传应用名或设备 ID。两种看板的摘要均为 **WebP 文件原始字节的 SHA-256，64 位小写十六进制**。

成功返回 `200 image/webp`，`Cache-Control: private, max-age=300`，并设置 `nosniff`。缺少摘要或格式错误返回 `400`，桌面端未提供图标或内容摘要不符返回 `404`，套接字读取失败、超时或超限返回 `503`。

## 账号与认证（邮箱验证码 + 密码）

认证与看板共用 `QT_DASHBOARD_SECRET` 和 `QT_DASHBOARD_DB`，数据落在同一 SQLite 的 `auth_*` 表（表结构见[本地数据模型](/docs/internals/data-model#section-6-服务端-sqlitenext-web不在桌面端)）。所有路由均为 `runtime = "nodejs"`，响应头固定 `Cache-Control: private, no-store, no-transform` 与 `X-Content-Type-Options: nosniff`，因此 CDN 的 `/api/` 不缓存规则已覆盖它们。

- **配置缺失**：密钥/数据库不满足校验时所有需要数据库的接口返回 `503 {"error":"unavailable"}`；发信接口还要求 `RESEND_API_KEY`（`re_` 开头），否则 `503 mail_not_configured`。
- **会话 Cookie**：`qt_session`，HttpOnly、`SameSite=Lax`、生产环境 `Secure`、`Path=/`、`Max-Age=2592000`（30 天）。数据库只存令牌的 HMAC 哈希；登出/改密/重置会删除服务端会话。
- **用户对象**：`{"id":"<UUID>","email":"...","hasPassword":true|false}`。邮箱规范化为小写并 trim。
- **密码策略**：8–128 位且必须同时含字母与数字；存储为 Node 内置 scrypt（16 字节随机盐、64 字节派生，格式 `scrypt$<saltHex>$<hashHex>`，`timingSafeEqual` 校验），无第三方依赖。
- **重置链接站点地址**：优先 `SITE_URL`，否则取 `X-Forwarded-Proto` + `Host`（只接受合法主机名），兜底 `https://hook.top`。

### POST /api/auth/code：发送登录验证码

正文 `{ "email": "a@example.com" }`。成功 `200 {"ok":true}`，Resend 发信失败返回 `502 mail_failed` 并**作废本次验证码**。

业务限制（按邮箱，存在数据库）：6 位数字码，10 分钟有效；60 秒发送冷却（`429 cooldown`）；每邮箱每 24 小时最多 10 封（`429 rate_limited`）。

### POST /api/auth/verify：验证码登录/注册

正文 `{ "email", "code" }`，`code` 必须是 6 位数字字符串。成功 `200 { user }` 并 `Set-Cookie: qt_session=...`。错误：`400 invalid_input`；`401 invalid_code` / `expired_code` / `too_many_attempts`（同一码连续错 5 次作废）。首次验证成功自动建用户。

### POST /api/auth/login：密码登录

正文 `{ "email", "password" }`。成功 `200 { user }` 并写会话 Cookie。邮箱不存在与密码错误统一返回 `401 invalid_credentials`（防枚举）；账号存在但未设密码返回 **`409 no_password`**，前端引导改用验证码登录。

### POST /api/auth/password：设置/修改密码（需登录）

正文 `{ "newPassword", "currentPassword"? }`。未登录 `401 unauthorized`；新密码不满足策略 `400 {"error":"weak_password","message":"…中文原因…"}`；已有密码但原密码错误 `401 invalid_password`。首次设置密码可省略 `currentPassword`。成功 `200 {"ok":true}`，不吊销其他会话。

### POST /api/auth/forgot：发起密码重置

正文 `{ "email" }`。**无论邮箱是否注册都返回相同的 `200 {"ok":true}`**，避免账号枚举；仅对已注册邮箱实际发信。重置令牌为 32 字节随机 base64url，30 分钟有效、单次使用；同一用户重新申请会使旧链接立即失效。每邮箱 60 秒冷却、每 24 小时最多 5 封（超限 `429 cooldown` / `rate_limited`）。发信失败 `502 mail_failed` 并作废令牌。邮件中的链接为 `<站点>/reset-password?token=<令牌>`。

### POST /api/auth/reset：使用重置链接设置新密码

正文 `{ "token", "password" }`。成功后：更新密码、**吊销该用户全部既有会话**、为当前浏览器签发新会话，返回 `200 { user }` 与新 Cookie。令牌缺失/过期/已用返回 `400 invalid_reset_token`；弱密码 `400 weak_password`。

### POST /api/auth/logout：登出

无正文。删除当前会话行并清空 Cookie，始终返回 `200 {"ok":true}`（即使会话已不存在）。

### GET /api/auth/me：当前用户

带有效会话返回 `200 { user }`（`hasPassword` 供前端决定是否显示「当前密码」）；未登录 `401 {"error":"unauthorized"}`。

### 认证接口限流

限流为**进程内固定窗口桶**（与看板同一策略，不采信转发 IP），每个动作独立计数，窗口 60 秒；超限统一 `429 {"error":"rate_limited"}`：

| 动作（`allowed(key)`） | 每 60 秒上限 | 对应路由 |
| --- | --- | --- |
| `code` | 10 | `POST /api/auth/code` |
| `verify` | 30 | `POST /api/auth/verify` |
| `login` | 20 | `POST /api/auth/login` |
| `forgot` | 10 | `POST /api/auth/forgot` |
| `reset` | 20 | `POST /api/auth/reset` |
| `password` | 10 | `POST /api/auth/password` |

这是全局粗粒度桶；更细的冷却与每日上限在数据库层按邮箱执行（见上）。两者是两层独立限制。

## 私有看板的访问条件

私有看板默认关闭。服务端需设置 `QT_DASHBOARD_DB` 为可写、持久化且不公开下载的 SQLite 文件绝对路径。`QT_DASHBOARD_SECRET` 原值最长 512，去除首尾空白后至少 24 个字符且至少包含 10 种不同字符，仅用于服务端哈希。配置缺失或校验不通过返回 `404`。**查看设备数据、订阅事件流和读取图标公开，无需登录；但生成配对码（设备绑定凭据）必须携带有效 `qt_session` 登录会话**，未登录返回 `401`。

- 远程请求必须用 HTTPS。只有 URL 和 `Host` 都是回环地址时才允许 HTTP。若带 `Origin`，必须同源；若带 `Sec-Fetch-Site`，只接受 `same-origin` 或 `none`。
- 需要正文时发送 `Content-Type: application/json` 和 UTF-8 JSON 对象，整个请求体最多 65,536 字节。表中的 `{ 字段 }` 表示对象结构，`?` 表示可省略，不是字段名的一部分。
- **设备**使用 `Authorization: Bearer <token>`，正文 `id` 必须与令牌对应。设备 ID 是小写 UUID v4，令牌为 43 个 Base64URL 字符。不要把配对码或令牌放进 URL、日志或前端代码。

## 配对和设备管理

以下操作成功均返回 `200`。除表中另列的响应外，JSON 为 `{"ok":true}`。网页生成配对码后，桌面端配对成功即可独立上报，不依赖浏览器持续在线。

| 方法与路径 | 权限 | JSON 正文 | 成功结果 |
| --- | --- | --- | --- |
| `POST /api/dashboard/code` | 已登录账号（`qt_session` Cookie） | 无需正文 | `{ code }`，32 位小写十六进制，5 分钟内可成功使用一次；未登录 `401` |
| `POST /api/dashboard/pair` | 持有配对码的桌面端 | `{ code, device }` | `{ id, token }`，令牌仅在此时返回，交由设备安全保存 |
| `POST /api/dashboard/report` | 设备 | `{ id, intervalSeconds, sample, device?, apps? }` | 缺图时另含 `missingIcons` 摘要数组 |
| `POST /api/dashboard/unpair` | 设备 | `{ id }` | 解除本设备配对 |

最多配对 6 台设备。满额返回 `409`，不消耗有效配对码；旧设备解绑后可在原码有效期内重试。解绑会删除该设备的样本和图标。服务端最多保留 6 个配对码，继续签发可能使旧配对码提前失效。

## 配对和上报字段

下文的非负安全整数范围为 `0` 至 `9007199254740991`。`device`、非空 `sample` 和每个应用对象都须按规定字段提交，不能添加额外字段。

### device：设备资料

配对时必传，上报时省略则沿用原资料。更新时须提交完整的 13 个字段。

| 字段 | 类型和限制 |
| --- | --- |
| `name`、`hostname`、`os`、`osId`、`kernel`、`arch`、`cpu`、`appVersion` | 字符串，每项长度最多 256，不含控制字符 |
| `cores`、`threads` | 核心数和线程数，非负安全整数 |
| `memoryBytes`、`diskBytes`、`bootTimeMs` | 内存和磁盘容量（字节）、启动时间（Unix 毫秒），均为非负安全整数 |

### sample：单次读数

`intervalSeconds` 是远程同步间隔，只接受数字 `5`、`10`、`30`。`sample` 不能省略。传 `null` 表示暂停，仍更新最后联系时间，不写入新样本。正常上报传含以下 10 个字段的对象，而非数组。

| 字段 | 单位和限制 |
| --- | --- |
| `time` | Unix 毫秒，非负安全整数，最多领先服务器 60 秒 |
| `cpuPercent` | `0` 至 `100`，允许小数 |
| `memoryUsed`、`memoryTotal`、`diskUsed`、`diskTotal` | 字节，非负安全整数 |
| `diskReadBytesPerSecond`、`diskWriteBytesPerSecond` | 字节/秒，`0` 至 `Number.MAX_SAFE_INTEGER`，允许小数 |
| `networkReceivedBytesPerSecond`、`networkTransmittedBytesPerSecond` | 接收和发送速率，单位、范围同磁盘速率 |

同一设备相同 `time` 的样本会被替换。上报时按最近 30 分钟、每台最多 1,800 个点裁剪。查询只展示窗口内不晚于服务器当前时间的样本。

### apps：应用使用统计

数组最多 50 项。省略则保留原列表，传 `[]` 则清空。每项包含以下字段：

- `id`、`name`：非空字符串，长度最多 128，不含控制字符。这里的 `id` 是应用标识，不是设备 UUID。
- `todaySeconds`、`weekSeconds`、`monthSeconds`：今日、本周、本月使用秒数，非负安全整数。
- `running`：布尔值，表示应用是否运行。
- `icon`：可选的图标摘要，不是图片数据或 URL。

## 远程图标的上传与读取

先上报 `apps` 中的摘要，再按 `report` 返回的 `missingIcons` 逐张上传。该数组去重，无缺图时省略。即使下次省略 `apps`，仍可收到尚未补齐的摘要。更新列表会删除该设备不再引用的图标。

### POST /api/dashboard/icon

仅设备可用。JSON 正文为 `{ id, icon, data }`，其中 `id` 是设备 ID，`icon` 是当前列表引用的摘要。`data` 是标准 Base64 字符串，不带 Data URL 前缀或换行，最长 32,768 个字符。解码后须为最多 24 KiB、可完整解码的 **72 × 72 单帧 WebP**，字节摘要须匹配 `icon`。

成功返回 `200` 和 `{"ok":true}`。编码、摘要或图像不合法返回 `400`，字符串过长返回 `413`，设备当前未引用该摘要返回 `404`。重复上传同一设备的同一图标不会新增副本。

### GET /api/dashboard/icon

无需登录即可读取。传 `?id=设备ID&icon=摘要`，两个参数均必填。成功返回 `200 image/webp`，设置 `Cache-Control: private, max-age=300, no-transform` 和 `Vary: Cookie`。`HEAD` 执行相同校验但不返回图片正文。参数非法返回 `400`，该设备下找不到图片返回 `404`。

## 私有看板事件流

### GET /api/dashboard/stream

无需登录即可订阅。成功返回 `200 text/event-stream; charset=utf-8`。不传 `id` 时按设备顺序返回最多 6 台设备，每台带最近 **1 分钟**的样本；传 `?id=设备ID` 时只返回该设备最近 **30 分钟**的详情。空值或格式错误返回 `400`；格式合法但设备不存在时返回 `{"devices":[]}`。`HEAD` 只检查参数，不占用流连接。

每条普通 `message` 的 `data` 都是完整的 `{ devices }`，没有自定义事件名。每个设备含 `id`、`device`、`intervalSeconds`、`paused`、`lastSeenMs`、`apps`、`samples`。`lastSeenMs` 是服务器记录的联系时间，不等于采样时间。样本按 `time` 升序排列。图片未上传时，流会省略对应应用的 `icon`；上传后也只发送摘要。

服务端立即检查一次，此后每 2 秒检查快照。首次及内容变化时发送完整消息，空闲达到 15 秒时发送 `: heartbeat` 注释，不触发 `message`。配置变更或请求取消时关流。两种 SSE 均设置 `X-Accel-Buffering: no`，代理也应及时转发，避免缓冲。

在私有看板页面控制台运行下例，无需登录。只显示设备数量和首个可用图标的状态，不输出设备资料。收到首条消息、发生错误或等待 10 秒后关闭连接。

```js
(() => {
  const source = new EventSource('/api/dashboard/stream')
  const timer = setTimeout(stop, 10000)
  function stop() {
    clearTimeout(timer)
    source.close()
  }
  source.onerror = stop
  source.onmessage = async (event) => {
    stop()
    const { devices } = JSON.parse(event.data)
    console.log('设备数', devices.length)
    for (const { id, apps } of devices) {
      const icon = apps.find(app => app.icon)?.icon
      if (!icon) continue
      const query = new URLSearchParams({ id, icon })
      const res = await fetch(`/api/dashboard/icon?${query}`, { method: 'HEAD' })
      console.log('图标 HTTP 状态', res.status)
      break
    }
  }
})()
```

## 错误与请求限额

本机和私有看板接口的错误响应通常没有正文。先检查 HTTP 状态，不要直接调用 `response.json()`。不支持的方法返回 `405`。`EventSource` 不直接提供 HTTP 状态；需要检查限流时，可用同源 `fetch` 对私有流发起 `HEAD` 请求，但它不检测并发流是否已满。

| 私有看板状态码 | 含义 |
| --- | --- |
| `400` | 正文不是有效 UTF-8 JSON 对象、字段或查询参数不合法、图标校验失败 |
| `401` | 未登录或会话失效时签发配对码；配对码或设备令牌无效，或令牌与设备不匹配 |
| `403` | 协议或请求来源不符合要求 |
| `404` | 看板未配置或配置无效、图标缺失或未被引用 |
| `409` | 已达 6 台设备上限 |
| `413` / `415` | 请求体或图标编码超限 / 正文类型不是 JSON |
| `429` | 操作次数或并发流超限 |
| `503` | 数据库存取或其他内部处理失败 |

私有看板按**进程和操作**分别计数，不按用户或设备分配。每个计数窗口为 60 秒，同一行列出的操作各有独立额度。每个进程最多同时打开 12 条私有看板流。

| 操作 | 每 60 秒上限 |
| --- | --- |
| `code`、`pair` | 各 30 次 |
| `unpair`、`stream` | 各 60 次 |
| `POST icon` | 600 次 |
| `report` | 900 次 |
| `GET icon` | 1,200 次 |
