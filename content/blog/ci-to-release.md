---
title: QT-Hook 如何用 GitHub Actions 打包三个平台
summary: 从 main 分支检查到跨架构发行附件，区分代码检查、手动试包、标签构建和人工发布。
publishedAt: "2026-12-19"
category: 工程实践
tags: [GitHub Actions, CI, CD, GitHub Releases, Rust, Tauri]
icon: GitHub_Icon
featured: false
---

Actions 亮绿灯，不代表 Releases 里就有安装包。QT-Hook 把**代码检查、生成安装包、公开版本**拆成两条工作流，触发方式不同，产物也不同。

## 两条工作流的分工

| 工作流 | 触发 | 结果 |
| --- | --- | --- |
| `Rust checks`（`rust.yml`） | 推送 `main`、PR 到 `main`、手动运行、被发布工作流复用 | 格式、前端构建、Clippy、测试 |
| `Desktop packages`（`release.yml`） | 手动运行；推送 `v*` 标签 | 三平台安装包（Artifact 保留 14 天）；标签触发时额外创建 Release 草稿 |

两条工作流的第三方 Action 都固定到完整提交 SHA，`checkout` 关闭凭据持久化，权限保持最小的 `contents: read`，只有创建草稿的作业临时申请写权限。

## 提交后先检查两种编译目标

Leptos 界面在 WebView 里运行，编译目标是 WebAssembly；Tauri 进程调用系统库，编译目标是原生操作系统。只检查一端不能证明另一端能构建。

`rust.yml` 在 Ubuntu 24.04 上按顺序执行：

```terminal-replay rust-check
```

1. 安装 GTK 3、WebKitGTK 4.1 等 Linux 桌面依赖；
2. 安装 Rust 稳定版、`rustfmt`、`clippy` 和 `wasm32-unknown-unknown` 目标；
3. `cargo fmt --all -- --check`；
4. `cargo clippy --locked -p qt-hook-ui --target wasm32-unknown-unknown -- -D warnings`；
5. 下载官方预编译 Trunk 0.22.3，`trunk build --release --locked` 生成前端资源；
6. 再对整个工作空间跑一次 Clippy 和 `cargo test --workspace --locked`。

Trunk 构建失败先核对 `wasm32-unknown-unknown` 是否安装；前端通过但原生检查找不到 WebKitGTK 时，缺的是 Linux 开发库，不是网站依赖。

## 想给测试者一个安装包

在 Actions 页面手动运行 `Desktop packages`。打包作业只依赖版本核对，与 Rust 检查**并行**进行；构建成功后从这次运行的 Artifacts 下载对应平台压缩包，解压试装。手动运行不会创建 Release 草稿，测试产物保留 14 天。

我会在试包时先下载一段短视频、再退出重开应用确认队列恢复——构建日志证明不了系统托盘行为，也证明不了成品能正常播放。

## 准备公开一个版本

标签构建多一道版本核对。`version` 作业用 Python 同时读取 `src-tauri/tauri.conf.json` 和 `src-tauri/Cargo.toml`：两者版本必须一致；标签推送时还要求标签严格等于 `v<version>`。当前版本以 `tauri.conf.json` 为准（工作区快照为 `0.1.6`），业务库版本号不能作为发版依据。

```pipeline ci-release
```

打包前，CI 下载与运行器架构相符的预编译 Trunk 0.22.3 和 Tauri CLI 2.13.1，并按操作系统核对内置的 SHA-256；升级工具版本时必须同步更新哈希。实际构建命令带 `--ci --no-sign --locked`，`--no-sign` 表示不做代码签名和公证。

| 运行器 | 产物 | 安装包 |
| --- | --- | --- |
| Ubuntu 24.04 | `packages-linux-x64` | DEB、RPM、AppImage |
| Windows 2022 | `packages-windows-x64` | NSIS EXE、MSI |
| macOS 15 | `packages-macos-arm64` | DMG |

三个平台共 6 个安装包。检查和打包全部成功后，`draft` 作业下载产物并校验每种附件**恰好一个**（GitHub 自动生成的源码压缩包不计入）：已有同标签草稿就上传，否则新建草稿。

**有草稿不代表已发布。** 维护者在目标系统试装、核对附件与说明后手动公开，用户应从[发行列表](https://github.com/KL-Hook/QT-Hook/releases)下载正式版。

具体命令、产物目录和失败排查见[持续交付手册](/docs/delivery/ci)。Next-web 没有 GitHub Actions，网站检查在本地执行 `bun run check` 与 `bun run build`。
