---
title: 项目开发、测试与发布工作流
summary: 在 Next-web 和 QT-Hook 两个仓库之间切换时，怎样检查网站内容、验证桌面应用并准备发布。
publishedAt: "2026-12-15"
category: Next.js
tags: [工作流, Leptos, 开发]
featured: true
---

两个仓库放在同一级目录，跨项目改动分别验收，避免在错误的目录运行命令。

## 1. 工作目录与状态

| 项目 | 进入方式 | 内容 |
| --- | --- | --- |
| 网站 | `cd Next-web` | Next.js 页面、博客、文档、看板服务端 |
| 桌面应用 | `cd QT-Hook` | Rust 工作空间、Leptos 界面和桌面运行时 |

开始前各自运行 `git status --short --branch`，只暂存本次相关文件；配置、密钥、构建产物和数据文件不进入提交。

## 2. 先定验收条件

明确用户能看到什么变化、哪些行为必须保持，并为每项指定检查方式。例如只改博客，就要实际打开文章、验证搜索，生产构建通过不能代替这两步。写 Next.js 代码前，按 `Next-web/AGENTS.md` 查阅 `node_modules/next/dist/docs/` 中对应版本的指南——Next.js 16 有破坏性变化。

## 3. 内容维护位置

- 博客：`Next-web/content/blog/`，按文件系统读取，新增文章无需改导航。
- 文档：`Next-web/content/docs/`，新增页面必须在 `lib/site/navigation.ts` 的 `docGroups` 登记；当前手册合并为 29 篇，分「使用手册 / 开发文档」两区。
- 仓库级开发规范在 `Next-web/docs/`，不会渲染成站内页面。
- 提交前检查标题、日期、链接、配图和渲染结果；草稿、密钥和私有图片不能放进公开目录。

## 4. 验证网站

首次安装用 `bun install --frozen-lockfile`。改代码后跑相关测试，再执行 `bun run check`（ESLint、路由类型生成、TypeScript、43 个 Bun 测试、Prettier）。

改博客、搜索或 Markdown 处理时，在 dev 服务运行期间执行：

```bash
bun run test:content http://localhost:3000
```

脚本会临时创建、修改并删除测试文章，只能指向本地服务。改路由、服务端渲染或构建配置时执行 `bun run build`，查看生产效果用 `bun run start`。

```terminal-replay site-check
```

## 5. 验证桌面应用

切到 `QT-Hook` 根目录逐条执行，失败即停：

```bash
cargo fmt --all -- --check
cargo clippy --locked -p qt-hook-ui --target wasm32-unknown-unknown -- -D warnings
trunk build --release --locked
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo test --workspace --locked
```

当前工作区共 175 个测试通过、2 个平台相关测试忽略。再运行 `cargo tauri dev` 实际操作界面；涉及托盘时检查关闭、恢复和退出，涉及深链时验证运行中和冷启动两种路径。Windows/macOS 原生行为仍需对应系统真机验证，Linux 编译通过不能替代。

## 6. 准备发布

- 推送到 `main` 只触发代码检查；试包手动运行 `Desktop packages`，从 Artifacts 下载到目标系统试装。
- 发行前核对 Tauri 配置与原生包版本一致，推送对应的 `v` 标签；6 个安装包齐全后工作流创建草稿，人工核对再公开，详见[持续交付手册](/docs/delivery/ci)。
- 网站发布走 rsync + 服务器 `deploy/deploy.sh`，成功后在阿里云 CDN 做目录刷新，具体步骤见[部署与运维](/docs/delivery/deployment)。

## 7. 提交前

查看两个仓库的 `git status --short`、`git diff --check` 和完整 diff，确认没有混入 `.env.local`、`*.sqlite`、`.next/`、`target/` 与临时文件。每次提交聚焦一个改动，提交信息写清结果；未明确要求时不推送。
