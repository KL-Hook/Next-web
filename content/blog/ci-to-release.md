---
title: QT-Hook 如何用 GitHub Actions 打包三个平台
summary: 从 main 分支检查到跨架构发行附件，区分手动试包、标签构建和人工发布。
publishedAt: "2026-12-19"
category: 工程实践
tags: [GitHub Actions, CI, CD, GitHub Releases, Rust, Tauri]
icon: GitHub_Icon
featured: false
---

如果 Actions 已经亮起绿灯，为什么 Releases 里还没有安装包？先看这次运行的工作流名称和触发事件。QT-Hook 把代码检查、生成安装包和公开版本分开处理。

## 提交代码后，先检查两种编译目标

推送到 `main` 或向 `main` 提交拉取请求时，`Rust checks` 检查代码，不生成安装包。Leptos 界面运行在 WebView 中，编译目标是 WebAssembly；Tauri 进程调用系统库，编译目标是操作系统。只检查其中一端，不能证明另一端也能构建。

```terminal-replay rust-check
```

当 Trunk 构建失败时，先核对 `wasm32-unknown-unknown` 是否安装。若前端通过、原生检查却找不到 WebKitGTK，应该检查 Linux 开发库，而不是重装网站依赖。

## 想给测试者一个安装包

在 Actions 选择 `Desktop packages`，手动运行目标分支。构建通过后，从这次运行的 Artifacts 下载对应平台的压缩包，解压再安装。测试产物保留 14 天，手动运行不会创建发布草稿。

我会先试一次短视频下载，再退出并重新打开应用，检查队列能否恢复。只看构建日志无法确认系统托盘是否可用，也无法验证成品文件能否播放。

## 准备公开一个版本

标签构建多了一道版本核对。比如桌面配置和原生包都写着 `0.1.0`，对应的标签就是 `v0.1.0`。不能直接拿业务库的版本号生成标签。

```pipeline ci-release
```

发布工作流以 v0.1.2 的配置为例：Linux x64 生成 DEB、RPM 和 AppImage，Windows x64 生成 NSIS EXE 和 MSI，macOS ARM64 生成 DMG，一共 6 个安装包。版本核对通过后，打包与 Rust 检查并行；两者都成功，才会校验附件并创建或补齐发布草稿。

**有草稿不代表已经发布。** 草稿可以提前建好，安装包会在构建成功后上传。维护者试装并核对说明后，才手动公开。用户应从[发行列表](https://github.com/KL-Hook/QT-Hook/releases)下载已公开版本，以对应版本的实际附件为准。

具体命令、产物目录和失败排查见[持续交付手册](/docs/delivery/ci)。
