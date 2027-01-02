# QT-Hook 网站（Next-web）

Next-web 是 [QT-Hook 桌面应用](https://github.com/KL-Hook/QT-Hook) 的网站，提供使用手册、博客和设备仪表盘。视频下载、音频提取、资源采样和应用使用统计都由桌面端在本机完成；网站只展示已接入设备的数据，不会启动或控制下载任务。

- **使用桌面应用**：[选择安装包](content/docs/features/install.md) · [阅读使用手册](content/docs/index.md) · [查看 GitHub 发行版](https://github.com/KL-Hook/QT-Hook/releases)
- **开发网站**：[技术栈与网站开发](content/docs/development/stack.md) · [项目架构与数据流](content/docs/web/architecture.md) · [技术文档索引](docs/technical/README.md)
- **连接看板**：[接入设备](content/docs/monitor/dashboard.md) · [服务端配置与排查](docs/technical/monitor.md)

## 本地启动

安装 [Node.js](https://nodejs.org/) 和 [Bun](https://bun.sh/)，进入包含 [package.json](package.json) 的仓库根目录。工具版本参考[项目开发规范](docs/project-standard.md#本地环境)。只开发页面或编写内容，不需要桌面应用、GitHub 令牌或数据库。

```bash
bun install --frozen-lockfile
bun run dev
```

打开终端显示的地址，默认是 <http://localhost:3000>。访问 `/docs` 或 `/blog`，按 `Ctrl+K`（macOS 为 `⌘K`）打开站内搜索。尚未接入设备时，仪表盘没有实时数据属于正常情况。

## 目录与内容维护

| 路径 | 内容 | 修改后如何生效 |
| --- | --- | --- |
| [app/](app/) | Next.js 页面、路由和接口 | 本地刷新验证，生产环境重新构建 |
| [content/blog/](content/blog/) | 博客 Markdown | 本地服务下次读取时可见；生产服务也需取得更新后的文件 |
| [content/docs/](content/docs/) | 网站上的使用手册和开发文档 | 编辑后刷新预览，新增页面需[登记导航](lib/site/navigation.ts)，生产环境重新构建 |
| [docs/](docs/) | 仓库内的协作规范和技术说明 | 仅在仓库展示，不生成站内页面 |

文章元数据、配图及路径约定见[内容发布指南](docs/content-pages.md)。修改界面时，按[主题与导航规范](docs/theme-and-navigation.md)检查明暗主题、窄屏和键盘操作。

## 可选功能与配置

本地通过 `.env.local` 配置，生产环境通过服务端注入。修改后重启服务；不要提交令牌、密钥或数据库，也不要使用 `NEXT_PUBLIC_` 前缀暴露这些变量。

| 功能 | 如何启用 |
| --- | --- |
| 关于页贡献日历 | 可选配 `GITHUB_TOKEN` 或 `GITHUB_TOKENS`。在线数据不可用时尝试读取本地快照，详见[内容发布指南](docs/content-pages.md)。 |
| 本地直连 | 以同一系统用户在同一台电脑上运行桌面应用和 Web 开发服务。桌面端开启资源监控和本地直连，再用本机浏览器打开 `/dashboard`。Windows 使用命名管道，Linux 和 macOS 使用 Unix 套接字。生产环境不提供此入口。 |
| 跨设备看板 | 同时配置 `QT_DASHBOARD_SECRET` 和 `QT_DASHBOARD_DB`。前者仅供服务端使用，后者必须是公开目录之外的 SQLite 文件绝对路径，其父目录须由站点进程持久写入。未配置时，远程看板不会开放。 |

跨设备使用时，通过 HTTPS 打开 `/dashboard` 生成一次性配对码，再到桌面端「设置 → 看板连接」填写站点地址和配对码。**查看看板和生成配对码不要求站点登录**；若只允许指定人员访问，请在部署层限制访问。接入细节见 [Web 仪表盘](content/docs/monitor/dashboard.md)。

## 验证与部署

```bash
bun run check
bun run build
bun run start
```

`check` 运行 ESLint、TypeScript 检查、单元测试和格式检查。`start` 使用已完成的生产构建，运行前先停止占用同一端口的开发服务。只改文档时，核对链接并运行 `git diff --check` 即可。

修改博客、搜索或 Markdown 渲染逻辑时，可在本地开发服务运行期间另开终端执行 `bun run test:content http://localhost:3000`。此命令会临时创建、修改并删除测试文章，**不要指向生产站点**。

生产部署需要服务端运行环境，不能只上传静态 HTML。启用跨设备看板时，还需持久化数据库，并确保反向代理不缓存或缓冲 SSE 事件流。详见[验证与部署](docs/technical/operations.md)和[协作规则](AGENTS.md)。
