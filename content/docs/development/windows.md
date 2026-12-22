以下步骤适用于 Windows 11 x64，在原生 PowerShell 中运行已有的 `QT-Hook` 桌面项目。WSL 中的 Linux 工具链不能替代 Windows 的 MSVC 链接器和 WebView2。

## 区分运行时和应用安装包

只运行成品时，不需要 Rust、Dioxus CLI 或 C++ 编译工具。当前 Windows 发布目标为 x64，三种文件任选其一：

- `windows_x64_setup.exe` 是 NSIS 安装器，`windows_x64.msi` 是 Windows Installer 包。
- `windows_x64_portable.exe` 是应用主程序，直接运行，不是把安装器改名。界面资源嵌入 EXE，但配置和日志仍会写入用户目录。

**三种形式都需要系统已有 WebView2 Runtime。** `packages/desktop/Dioxus.toml` 设定 `webview_install_mode = "Skip"`，安装器不随包分发或自动安装该运行时。安装 QT-Hook 成功不代表 WebView2 已就绪。

## 安装编译工具和窗口运行时

1. 安装 [Visual Studio C++ 生成工具](https://visualstudio.microsoft.com/visual-cpp-build-tools/)。在安装器中选择「使用 C++ 的桌面开发」，确认包含 x64 MSVC 工具和 Windows SDK。无需安装完整 IDE。
2. 在系统的「已安装的应用」中检查 Microsoft Edge WebView2 Runtime。缺失时安装 [Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/#download-section)。它负责渲染桌面界面，不提供编译器。
3. 从 [Rust 安装页](https://rustup.rs/) 下载并运行 `rustup-init.exe`，选择 MSVC 工具链。安装完成后重新打开 PowerShell。

## 核对项目使用的 Rust

在 `QT-Hook` 仓库根目录运行：

```powershell
rustup show
rustup toolchain install 1.100-x86_64-pc-windows-msvc --profile minimal --component rustfmt,clippy
rustup show active-toolchain
rustc -vV
```

工作空间当前为 `0.1.0`，使用 Rust 2024 edition，`Cargo.lock` 锁定 Dioxus Desktop `0.7.10`。仓库的 `rust-toolchain.toml` 固定 Rust 1.100。检查 `rustc -vV` 的 `host` 是否为 `x86_64-pc-windows-msvc`。如果当前环境仍选中 GNU 工具链，可在本次 PowerShell 会话显式指定已安装的版本：

```powershell
$env:RUSTUP_TOOLCHAIN = '1.100-x86_64-pc-windows-msvc'
rustup show active-toolchain
```

## 安装 Dioxus CLI 并启动

仍在仓库根目录逐条执行。已有相同版本的 `dx` 时，跳过第一行。若检查失败，先解决首条编译错误再进入桌面包。

```powershell
cargo install dioxus-cli --version '=0.7.10' --locked
dx --version
cargo check --workspace --locked
Set-Location .\packages\desktop
dx serve --platform desktop
```

首次构建会下载并编译 Rust 依赖。窗口出现后，确认能从下载页切换到依赖、资源及设置页。桌面界面由 Dioxus 启动，不用另开 Bun 开发服务。要试用下载功能，再到依赖页配置 yt-dlp 和 FFmpeg。

## 验证退出与连接

如果关闭窗口后应用仍在托盘中，从托盘退出，再用 `Ctrl+C` 停止开发服务。在当前目录执行 `Set-Location ..\..` 可回到仓库根目录，继续[工作空间检查](/docs/delivery/ci)。

同机联调时，在「看板连接」开启「本地直连」并保存。用同一用户在 Windows 原生终端启动 Next-web 开发服务，按[站点与工作台](/docs/web/site)打开本机仪表盘。正式版和调试版都使用 Windows 命名管道；跨设备或生产站点请用上传共享。

## 本地试包

退出开发进程后，在 `QT-Hook\packages\desktop` 执行：

```powershell
dx bundle --locked --platform desktop --release --out-dir bundles --package-types nsis --package-types msi
Get-ChildItem .\bundles
Get-Item ..\..\target\dx\qt-hook\bundle\windows\qt-hook.exe
```

前一个目录用于核对两种安装器，最后一行定位工作流提取的便携版源文件。分别测试安装、启动和卸载；便携版则单独复制主程序到空目录，确认图标、样式和页面加载正常。

## 常见问题

- **找不到 `link.exe` 或 SDK 库**：回到 Visual Studio Installer 核对 C++ 工作负载和 Windows SDK，再从 Developer PowerShell 重试。
- **找不到 `cargo` 或 `dx`**：检查用户 `Path` 中的 `%USERPROFILE%\.cargo\bin`，并确认 CLI 安装已成功结束。
- **窗口空白或未出现**：先排除已有实例被激活的情况，再检查 WebView2 Runtime、终端错误和 `%LOCALAPPDATA%\qt-hook-desktop\logs\desktop.log`。
