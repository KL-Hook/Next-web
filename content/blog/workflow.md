---
title: 项目开发、测试与发布工作流
summary: 我在 Next-web 和 QT-Hook 之间切换时，怎样检查网站内容、验证桌面应用和准备发布。
publishedAt: '2026-12-15'
category: Next.js
tags: [工作流, Dioxus, 开发]
featured: true
---

我平时把两个仓库放在同一级目录。改完桌面端，再回来补网站文档，最容易弄错的是命令该在哪儿跑。这篇就按我实际切换目录的顺序记。

## 1. 工作目录

| 项目 | 从共同的上级目录进入 | 主要内容 |
| --- | --- | --- |
| Next.js 网站 | `cd Next-web` | 页面、博客和公开文档 |
| 桌面应用 | `cd QT-Hook` | Rust 工作空间、Dioxus 界面和桌面运行时 |

开始前分别运行 `git status --short --branch`，确认当前分支和未提交文件。涉及跨项目功能时，我会分开记录两个仓库的改动与验收结果。

## 2. 明确本次改动和验收条件

1. 先想清楚用户能看到什么变化，哪些行为要保持原样。
2. 查找现有实现、测试和项目约定。写 Next.js 代码前，按 `Next-web/AGENTS.md` 阅读当前安装的 `node_modules/next/dist/docs/` 中相关指南。
3. 为每项验收条件指定可运行的检查或可观察的用户行为。比如只改博客，要看文章能不能打开、搜索结果对不对，生产构建通过并不能回答这两个问题。

## 3. 编写网站内容

- 博客正文维护在 `Next-web/content/blog/`，图片和地址的写法见[用 Markdown 发布站点内容](/blog/content-workflow)。
- 公开文档正文维护在 `Next-web/content/docs/`，新增页面还要在 `lib/site/navigation.ts` 登记。内部开发规范放在 `Next-web/docs/`，不要混放。
- 修改导航、主题或跨页面视觉规则时，先查阅 `docs/theme-and-navigation.md`。页面实现约定见 `docs/project-standard.md`。
- 发布内容前检查标题、日期、链接、图片引用和本地渲染。不要将草稿、秘密、私有图片或令牌放入公开目录。

## 4. 验证网站

在 `Next-web` 根目录，首次安装用 `bun install --frozen-lockfile`。修改业务代码后先跑相关测试，再执行 `bun run check`。它依次检查 ESLint、类型、单元测试和格式，不含生产构建。

改博客、搜索接口或 Markdown 处理时，我在一个终端运行 `bun run dev`，另一个终端从同一目录运行 `bun run test:content http://localhost:3000`。端口以开发服务输出为准，脚本会增删临时文章，只能指向本地测试服务。

路由、服务端渲染或构建配置有变化，再跑 `bun run build`。需要看生产效果时，停掉占用同一端口的开发服务，运行 `bun run start`。这一步只是本地验证，不会把网站部署出去。

## 5. 验证桌面应用

切到 `QT-Hook` 根目录，逐条执行，失败就先停下来：

```bash
cargo fmt --all -- --check
cargo check --workspace --locked
cargo test --workspace --locked
cargo clippy --workspace --locked --all-targets -- -D warnings
git diff --check
```

然后进入 `packages/desktop`，运行 `dx serve --platform desktop`。界面改动要走一遍对应的操作；涉及托盘时，别忘了试关闭窗口、恢复和彻底退出。

## 6. 准备发布

两个仓库目前都没有提交 GitHub Actions 工作流。我不会再把推送标签当成打包步骤。桌面端要在目标系统上检查安装和启动，再核对实际产物与版本号，手动准备 GitHub Release。

桌面端检查更新认的是 `dioxus-v` 加稳定版号的正式 Release，单推标签不够。Debian 打包命令和版本筛选的例子放在[旧版 Actions 与现在的发布方式](/blog/tauri-hook-github-actions)里，也可以直接看[本地检查与打包文档](/docs/delivery/ci)。

## 7. 提交前检查

- 分别在对应仓库查看 `git status --short`、`git diff --check` 和完整 diff。
- 仅暂存本次相关文件；排除构建产物、下载缓存、本机配置、密钥和其他仓库内容。
- 每次提交聚焦一个可描述的改动，提交说明明确写出结果。提交后检查提交内容与分支，再按目标仓库策略推送。
