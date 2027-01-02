在 Windows、Linux 或 macOS 开发 QT-Hook 桌面端；只想安装应用请看[安装指南](/docs/features/install)。三平台共用同一套 Trunk + Tauri CLI 工作流，系统依赖与打包产物按平台区分。

## 通用开发命令

在 QT-Hook 仓库根目录执行（工具版本与打包工作流一致）：

```bash
rustup target add wasm32-unknown-unknown
cargo install trunk --version '=0.22.3' --locked
cargo install tauri-cli --version '=2.13.1' --locked
cargo tauri dev
```

Tauri 启动 Trunk 并加载 `http://localhost:1420`，无需运行网站；直接用浏览器打开开发端口不能验证原生命令。构建产物在 `target/release/bundle/`，指定 `--target` 时三元组位于 `target/` 与 `release/` 之间。发布工作流与完整检查见[持续交付](/docs/delivery/ci)。

## Windows

在 Windows x64 原生 PowerShell 中开发；WSL 中的编译器不能代替 Windows 链接器。

1. 安装 Visual Studio Build Tools，勾选「使用 C++ 的桌面开发」、MSVC 与 Windows SDK。
2. 确认系统有 Microsoft Edge WebView2 Runtime。
3. 安装 Rust 后运行 `rustc -vV`，host 应为 `x86_64-pc-windows-msvc`；若使用 GNU 工具链，执行：

```powershell
rustup toolchain install stable-x86_64-pc-windows-msvc
rustup override set stable-x86_64-pc-windows-msvc
```

开发命令同上。打包 NSIS 与 MSI：

```powershell
cargo tauri build --bundles nsis,msi
```

报找不到 `link.exe` 时检查 MSVC 与 SDK 并重开开发者 PowerShell；窗口空白时先确认 Trunk 编译成功、再查 WebView2。

## Linux

Linux 桌面开发需要 GTK 3、WebKitGTK 4.1 与图形会话；发布工作流使用 Ubuntu 24.04 x64。WebKitGTK 4.0 不能替代 4.1。

按发行版安装系统库：

**Ubuntu / Debian**

```bash
sudo apt update
sudo apt install build-essential curl pkg-config libgtk-3-dev \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev libxdo-dev \
  libssl-dev librsvg2-dev libdbus-1-dev
```

**Fedora**

```bash
sudo dnf install gcc gcc-c++ make curl pkgconf-pkg-config gtk3-devel \
  webkit2gtk4.1-devel libappindicator-gtk3-devel libxdo-devel \
  openssl-devel librsvg2-devel
```

**Arch Linux**

```bash
sudo pacman -Syu --needed base-devel curl gtk3 webkit2gtk-4.1 \
  libappindicator-gtk3 xdotool openssl librsvg
```

用 `pkg-config --modversion gtk+-3.0 webkit2gtk-4.1 javascriptcoregtk-4.1` 检查，三项都应输出版本号；缺少 `.pc` 说明装的是运行库而非开发包。无法打开显示器时，从当前图形桌面的终端启动。

与 Ubuntu 24.04 打包任务一致时，额外准备 `libfuse2t64`、`patchelf`、`file`，并同时产出 deb、rpm、AppImage：

```bash
cargo tauri build --bundles deb,rpm,appimage
```

## macOS

macOS 使用系统 WebKit 展示应用；发布工作流分别为 Apple 芯片与 Intel 芯片构建 DMG。先在「关于本机」确认机型，以发行页实际附件为准。

```bash
xcode-select --install
xcode-select -p
xcrun --show-sdk-path
uname -m
```

Apple 芯片原生运行应看到 `arm64`，对应 Rust 目标 `aarch64-apple-darwin`；若终端在 Rosetta 下运行，先核对工具链架构。

```bash
cargo tauri build --bundles dmg
```

打开生成的映像，将应用拖入「应用程序」，从访达启动并验证托盘退出。本机构建可运行不代表已完成分发签名与公证；端口冲突时确认没有重复的开发服务。
