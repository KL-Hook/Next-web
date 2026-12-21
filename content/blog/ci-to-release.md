---
title: 提交 GitHub Actions 工作
summary: 从提交 rust.yml 到推送 dioxus-v 标签，理清 QT-Hook 的检查、四组原生打包、草稿发布和客户端更新识别。
publishedAt: "2026-12-19"
category: 工程实践
tags: [GitHub Actions, CI, CD, GitHub Releases, Rust, Dioxus]
icon: GitHub_Icon
featured: false
---

QT-Hook 的 GitHub Actions 由两条工作流组成：`rust.yml` 负责检查，`release.yml` 负责打包和生成发布草稿。判断一次运行到底做了什么，**看它执行的命令和留下的文件**——绿色对勾不等于已经生成安装包。

## 一、两条工作流的分工

| 工作流                 | 触发方式                                       | 留下的文件                                 |
| ---------------------- | ---------------------------------------------- | ------------------------------------------ |
| `rust.yml`             | 面向 `main` 的 PR、手动运行、被 `release.yml` 调用 | 只有检查日志                               |
| `release.yml`          | 手动运行或推送 `dioxus-v*` 标签                | Actions 测试包；标签运行额外生成 Release 草稿 |

Code 页看源码和配置，Actions 页看运行日志与临时产物，Releases 页才是普通用户下载安装包的位置。Actions 的 Artifact 有保留期限，适合内部试装；正式附件需要上传到 Release。

两条工作流都放在 `.github/workflows/`。`rust.yml` 声明 `workflow_call` 后，`release.yml` 的 `checks` 任务可以直接复用它，不必复制检查步骤。

## 二、`rust.yml`：先让检查在本地通过

`rust.yml` 的关键配置：

```yaml
name: Rust checks

on:
  workflow_dispatch:
  workflow_call:
  pull_request:
    branches: [main]

jobs:
  check:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
```

直接推送到 `main` 不会触发检查；向 `main` 发起或更新 PR 时自动运行，也可以在 **Actions → Rust checks → Run workflow** 手动触发。任务在 Ubuntu 24.04 运行器上执行：

1. 检出代码（`fetch-depth: 2`，用于比较当前提交与第一父提交）、读取 `rust-toolchain.toml` 指定的工具链。
2. 安装 Linux 下的 GTK、WebKitGTK 和托盘相关依赖。
3. 按 `rust-toolchain.toml` 与 `Cargo.lock` 缓存 Cargo 依赖。
4. 依次执行格式检查、编译检查、测试、Clippy 和空白错误检查。

在 `QT-Hook` 根目录可以按同样顺序运行：

```terminal-replay rust-check
```

本地再补一条 `git diff --check`，CI 中对应的是 `git diff --check HEAD^ HEAD`。`--locked` 要求沿用仓库的 `Cargo.lock`，`--all-targets` 指当前平台的库、程序、测试等目标，都不是跨系统验证。

失败时打开该次运行，核对提交编号，展开第一个失败步骤；日志末尾只有 `exit code 101` 时，往上找第一条具体的 `error:`。

## 三、`release.yml`：四组原生构建

`release.yml` 由手动触发或标签触发：

```yaml
on:
  workflow_dispatch:
  push:
    tags: ["dioxus-v*"]
```

它先完成两个准备任务：

- `checks` 调用 `rust.yml`，检查不通过就不进入打包。
- `version` 从根 `Cargo.toml` 读取 `[workspace.package].version`。只有推送标签时才要求标签严格等于 `dioxus-v` 加工作空间版本，例如 `0.1.0` 对应 `dioxus-v0.1.0`；手动运行只读取版本号。

随后 `bundle` 用四组原生运行器并行打包，`fail-fast: false`，单个平台失败不会立即取消其他平台，每个任务限时 90 分钟：

| 运行器          | 平台标识       | 生成格式                  | 统一后的文件后缀                                                   |
| --------------- | -------------- | ------------------------- | ------------------------------------------------------------------ |
| `windows-2022`  | `windows_x64`  | NSIS、MSI、便携主程序     | `windows_x64_setup.exe`、`windows_x64.msi`、`windows_x64_portable.exe` |
| `ubuntu-24.04`  | `linux_x86_64` | deb、rpm、AppImage        | `linux_amd64.deb`、`linux_x86_64.rpm`、`linux_x86_64.AppImage`         |
| `macos-15-intel` | `macos_x64`   | DMG                       | `macos_x64.dmg`                                                     |
| `macos-15`      | `macos_arm64`  | DMG                       | `macos_arm64.dmg`                                                   |

