本页从已有的 `QT-Hook` 源码启动 Linux 桌面端。应用使用 Rust 和 Dioxus Desktop，窗口由 GTK 3 和 WebKitGTK 4.1 提供。运行桌面端不需要先启动 `Next-web`，也不需要安装 Bun。

当前工作空间版本为 `0.1.0`，使用 Rust 2024 edition，`Cargo.lock` 锁定 Dioxus Desktop `0.7.10`。发布工作流使用 Ubuntu 24.04 x86_64；其他发行版的命令供本地搭建参考。

## 准备系统库

只执行对应发行版的一组命令。下面列出编译器、WebView、托盘和常用构建工具；包名取决于发行版版本和已启用的软件源。

### Ubuntu / Debian

```bash
sudo apt update
sudo apt install build-essential curl pkg-config libgtk-3-dev \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev libxdo-dev \
  libssl-dev librsvg2-dev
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

## 安装项目工具链

已有 `rustup` 可跳过安装。否则以普通用户按 [Rust 安装指南](https://rustup.rs/) 操作：

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
. "$HOME/.cargo/env"
```

在 `QT-Hook` 仓库根目录执行下面的命令。`rust-toolchain.toml` 指定 Rust 1.100、rustfmt 和 Clippy；不要仅凭其他目录的默认版本判断项目环境。

```bash
rustup toolchain install 1.100 --profile minimal --component rustfmt,clippy
rustup show active-toolchain
cargo install dioxus-cli --version '=0.7.10' --locked
dx --version
cargo check --workspace --locked
```

如果已经装有对应版本的 `dx`，可跳过 `cargo install`。找不到 `cargo` 或 `dx` 时，重新打开终端并检查 `$HOME/.cargo/bin` 是否在 `PATH` 中。

## 打开桌面窗口

在图形桌面的终端中，从 `QT-Hook` 根目录进入桌面包：

```bash
cd packages/desktop
dx serve --platform desktop
```

首次编译可能较久。看到 QT-Hook 窗口后，从下载页切换到依赖和设置页，确认导航正常。yt-dlp 和 FFmpeg 用于媒体任务，可以在依赖页配置，不是打开窗口的前提。

- 出现 `cannot open display`：检查当前会话是否能运行图形程序。纯 SSH 会话可以做编译检查，不能直接在本机桌面显示窗口。
- 没有第二个窗口：先检查托盘或已有实例。应用使用单实例锁，重复启动会尝试激活原实例。
- 需要与站点联调：在资源页的「看板连接」开启「本地直连」并保存，再按[站点与工作台](/docs/web/site)连接同机的 Next-web 开发服务。桌面端按 Unix 平台判断是否可用，不按调试或发布构建区分。
- 启动失败：先读终端的首条错误，再查看 `${XDG_DATA_HOME:-$HOME/.local/share}/qt-hook-desktop/logs/desktop.log`。日志尚未生成时，检查数据目录的写权限。

按当前托盘设置验证关闭窗口后的行为；若仍在后台，尝试从托盘恢复窗口，再彻底退出。终端按 `Ctrl+C` 停止开发服务。

## 在 Ubuntu 24.04 试包

仍在 `packages/desktop`，按发布工作流补齐打包工具。只做编译检查时可跳过此步。

```bash
sudo apt install libfuse2t64 patchelf file squashfs-tools desktop-file-utils
APPIMAGE_EXTRACT_AND_RUN=1 dx bundle --locked --platform desktop --release \
  --out-dir bundles --package-types deb --package-types rpm --package-types appimage
```

检查 `bundles` 下的 `.deb`、`.rpm` 和 `.AppImage`，按目标系统分别验收。`Dioxus.toml` 为 Debian 包声明了 `libwebkit2gtk-4.1-0`、`libgtk-3-0` 和 `libayatana-appindicator3-1` 运行依赖，不等同于开发包清单。完整检查和产物命名见[持续交付](/docs/delivery/ci)。
