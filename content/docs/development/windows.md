在 Windows x64 原生 PowerShell 中开发。只想运行安装包，请看[安装指南](/docs/features/install)。

## 准备开发环境

安装 Visual Studio Build Tools，勾选「使用 C++ 的桌面开发」、MSVC 和 Windows SDK。确认系统有 Microsoft Edge WebView2 Runtime。WSL 中的编译器不能代替 Windows 链接器。

安装 Rust 后执行 `rustc -vV`，确认 host 为 `x86_64-pc-windows-msvc`。若使用 GNU 工具链，在仓库目录执行 `rustup toolchain install stable-x86_64-pc-windows-msvc` 和 `rustup override set stable-x86_64-pc-windows-msvc`。

## 启动桌面应用

按 [Rust 安装指南](https://rustup.rs/) 准备稳定版 Rust，获取 [QT-Hook 源码](https://github.com/KL-Hook/QT-Hook)，在仓库根目录执行。工具版本与打包工作流一致。

```powershell
rustup target add wasm32-unknown-unknown
cargo install trunk --version '=0.22.3' --locked
cargo install tauri-cli --version '=2.13.1' --locked
cargo tauri dev
```

Tauri 会启动 Trunk 并加载 `http://localhost:1420`，无需运行网站。若端口冲突，请先确认没有重复启动开发服务。切换到「依赖」检查工具状态，再打开「资源」启用监控，确认采样时间变化。直接用浏览器访问开发端口无法验证原生命令。

## 构建与验收

```powershell
cargo tauri build --bundles nsis,msi
```

NSIS 生成 EXE，Windows Installer 生成 MSI。若报找不到 `link.exe`，检查 MSVC 和 SDK，重开开发者 PowerShell。窗口空白时先确认 Trunk 编译成功，再检查 WebView2。

默认在 `target/release/bundle/` 下按格式查看产物。指定 `--target` 时，目标三元组位于 `target/` 与 `release/` 之间。完整检查见[持续交付](/docs/delivery/ci)。
