Linux 桌面开发需要 GTK 3、WebKitGTK 4.1 和图形会话。发布工作流使用 Ubuntu 24.04 x64。

## 准备系统库

只执行对应发行版的一组命令。下面列出编译器、WebView、托盘和常用构建工具；包名取决于发行版版本和已启用的软件源。

### Ubuntu / Debian

```bash
sudo apt update
sudo apt install build-essential curl pkg-config libgtk-3-dev \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev libxdo-dev \
  libssl-dev librsvg2-dev libdbus-1-dev
```

### Fedora

```bash
sudo dnf install gcc gcc-c++ make curl pkgconf-pkg-config gtk3-devel \
  webkit2gtk4.1-devel libappindicator-gtk3-devel libxdo-devel \
  openssl-devel librsvg2-devel
```

### Arch Linux

```bash
sudo pacman -Syu --needed base-devel curl gtk3 webkit2gtk-4.1 \
  libappindicator-gtk3 xdotool openssl librsvg
```

用 `pkg-config` 检查编译器能否找到开发库：

```bash
pkg-config --modversion gtk+-3.0 webkit2gtk-4.1 javascriptcoregtk-4.1
```

三项都应输出版本号。若缺少 `.pc` 文件，确认已安装开发包，而非只有运行库。WebKitGTK 4.0 不能替代这里的 4.1。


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
cargo tauri build --bundles deb
```

只构建 Debian 包时使用上面的命令。要与 Ubuntu 24.04 打包任务一致，额外准备 `libfuse2t64`、`patchelf`、`file`，将参数换成 `--bundles deb,rpm,appimage`。若报无法打开显示器，请从当前图形桌面的终端启动。

默认在 `target/release/bundle/` 下按格式查看产物。指定 `--target` 时，目标三元组位于 `target/` 与 `release/` 之间。完整检查见[持续交付](/docs/delivery/ci)。
