Linux 桌面开发需要 GTK 3、WebKitGTK 4.1 与图形会话；发布工作流使用 Ubuntu 24.04 x64。WebKitGTK 4.0 不能替代 4.1。

## 安装系统库

按发行版选择一组命令：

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

用 `pkg-config --modversion gtk+-3.0 webkit2gtk-4.1 javascriptcoregtk-4.1` 检查，三项都应输出版本号；缺少 `.pc` 说明装的是运行库而非开发包。

## 启动开发

```bash
rustup target add wasm32-unknown-unknown
cargo install trunk --version '=0.22.3' --locked
cargo install tauri-cli --version '=2.13.1' --locked
cargo tauri dev
```

Trunk 加载 `http://localhost:1420`；若提示无法打开显示器，从当前图形桌面的终端启动。

## 构建产物

```bash
cargo tauri build --bundles deb
```

与 Ubuntu 24.04 打包任务一致时额外准备 `libfuse2t64`、`patchelf`、`file`，并将参数换为 `--bundles deb,rpm,appimage`。产物在 `target/release/bundle/`。完整检查见[持续交付](/docs/delivery/ci)。
