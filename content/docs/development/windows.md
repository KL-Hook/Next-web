在 Windows x64 原生 PowerShell 中开发 QT-Hook；只想安装应用请看[安装指南](/docs/features/install)。WSL 中的编译器不能代替 Windows 链接器。

## 准备环境

1. 安装 Visual Studio Build Tools，勾选「使用 C++ 的桌面开发」、MSVC 与 Windows SDK。
2. 确认系统有 Microsoft Edge WebView2 Runtime。
3. 安装 Rust 后运行 `rustc -vV`，host 应为 `x86_64-pc-windows-msvc`；若使用 GNU 工具链，执行：

```powershell
rustup toolchain install stable-x86_64-pc-windows-msvc
rustup override set stable-x86_64-pc-windows-msvc
```

## 启动开发

在 QT-Hook 仓库根目录执行（工具版本与打包工作流一致）：

```powershell
rustup target add wasm32-unknown-unknown
cargo install trunk --version '=0.22.3' --locked
cargo install tauri-cli --version '=2.13.1' --locked
cargo tauri dev
```

Tauri 启动 Trunk 并加载 `http://localhost:1420`，无需运行网站。直接用浏览器访问开发端口无法验证原生命令。

## 构建产物

```powershell
cargo tauri build --bundles nsis,msi
```

NSIS 生成 EXE、MSI 生成安装包，产物在 `target/release/bundle/`；指定 `--target` 时三元组位于 `target/` 与 `release/` 之间。报找不到 `link.exe` 时检查 MSVC 与 SDK 并重开开发者 PowerShell；窗口空白时先确认 Trunk 编译成功、再查 WebView2。完整检查见[持续交付](/docs/delivery/ci)。