所有文件名都加上 `QT-Hook_<版本>_` 前缀，三加三加一加一正好八个。产物先核对运行器架构和目标文件非空，再上传为 `packages-<平台>` 的 Artifact，保留 14 天。

## 四、打包与发布到哪一步

不同操作的结果：

| 操作                       | 检查 | 构建 | Release                             |
| -------------------------- | ---- | ---- | ----------------------------------- |
| 直接推送到 `main`          | 不跑 | 否   | 否                                  |
| 向 `main` 发起或更新 PR    | 跑   | 否   | 否                                  |
| 手动运行 `rust.yml`        | 跑   | 否   | 否                                  |
| 手动运行 `release.yml`     | 跑   | 是   | 只上传 Actions Artifact，不建草稿   |
| 推送 `dioxus-v*` 标签      | 跑   | 是   | 成功后创建未公开草稿                |
| 在 Releases 页面公开草稿   | 不重跑 | 不重跑 | 公开已有附件                        |

```pipeline ci-release
```

只有标签触发时才会执行 `draft` 任务，它是唯一拥有 `contents: write` 权限的任务：下载全部 Artifact，要求恰好存在八个安装包，生成 `SHA256SUMS`，再用 `gh release create --verify-tag --draft --generate-notes` 创建草稿。

Releases 页面只看到 `Source code (zip/tar.gz)` 时，那是 GitHub 自动生成的源码归档，安装包还没有上传。`SHA256SUMS` 用来发现文件损坏，不能证明发布者身份，也不能代替 Windows 代码签名或 macOS 公证；`.sig` 和 `latest.json` 属于后续工作。

## 五、先在本机打一个 Debian 包

在 `packages/desktop` 目录先确认应用能正常启动：

```bash
dx serve --platform desktop
```

退出并停止服务后打包：

```bash
dx bundle --platform desktop --release --package-types deb
```

`--release` 使用发布构建，`--package-types deb` 指定 Debian 包，**这条命令不会在 GitHub 上发布任何东西**。找到生成的 `.deb` 后先用 `dpkg-deb --info` 看版本和依赖、`dpkg-deb --contents` 看安装位置，再找一台干净机器试装。开发机上早已装好的库，可能掩盖安装包漏写的依赖。

## 六、推送标签到公开版本

正式发版按这个顺序进行：

1. 更新 Cargo 工作空间版本，本机跑完检查并提交，再推送 `main`。
2. 手动运行一次 `Release`，下载 Artifact 在目标系统试装。
3. 推送与版本一致的标签，例如 `dioxus-v0.1.0`，等待四组构建完成、草稿生成。
4. 核对草稿中有八个安装包和 `SHA256SUMS`，试装确认后手动公开 Release。

版本从 `0.1.0` 开始，修复发 `0.1.1`，功能迭代发 `0.2.0`；邀请测试时发 `0.2.0-beta.1` 并勾选预发布。`dioxus-v` 只是 Git 标签前缀，不写进 Cargo 的版本号。

## 七、发布成功，为什么客户端没提示更新？

`packages/core/src/updates.rs` 读取 GitHub Releases，先排除草稿和预发布，再筛选 `dioxus-v` 前缀的标签并按语义版本比较。以 `0.1.0` 为例：

| GitHub 上的记录                     | 稳定版客户端            |
| ----------------------------------- | ----------------------- |
| 只有 `dioxus-v0.1.0` 标签，无 Release | 没有发布记录可读        |
| `v0.1.0` 正式发布                   | 前缀不匹配，跳过        |
| `dioxus-v0.1.0-beta.1` 标记预发布   | 跳过预发布              |
| `dioxus-v0.1.0` 仍是草稿            | 跳过草稿                |
| `dioxus-v0.1.0` 公开稳定版          | 与本机版本比较，更新时提示 |

桌面端只会[检查更新并打开发布页](/docs/settings/update)，不会自动安装。

## 八、提交前检查清单

- [ ] 本机通过 `cargo fmt --all -- --check`、`cargo check --workspace --locked`、`cargo test --workspace --locked`、`cargo clippy --workspace --locked --all-targets -- -D warnings` 和 `git diff --check`。
- [ ] 手动运行 `release.yml` 成功，Artifact 中的安装包已在目标系统试装。
- [ ] 推送的标签与工作空间版本一致，`draft` 任务生成了八个安装包和 `SHA256SUMS`。
- [ ] 草稿试装确认后公开，客户端能识别到高于当前版本的正式 Release。

延伸阅读：[持续交付手册](/docs/delivery/ci) · [GitHub Actions 工作流语法](https://docs.github.com/zh/actions/reference/workflows-and-actions/workflow-syntax)。
