---
title: QT-Hook 的 GitHub Actions：旧流程和现在的发布方式
summary: 旧版的标签发布流程不再适用。现在我怎样检查 Rust 工作空间、打 Debian 包，以及桌面端怎样识别正式版。
publishedAt: '2026-12-15'
category: 工程实践
tags: [Dioxus, GitHub Actions, CI, 发布]
icon: GitHub_Icon
featured: false
---

以前我在这篇文章里写过，推一个 `v*` 标签就能等到 Release 草稿。现在照着做，等多久也不会有结果。`QT-Hook` 已经换成 Rust 和 Dioxus，当前仓库没有提交 `.github/workflows/ci.yml`，也没有别的 Actions 工作流接手这件事。

## 哪些步骤不能再照搬

| 旧版的做法 | 现在怎么做 |
| --- | --- |
| 在 Actions 里点 Run workflow，填写 `release_tag` | 本地检查工作空间，在目标系统上试运行 |
| 等四组构建任务上传安装包 | 按目标平台打包，下面只写 Debian 包的做法 |
| 推标签，等签名、`latest.json` 和草稿 | 自己核对产物、准备 Release；标签只是更新检查识别版本的依据 |

## 先在本机检查

准备好 [Linux 开发环境](/docs/development/linux) 或 [Windows 开发环境](/docs/development/windows) 后，在 `QT-Hook` 根目录逐条执行，哪一步失败就先停下来：

```bash
cargo fmt --all -- --check
cargo check --workspace --locked
cargo test --workspace --locked
cargo clippy --workspace --locked --all-targets -- -D warnings
git diff --check
```

`--locked` 要求沿用现有的 `Cargo.lock`。容易误读的是 `--all-targets`：它检查的是当前平台上的各类 Cargo 目标，不是把 Windows、Linux 和 macOS 都跑了一遍。

## 打包之前，先把窗口打开看看

```bash
cd packages/desktop
dx serve --platform desktop
```

我会先切换下载页和设置页，再按当前托盘设置试一下关闭、恢复和退出。确认应用退出后停掉开发服务。在 Debian 或 Ubuntu 上，留在这个目录执行：

```bash
dx bundle --platform desktop --release --package-types deb
```

应用标识、图标和 Debian 运行依赖在同目录的 `Dioxus.toml` 里。按终端输出找到 `.deb`，拿到目标系统上安装、启动。开发窗口能打开，不代表安装后的程序也能打开。

## 推了标签，为什么检查不到更新？

打包和检查更新是两件事。`packages/core/src/updates.rs` 读取 `KL-Hook/QT-Hook` 的 GitHub Releases，先排除草稿和预发布，再从 `dioxus-v` 开头的标签里挑出稳定版，按语义版本比较。例如 `dioxus-v0.10.0` 比 `dioxus-v0.9.0` 新，旧格式 `v0.10.0` 则不参与比较。

所以我会核对安装包和版本号，再把对应的 Release 公开。只有 Git 标签、或者 Release 还停在草稿，都不够。桌面端可以[检查更新并打开发布页](/docs/settings/update)，不会替我安装新版本。
