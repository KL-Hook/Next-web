macOS 使用系统 WebKit 展示应用。发布工作流分别为 Apple 芯片和 Intel 芯片构建 DMG，在「关于本机」确认机型，并以发行页实际附件为准。

## 准备开发环境

在终端执行 `xcode-select --install` 安装命令行工具。已经安装时，用以下命令确认开发目录、SDK 和当前进程架构：

```bash
xcode-select -p
xcrun --show-sdk-path
uname -m
```

在 Apple 芯片上原生运行时应看到 `arm64`，对应 Rust 目标 `aarch64-apple-darwin`。如果终端在 Rosetta 下运行，请先核对工具链架构。

## 启动桌面应用

按 [Rust 安装指南](https://rustup.rs/) 准备稳定版 Rust，获取 [QT-Hook 源码](https://github.com/KL-Hook/QT-Hook)，在仓库根目录执行。工具版本与打包工作流一致。

```bash
rustup target add wasm32-unknown-unknown
cargo install trunk --version '=0.22.3' --locked
cargo install tauri-cli --version '=2.13.1' --locked
cargo tauri dev
```

Tauri 会启动 Trunk 并加载 `http://localhost:1420`，无需运行网站。若端口冲突，请先确认没有重复启动开发服务。切换到「依赖」检查工具状态，再打开「资源」启用监控，确认采样时间变化。直接用浏览器访问开发端口无法验证原生命令。

## 构建与验收

```bash
cargo tauri build --bundles dmg
```

打开生成的磁盘映像，将应用拖入「应用程序」，从访达启动并验证托盘退出。应用能在本机运行不代表已完成分发签名与公证。

默认在 `target/release/bundle/` 下按格式查看产物。指定 `--target` 时，目标三元组位于 `target/` 与 `release/` 之间。完整检查见[持续交付](/docs/delivery/ci)。
