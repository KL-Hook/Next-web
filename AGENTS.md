<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## QT-Hook 项目协作指南

这是一个使用 Next.js App Router、React、TypeScript 和 Tailwind CSS 的个人站点。**全站名称为 `QT-Hook`，GitHub 用户名为 `KL-Hook`**。两者用途不同，修改时不要全局替换。默认用中文沟通。

### 开始前

1. 查看 `git status --short` 和目标文件的差异，保留已有修改及未跟踪的文章。未经要求，不提交、推送或回退用户改动。
2. 先按上方规则查阅当前安装版本的 Next.js 文档，再阅读目标模块及其调用方。不要修改自动维护的规则区块。
3. 使用 Bun。首次安装执行 `bun install --frozen-lockfile`。依赖和命令以 [package.json](package.json) 为准；详细约定见[项目开发规范](docs/project-standard.md)。

### 按任务定位

| 任务 | 优先阅读 |
| --- | --- |
| 站名、导航、文档入口 | [站点配置](lib/site/navigation.ts)、[页头](components/layout/site-header.tsx)、[根布局](app/layout.tsx) |
| 首页与图片轮播 | [首页](app/page.tsx)、[轮播数据](app/_components/home-carousel-items.ts)、[轮播组件](components/react-bits/prism-carousel.tsx) |
| 关于页与贡献图 | [关于页](app/about/page.tsx)、[GitHub 数据获取](lib/github/contributions.ts) |
| 博客列表、详情与索引 | [文章目录](content/blog/)、[文章读取](lib/blog/posts.ts)、[博客路由](app/blog/) |
| Markdown 解析与高亮 | [源码解析](lib/markdown/source.ts)、[渲染](lib/markdown/render.tsx)、[代码高亮](lib/markdown/highlighter.tsx) |
| 站内搜索与移动导航 | [搜索弹窗](components/layout/site-dialogs.tsx)、[博客搜索接口](app/api/blog-search/route.ts) |
| 站内文档与章节高亮 | [站内文档](content/docs/)、[阅读器](app/docs/_components/reader.tsx)。仓库的 `docs/` 存放开发规范，不是网站正文。 |
| 仪表盘与监控联调 | [仪表盘](app/dashboard/page.tsx)、[监控组件](app/dashboard/_components/monitor.tsx)、[套接字读取](lib/monitor/socket.ts)。本机套接字仅用于本地开发；私有看板经独立的[认证接口](app/api/dashboard/)接入，默认关闭。 |
| 主题与全局样式 | [样式入口](app/globals.css)、[分模块样式](app/styles/)、[主题与导航规范](docs/theme-and-navigation.md) |

### 修改时保留的行为

- **内容更新**：本地博客新增、编辑和删除应无需重启或重新构建。不要只用修改时间判断内容是否变化。搜索弹窗有独立的短期缓存，排查旧结果时先区分接口响应和客户端缓存。
- **Markdown**：不要直接修改共享语法树。文章标题处理、资源路径和代码高亮不能污染其他文章；缓存应有容量限制，失败后允许重试。
- **贡献图**：保留独立的 Suspense 加载边界和数据降级。`GITHUB_TOKEN` 仅供服务端从本地环境或部署配置读取，不输出密钥、不提交 `.env.local`，不通过客户端属性传递令牌。
- **交互**：保留轮播按需加载、静态降级和减少动画偏好。改搜索时检查 `Ctrl/⌘ + K`、方向键、回车、Esc 和移动端入口。
- **组件**：页面默认使用服务端组件，只在交互边界添加 `"use client"`。路由私有组件放在附近的 `_components/`，跨页面复用后再提取。跨目录导入使用 `@/`。
- **样式**：优先复用现有 UI 组件和语义颜色。按职责修改对应样式文件，保持全局导入顺序。遵循 [.prettierrc](.prettierrc)，避免顺带格式化无关文件。

### 按改动选择验证

- **仅文档**：检查相对链接及 `git diff --check`，无需构建网站。
- **业务代码**：先运行相关测试，再执行 `bun run check`（ESLint、类型检查、[单元测试](tests/)、格式检查）。该命令不含生产构建和内容冒烟测试。
- **博客、搜索接口或 Markdown**：在本地启动 `bun run dev`，另开终端执行 `bun run test:content`。非默认端口可传入 `http://localhost:端口`。该[脚本](scripts/check-content.sh)会创建、修改并删除临时文章，只能针对本地测试服务运行。
- **路由、服务端渲染或构建配置**：执行 `bun run build`；需要验证生产行为时再执行 `bun run start`。
- **界面改动**：检查明暗主题、键盘焦点及窄屏布局，建议覆盖 320、390、430 像素。区分浏览器模拟和真机结果。

交付时简述修改内容、实际执行的检查及未验证事项。没有运行的检查不要标为通过。
