---
title: 项目开发、测试与发布工作流
summary: 我在 Next-web 和 QT-Hook 之间切换时，怎样检查网站内容、验证桌面应用和准备发布。
publishedAt: "2026-12-15"
category: Next.js
tags: [工作流, Leptos, 开发]
featured: true
---

两个仓库放在同一级目录，按下面顺序切换，避免在错误的目录运行命令。

## 1. 工作目录

| 项目         | 进入方式      | 内容                                   |
| ------------ | ------------- | -------------------------------------- |
| Next.js 网站 | `cd Next-web` | 页面、博客和公开文档                   |
| 桌面应用     | `cd QT-Hook`  | Rust 工作空间、Leptos 界面和桌面运行时 |

开始前在各自仓库运行 `git status --short --branch`，跨项目改动分别验收。

## 2. 先定验收条件

明确用户能看到什么变化、哪些行为要保持原样，并为每项条件指定检查方式。例如只改博客，就要实际打开文章、验证搜索，生产构建通过不能代替这两步。写 Next.js 代码前，按 `Next-web/AGENTS.md` 阅读 `node_modules/next/dist/docs/` 中的相关指南。

## 3. 内容维护位置

- 博客：`Next-web/content/blog/`。
- 文档：`Next-web/content/docs/`，新增页面要在 `lib/site/navigation.ts` 登记；内部规范在 `Next-web/docs/`。
- 导航、主题和跨页面样式规则见 `docs/theme-and-navigation.md` 与 `docs/project-standard.md`。
- 提交前检查标题、日期、链接、配图和渲染结果，草稿、密钥和私有图片不能放进公开目录。

## 4. 验证网站

首次安装用 `bun install --frozen-lockfile`。改代码后跑相关测试，再执行 `bun run check`（ESLint、类型、单元测试和格式）。

改博客、搜索或 Markdown 处理时，在开发服务运行时执行 `bun run test:content http://localhost:3000`；脚本会增删临时文章，只能指向本地服务。改路由、服务端渲染或构建配置时执行 `bun run build`；查看生产效果用 `bun run start`。

```terminal-replay site-check
```

## 5. 验证桌面应用

切到 `QT-Hook` 根目录逐条执行，失败就停：

```bash
cargo fmt --all -- --check
cargo clippy --locked -p qt-hook-ui --target wasm32-unknown-unknown -- -D warnings
trunk build --release --locked
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo test --workspace --locked
git diff --check
```

再在根目录运行 `cargo tauri dev`，界面改动要实际操作；涉及托盘时检查关闭、恢复和退出。

## 6. 准备发布

推送到 `main` 只做代码检查。试包时手动运行 `Desktop packages`，从 Actions 下载产物到目标系统试装。准备发行时，核对 Tauri 配置和原生包版本，再推送对应的 `v` 标签。以 v0.1.2 为例，Rust 检查通过且三个打包目标的 6 个附件齐全后，工作流会创建或补齐草稿。核对附件和说明后再手动公开。详见[持续交付手册](/docs/delivery/ci)。

## 7. 提交前

查看两个仓库的 `git status --short`、`git diff --check` 和完整 diff；只暂存本次相关文件，排除产物、缓存、配置和密钥。每次提交聚焦一个改动，说明写清结果。
