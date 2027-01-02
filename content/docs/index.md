QT-Hook 是本地优先的视频下载与系统监控工具：桌面端（Rust + Tauri 2 + Leptos）在本机完成下载、资源采样与应用时长统计；本站提供手册、博客，以及可公开查看的监控看板。数据默认只存本机，主动配对后才上报。

## 第一次使用

1. [安装桌面应用](/docs/features/install)，首次启动后在「依赖」确认 yt-dlp 与 FFmpeg 显示「使用中」。
2. 在「下载」粘贴视频链接，选择格式与画质后加入队列，点「开始下载」；具体站点见 [Bilibili](/docs/download/bilibili)、[YouTube](/docs/download/youtube)、[X](/docs/download/x)。
3. 只想看电脑负载，直接在「资源」启用监控；应用时长统计需在「应用」页单独开启。

需要在浏览器查看设备时：同一台电脑开发调试可用[本地直连](/docs/monitor/dashboard)；跨设备先在页头登录账号，再于「设置 → 看板连接」生成一次性配对码，桌面端填入站点根地址完成配对，也可点「在 QT-Hook 中打开并配对」走深链。看板数据公开只读，只有生成配对码绑定设备需要登录；下载队列始终由桌面端管理，网页不能控制。

## 我该怎么开始

| 我想…… | 从这里开始 |
| --- | --- |
| 安装并打开桌面应用 | [安装桌面应用](/docs/features/install) → [功能总览](/docs/features/overview) |
| 下载视频或提取音频 | [下载队列](/docs/download/queue) → [Bilibili](/docs/download/bilibili)、[YouTube](/docs/download/youtube)、[X](/docs/download/x)、[音频提取](/docs/download/audio) |
| 下载其他网站的链接 | [支持的网站](/docs/download/sites) |
| 安装或切换 yt-dlp、FFmpeg | [yt-dlp 与 FFmpeg](/docs/dependencies/tools) |
| 查看电脑负载与应用时长 | [桌面端监控](/docs/monitor/desktop) → [Web 仪表盘](/docs/monitor/dashboard) |
| 离线查看电脑数据或了解隐私 | [更新与数据隐私](/docs/settings/data) |
| 参与开发或部署网站 | [技术栈与网站开发](/docs/development/stack) → [桌面端构建](/docs/development/desktop) |
| 遇到问题先自查 | [常见问题排查](/docs/web/troubleshooting) |

## 使用手册

- **开始使用**：[功能总览](/docs/features/overview)、[安装桌面应用](/docs/features/install)
- **下载**：[下载队列](/docs/download/queue)、[Bilibili 下载](/docs/download/bilibili)、[YouTube 下载](/docs/download/youtube)、[X 下载](/docs/download/x)、[音频提取](/docs/download/audio)、[支持的网站](/docs/download/sites)、[Cookie](/docs/download/cookie)
- **资源与设备**：[桌面端监控](/docs/monitor/desktop)、[Web 仪表盘](/docs/monitor/dashboard)
- **设置**：[语言、启动与托盘](/docs/settings/language)、[网络代理](/docs/settings/proxy)、[更新与数据隐私](/docs/settings/data)
- **依赖工具**：[yt-dlp 与 FFmpeg](/docs/dependencies/tools)

## 开发文档

- **开发环境**：[技术栈与网站开发](/docs/development/stack)、[桌面端构建](/docs/development/desktop)
- **子系统机制**：[桌面端架构](/docs/internals/desktop-architecture)、[Tauri 命令契约](/docs/internals/desktop-commands)、[本地数据模型](/docs/internals/data-model)、[Cookie 认证机制](/docs/internals/download-auth)、[B 站接口与解析](/docs/internals/bilibili-api)
- **持续交付**：[CI](/docs/delivery/ci)、[部署与运维](/docs/delivery/deployment)
- **站点与接口**：[站点与工作台](/docs/web/site)、[项目架构与数据流](/docs/web/architecture)、[API 接口参考](/docs/web/api)、[常见问题排查](/docs/web/troubleshooting)

## 阅读方式

左侧目录把使用手册和开发文档分开，点击分组可展开页面。正文左上角的按钮用于收放目录；窄屏下目录以抽屉打开。阅读时可以点击「专注」弱化其他章节。

按 `Ctrl+K`（macOS 为 `⌘K`）打开站内搜索。搜索现在支持**文档与博客的标题、章节和正文全文**，结果会定位到命中的小节并显示摘要；命中标题的条目会排在仅命中正文的条目前面。可通过 Tab 或范围按钮筛选「全部」「博客」「文档」「页面」。快捷键与交互细节见[站点与工作台](/docs/web/site#section-导航与搜索)。

页面底部提供上一篇与下一篇导航，侧栏顶部显示当前所在分组。

## 本地启动网站

只想下载视频或查看电脑资源？直接打开桌面应用即可，不需要启动网站。以下命令用于在本地开发或预览网站，需要先安装 Node.js 与 Bun，然后从 `Next-web` 仓库根目录执行：

```bash
bun install --frozen-lockfile
bun run dev
```

打开终端显示的地址（通常是 `http://localhost:3000`），即可访问文档、博客、关于页和本机仪表盘。

## 项目栏目

- [博客](/blog)：技术笔记与项目记录。
- [关于](/about)：个人主页、GitHub 贡献和技术栈。
- [仪表盘](/dashboard)：查看本机直连或远程共享的设备监控数据。
