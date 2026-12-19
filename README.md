# QT-Hook 网站

这里是 QT-Hook 的网站源码。读者可以查阅桌面应用手册、浏览博客，或在仪表盘查看已接入设备的资源数据。视频解析、下载和系统采样都在桌面端执行，单独启动网站不会启动这些任务。

- **使用桌面应用**：从[功能总览](content/docs/features/overview.md)开始，或查看[下载说明](content/docs/download/bilibili.md)。
- **撰写内容**：先读[内容发布指南](docs/content-pages.md)，区分站内手册和仓库文档。
- **开发网站**：下面的命令可启动 Next.js 开发服务，无需安装桌面应用或配置 GitHub 令牌。

## 在本机运行

安装 Bun 和 Node.js，进入包含 [package.json](package.json) 的仓库根目录。版本选择见[本地环境](docs/project-standard.md#本地环境)。

```bash
bun install --frozen-lockfile
bun run dev
```

打开终端显示的地址，通常是 [localhost:3000](http://localhost:3000)。访问 [文档首页](http://localhost:3000/docs)，按 `Ctrl+K` 或 `⌘K` 搜索「网络代理」，确认能打开对应章节。

## 修改内容

| 想做什么 | 从哪里开始 | 何时生效 |
| --- | --- | --- |
| 发布文章 | 在 `content/blog/` 添加 Markdown | 本地服务下次读取时可见；部署环境也要拿到新文件 |
| 修改使用手册 | 编辑 [content/docs](content/docs/)；新增页面还需[登记导航](lib/site/navigation.ts) | 开发时刷新查看，生产站点需重新构建 |
| 修改开发说明 | 编辑 [docs](docs/) | 只在仓库展示，不生成站内页面 |
| 调整站点外观 | 阅读[主题与导航](docs/theme-and-navigation.md) | 检查明暗主题、窄屏和键盘操作 |

## 可选服务

| **功能** | **未配置时** | **如何启用** |
| --- | --- | --- |
| 关于页贡献日历 | 尝试读取本地快照，没有有效数据时显示空状态 | 按[内容发布指南](docs/content-pages.md)提供贡献快照，或在服务端配置 GitHub 令牌 |
| 本机资源联调 | 可以浏览手册，无法看到实时曲线 | 同机运行开发服务和支持 Unix 套接字的桌面调试版，开启[本机直连](content/docs/monitor/dashboard.md) |
| 跨设备监控 | 生产站点显示「资源监控未开放」 | 在服务端配置[私有看板](docs/technical/monitor.md)，登录后与桌面端配对 |

## 验证与发布

```bash
bun run check
bun run build
bun run start
```

`check` 不包含生产构建或博客冒烟测试。只改文档时检查链接和 Git 差异即可。更多说明见[验证与部署](docs/technical/operations.md)、[技术文档索引](docs/technical/README.md)和[协作规则](AGENTS.md)。
