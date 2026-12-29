网站和桌面端分别在各自的仓库检查。桌面端的 [GitHub Actions](https://github.com/KL-Hook/QT-Hook/actions) 有两条工作流，按目标选择：

| 目标 | 触发方式 | 结果 |
| --- | --- | --- |
| 检查代码 | 推送到 `main`、向 `main` 提交 PR，或手动运行 `Rust checks` | 格式、前端构建、Clippy 与测试结果 |
| 试装桌面应用 | 手动运行 `Desktop packages` | 三个平台的 Actions 产物，保留 14 天 |
| 准备发行版 | 推送与桌面版本匹配的 `v*` 标签 | 检查和打包通过后创建 Release 草稿，需人工公开 |

## 检查站点

在 `Next-web` 根目录执行：

```bash
bun install --frozen-lockfile && bun run check && bun run build
```

`check` 包括 ESLint、路由类型生成、TypeScript、单元测试和 Prettier。生产构建单独执行。如果要验证生产页面，构建后运行 `bun run start`。

改动博客、搜索接口或 Markdown 处理逻辑后，运行 `bun run dev`，再从同一目录的另一个终端执行：

```bash
bun run test:content http://localhost:3000
```

端口以开发服务输出为准。脚本会在本地新增、修改并删除测试文章，只能指向使用这份工作目录的本地测试服务。

## 检查桌面工作空间

`rust.yml` 在 Ubuntu 24.04 使用稳定版 Rust。先按 [Linux](/docs/development/linux)、[Windows](/docs/development/windows) 或 [macOS](/docs/development/macos) 指南安装系统库、Trunk 和 Tauri CLI。以下命令在 `QT-Hook` 根目录执行：

```bash
rustup component add rustfmt clippy
rustup target add wasm32-unknown-unknown
cargo fmt --all -- --check
cargo clippy --locked -p qt-hook-ui --target wasm32-unknown-unknown -- -D warnings
trunk build --release --locked
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo test --workspace --locked
```

前两项代码检查覆盖格式和 Leptos 的 WebAssembly 目标。Trunk 生成 `dist/` 后再检查原生工作空间。两次 Clippy 都把警告视为错误。

## 手动试包

`release.yml` 会调用 `rust.yml`，同时核对 `src-tauri/tauri.conf.json` 和 `src-tauri/Cargo.toml` 的版本。版本核对通过后，六个打包目标无需等待 Rust 检查完成；发布草稿仍要求检查和打包全部通过。

| 运行器 | 目标 | Actions 产物 | 发行附件 |
| --- | --- | --- | --- |
| Ubuntu 24.04 | `x86_64-unknown-linux-gnu` | `packages-linux-x64` | DEB、RPM、AppImage |
| Ubuntu 24.04 ARM | `aarch64-unknown-linux-gnu` | `packages-linux-arm64` | DEB |
| Windows 2022 | `x86_64-pc-windows-msvc` | `packages-windows-x64` | NSIS EXE、MSI、免安装 ZIP |
| Windows 2022 | `aarch64-pc-windows-msvc` | `packages-windows-arm64` | NSIS EXE |
| macOS 15 | `aarch64-apple-darwin` | `packages-macos-arm64` | DMG |
| macOS 15 Intel | `x86_64-apple-darwin` | `packages-macos-x64` | DMG |

CI 下载与运行器架构相符的官方预编译 Trunk 0.22.3 和 Tauri CLI 2.13.1。Windows ARM64 由 x64 运行器交叉构建。以 Ubuntu x64 为例，先按平台指南补齐打包依赖，再运行：

```bash
TRUNK_BUILD_LOCKED=true APPIMAGE_EXTRACT_AND_RUN=1 cargo tauri build --ci --no-sign --target x86_64-unknown-linux-gnu --bundles deb,rpm,appimage -- --locked
```

检查 `target/x86_64-unknown-linux-gnu/release/bundle/` 下的三个格式目录。手动运行只上传 Actions 产物，请在对应运行记录的 Artifacts 下载，不要到 Releases 寻找测试包。

## 标签发布与验收

```pipeline ci-release
```

1. 核对两份桌面版本。若均为 `0.1.0`，标签必须严格为 `v0.1.0`。根工作空间的共享库版本不是发版依据。
2. Rust 检查与六个打包目标都成功后，`draft` 核对九个安装包和一个免安装 ZIP。每种预期附件必须恰好有一个；GitHub 自动生成的源码压缩包不计入。
3. 在目标系统试装，检查窗口、托盘、任务恢复和资源采样。工作流使用 `--no-sign`，不要把打包成功当作完成平台签名或公证。
4. 核对附件、版本说明及已知问题，手动公开草稿，再从[公开发行列表](https://github.com/KL-Hook/QT-Hook/releases)确认用户可见的文件。用户升级步骤见[手动更新](/docs/settings/update)。
