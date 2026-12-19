# 应用架构

Next-web 用 Next.js App Router 提供页面和 HTTP 接口。判断一次改动会影响哪里，先确定数据在哪一刻进入页面：手册在构建时生成，博客在请求时读取，仪表盘还会在页面打开后持续接收数据。

## 页面与数据来源

| 地址 | 入口 | 数据如何到达页面 |
| --- | --- | --- |
| `/` | [首页](../../app/page.tsx) | 页面组合站点入口与轮播；交互和动效由客户端组件接管。 |
| `/docs` | [手册首页](../../app/docs/page.tsx) | 从 `content/docs/index.md` 读取快速开始。 |
| `/docs/[folder]/[slug]` | [手册正文](<../../app/docs/[folder]/[slug]/page.tsx>) | `generateStaticParams` 使用已登记的 `docFiles`。路径没有登记时返回 404。 |
| `/blog`、`/blog/[slug]` | [文章列表](../../app/blog/page.tsx)、[文章详情](<../../app/blog/[slug]/page.tsx>) | 两个入口都声明 `force-dynamic`，服务端读取文章目录和正文。 |
| `/about` | [关于页](../../app/about/page.tsx) | 贡献图在独立的 Suspense 边界中等待请求，再读取远端数据或快照。 |
| `/dashboard`、`/dashboard/[deviceId]` | [设备入口](../../app/dashboard/page.tsx)、[设备页](<../../app/dashboard/[deviceId]/page.tsx>) | 按运行环境与看板配置选择接入方式，浏览器接收设备更新。 |
| `/login` | [登录页](../../app/login/page.tsx) | 通用登录尚未开放。私有看板有单独的认证流程。 |

## 从布局到交互

[根布局](../../app/layout.tsx) 负责跨页结构、全局样式及 Inter、Geist Mono 字体。路由页面负责组织数据，搜索弹窗、主题控件、手册阅读器和实时图表分别管理浏览器交互。样式从 [globals.css](../../app/globals.css) 进入，按职责拆到 [styles](../../app/styles/)。

站点名称、顶栏、文档分组和搜索入口集中在[导航配置](../../lib/site/navigation.ts)。例如新增手册时，`docGroups` 决定栏目和文件名，`docFiles` 提供可生成的页面，`docLinks` 包含快速开始及各正文入口。仅在磁盘添加 Markdown 不会自动创建导航项。

[构建配置](../../next.config.ts) 在启动时检查本地动效源码。`site-signal-type` 和 `site-prism-carousel` 两个别名各自选择原组件或仓库内的回退组件。缺少可选资源时不需要自行复制授权文件。改变这些文件后重启开发服务，生产环境重新构建。

## 三条独立的数据路径

### 文章与搜索

服务端的 [blog 模块](../../lib/blog/) 读取文章，交给 [Markdown 模块](../../lib/markdown/) 处理标题、章节、链接和代码块。列表与详情直接使用服务端结果；搜索弹窗通过[搜索接口](../../app/api/blog-search/route.ts)获取索引，避免首页携带所有文章。图片请求走独立的[文章资源路由](../../app/blog-assets/)。

排查标题不一致时，依次比较文章页、索引响应和搜索弹窗。只有最后一处没有更新时，先考虑浏览器端的短期缓存。具体规则见[内容数据层](content-pipeline.md)。

### GitHub 贡献图

[贡献数据模块](../../lib/github/contributions.ts) 在服务端选择账户、请求 GitHub 并处理降级。无可用令牌或远端请求失败时检查可选的 `data/github-contributions.json`。文件缺失或校验失败时，数据模块返回 `null`。页面能打开不代表图表已经取到最新的远端数据。部署后快照也缺失时，检查 `/about` 的文件追踪配置。

### 设备数据

[看板组件](../../app/dashboard/_components/dashboard.tsx) 在请求阶段检查接入条件。两种链路使用不同的服务端入口：

- 本地开发：桌面端调试进程提供 Unix 套接字，Web 服务通过 [socket.ts](../../lib/monitor/socket.ts) 读取，再由本地监控接口返回给同机浏览器。
- 私有看板：已配对桌面端主动上报，服务端在 [remote.ts](../../lib/monitor/remote.ts) 校验请求，通过 [remote-store.ts](../../lib/monitor/remote-store.ts) 访问 SQLite。浏览器登录后订阅更新。

生产部署无需也不应暴露调试套接字。设备列表为空时，先按[监控接入](monitor.md)确认运行模式，再查[接口参考](api-reference.md)。

## 部署边界

仅导出静态文件无法提供动态博客、搜索接口、设备认证或事件流。服务进程需要读取博客文件和贡献快照；启用私有看板后还需要可持续写入的存储。依赖版本以 [package.json](../../package.json) 和 [bun.lock](../../bun.lock) 为准，验证命令与配置项见[验证与部署](operations.md)。
