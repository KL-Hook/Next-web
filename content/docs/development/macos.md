macOS 使用系统 WebKit 展示应用；发布工作流分别为 Apple 芯片与 Intel 芯片构建 DMG。先在「关于本机」确认机型，以发行页实际附件为准。

## 准备环境

```bash
xcode-select --install
xcode-select -p
xcrun --show-sdk-path
uname -m
```

Apple 芯片原生运行应看到 `arm64`，对应 Rust 目标 `aarch64-apple-darwin`；若终端在 Rosetta 下运行，先核对工具链架构。

## 启动开发

```bash
rustup target add wasm32-unknown-unknown
cargo install trunk --version '=0.22.3' --locked
cargo install tauri-cli --version '=2.13.1' --locked
cargo tauri dev
```

Tauri 启动 Trunk 并加载 `http://localhost:1420`，无需运行网站；端口冲突时确认没有重复的开发服务。

## 构建产物

```bash
cargo tauri build --bundles dmg
```

打开生成的映像，将应用拖入「应用程序」，从访达启动并验证托盘退出。本机构建可运行不代表已完成分发签名与公证。产物在 `target/release/bundle/`。完整检查见[持续交付](/docs/delivery/ci)。
