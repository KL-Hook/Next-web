从已有的 `QT-Hook` 源码启动 macOS 桌面端。当前工作空间版本为 `0.1.0`，使用 Rust 2024 edition 和 Dioxus Desktop `0.7.10`。窗口使用系统 WebKit，不需要 Windows 的 WebView2、Linux 的 GTK 或 Next-web 开发服务。

## 准备原生工具链

在终端运行 `xcode-select --install` 安装 Apple 命令行工具；已安装时直接检查开发目录、编译器和 SDK：

```bash
xcode-select -p
xcrun --find clang
xcrun --sdk macosx --show-sdk-path
uname -m
```

若尚未安装 [rustup](https://rustup.rs/)，以普通用户执行：

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
. "$HOME/.cargo/env"
```

在 `QT-Hook` 根目录按 `rust-toolchain.toml` 安装工具链。逐条执行，出错先停下：

```bash
rustup toolchain install 1.100 --profile minimal --component rustfmt,clippy
rustup show active-toolchain
rustc -vV
cargo install dioxus-cli --version '=0.7.10' --locked
dx --version
cargo check --workspace --locked
```

已安装相同版本的 `dx` 可跳过安装命令。Apple Silicon 原生环境应对应 `arm64` 和 `host: aarch64-apple-darwin`；Intel 对应 `x86_64` 和 `host: x86_64-apple-darwin`。发布工作流分别生成两个 DMG，不是通用二进制包。

## 启动与验收

在已登录图形桌面的终端，从仓库根目录执行：

```bash
cd packages/desktop
dx serve --platform desktop
```

1. 确认主窗口和图标可见，依次打开下载、依赖、资源和设置页。测试媒体任务时再配置 yt-dlp 和 FFmpeg。
2. 如需联调，在「看板连接」中开启「本地直连」并保存。该功能使用 Unix 套接字，浏览器侧需要同机的 [Next-web 开发服务](/docs/web/site)。
3. 按当前设置验证关闭窗口、从菜单栏恢复和退出。确认进程已退出，再按 `Ctrl+C` 停止开发服务。

## 构建 DMG

仍在 `packages/desktop`，按发布工作流为当前工具链安装 LLVM 工具。下面的子 Shell 只为本次打包调整动态库搜索路径：

```bash
rustup component add llvm-tools-preview
(
  set -e
  sysroot=$(rustc --print sysroot)
  export DYLD_LIBRARY_PATH="$sysroot/lib${DYLD_LIBRARY_PATH:+:$DYLD_LIBRARY_PATH}"
  "$(rustc --print target-libdir)/../bin/rust-objcopy" --version
  dx bundle --locked --platform desktop --release --out-dir bundles --package-types dmg
)
```

在 `bundles` 中核对 DMG，挂载后将应用复制到应用程序目录，推出映像，再从目标位置验证启动与退出。工作流未显式配置 Developer ID 签名或公证，不能据此保证 Gatekeeper 放行。发布前检查见[持续交付](/docs/delivery/ci)。

## 常见问题

- **找不到 SDK 或 `clang`**：先核对 `xcode-select -p` 指向的开发目录是否仍有效，再检查命令行工具安装状态。
- **主机架构不符**：Apple Silicon 上检查终端是否通过 Rosetta 启动，回到原生终端后重新核对 `rustc -vV` 和 `command -v dx`。
- **找不到 `rust-objcopy` 或 LLVM 动态库**：在仓库内确认活动工具链、组件和上面的库路径，先让版本检查通过再打包。
- **启动后没有新窗口**：应用使用单实例锁，先查看菜单栏和已有窗口，再读终端错误及 `~/Library/Application Support/qt-hook-desktop/logs/desktop.log`。
