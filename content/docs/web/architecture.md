从一个问题理解两个项目的分工：关掉网站后，桌面端还能下载视频吗？可以。下载队列和系统采样都在电脑上运行。只有想在浏览器里查看设备时，才需要把桌面端接入网站。反过来，读博客也不需要安装桌面应用。

## 系统边界

```text
桌面应用 QT-Hook                         网站 Next-web
  下载队列 → yt-dlp / FFmpeg → 本地文件     Markdown → 服务端渲染 → 博客、手册
  系统采样、应用统计                       GitHub 数据或本地快照 → 关于页
       │
       ├─ 本地直连 → 本机进程通信 → 开发服务器 ─┐
       └─ 上传共享 → HTTPS 上报 → SQLite ────┴→ 事件流 → 浏览器看板
```

两条监控线路可以独立使用。箭头表示业务数据的流向，不表示电脑向公网开放了一个下载服务。看板展示设备状态，不是远程控制下载队列的入口。

## 桌面端：从按钮到后台任务

`src/` 中的 Leptos 页面通过 19 个 Tauri 命令请求本机服务，`src-tauri/` 处理窗口、托盘和后台任务，浏览器中的网站不参与命令调用。桌面端的四层结构、五个 `packages/` crate 职责、后台任务与进程模型，统一在[桌面端架构](/docs/internals/desktop-architecture)说明；命令契约见 [Tauri 命令](/docs/internals/desktop-commands)。

以一次下载为例：添加链接后先由 B 站原生接口（或 yt-dlp 兜底）解析分集与清晰度，用户确认后任务进入默认暂停的队列并写入快照；点击开始才下载，音视频分离时再由 FFmpeg 合并。因此“流已下载”和“最终文件可打开”可能相隔一段时间。先看当前任务阶段，再决定查网络还是 [FFmpeg](/docs/dependencies/tools)。解析与认证的完整机制见 [B 站接口与解析](/docs/internals/bilibili-api)和 [Cookie 认证机制](/docs/internals/download-auth)。

## 网站：两类 Markdown 为什么行为不同

```agent-relay architecture
```

| 入口              | 读取路径                            | 新增内容的条件                                            |
| ----------------- | ----------------------------------- | --------------------------------------------------------- |
| `/docs`           | `content/docs/index.md`             | 保留手册首页                                              |
| `/docs/分组/页面` | `content/docs/分组/页面.md`         | 在 `lib/site/navigation.ts` 的 `docGroups` 注册分组和页面 |
| `/blog/文章名`    | `content/blog` 内的单文件或文章目录 | 使用合法文件名和文章元数据，无需修改手册导航              |

文档路由先在 `docFiles` 中查找页面，找不到就返回 404。找到后，服务端读取正文，`renderMarkdown` 生成内容和标题，阅读器据此显示章节。搜索也使用同一份导航数据。仓库顶层的 `docs/` 存放维护资料，不会自动变成站内文档。

博客由 `lib/blog/posts.ts` 扫描文章。缓存版本除文件路径外，还包含设备号、文件编号、大小与纳秒级修改和状态变更时间。这样即使编辑器用新文件替换旧文件、文章长度没变，站点也有其他线索判定内容是否变化。搜索弹窗另有短期缓存，不能只凭搜索结果判断文件是否更新。

关于页在服务端获取贡献数据，失败时可回退到 `data/github-contributions.json`。贡献图没有数据不代表博客、下载或看板也不可用。

## 看板：一条采样如何到达浏览器

1. **采集**：桌面端按设定间隔记录资源读数；应用使用统计由单独开关控制，资源曲线有数据不等于已开启应用统计。采集循环与本地服务的进程模型见[桌面端架构](/docs/internals/desktop-architecture#section-3-进程与并发模型)。
2. **传输**：本机开发时网站服务端读取同一用户的命名管道/Unix 套接字；远程模式下配对设备主动经 HTTPS 上报，站点在 SQLite 维护设备与采样。浏览器不直接打开套接字或数据库。两种线路的报文、SSE 事件与字段契约见 [API 接口参考](/docs/web/api#section-本机监控)和[私有看板事件流](/docs/web/api#section-私有看板事件流)。
3. **展示**：`app/dashboard/_components/devices.ts` 按设备 ID 合并时间窗口并保留设备顺序，`device-view.tsx` 只在在线时取最新样本；详情页展示趋势、应用统计与设备信息。

图标与读数分开传输：应用条目只引用图片摘要，服务端告知缺少哪些缩略图，设备再按需上传（WebP、72×72、≤24 KiB）。不要把本机应用图片复制进网站仓库。应用名、使用时长和缩略图都可能透露个人习惯，启用共享前请确认访问范围。当前**查看设备与 SSE 流公开，生成配对码必须登录**（`qt_session` 会话校验，见 `lib/auth/session.ts` 的 `sessionUserFromRequest`）；配对码本身是一次性绑定凭据，换取设备令牌后写入侧仍由设备令牌保护。接口见 [API 接口参考](/docs/web/api#section-账号与认证邮箱验证码--密码)。

## 选择下一步

- 部署或联调：[网站开发环境](/docs/development/stack) → [部署与运维](/docs/delivery/deployment) → [Web 仪表盘](/docs/monitor/dashboard) → [API 接口参考](/docs/web/api)。
- 修改桌面端实现：[桌面端架构](/docs/internals/desktop-architecture) → [Tauri 命令契约](/docs/internals/desktop-commands) → [本地数据模型](/docs/internals/data-model)。
- 版本与工具：[技术栈与版本](/docs/development/stack) → [持续交付](/docs/delivery/ci)。
