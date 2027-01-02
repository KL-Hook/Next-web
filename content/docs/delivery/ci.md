CI 只在桌面端仓库 [KL-Hook/QT-Hook](https://github.com/KL-Hook/QT-Hook/actions) 运行，`Next-web` 没有 GitHub Actions，网站检查在本地执行、部署由服务器上的 `deploy.sh` 完成。桌面端有两条工作流：

| 工作流 | 触发方式 | 内容与结果 |
| --- | --- | --- |
| `rust.yml`（Rust checks） | 推送到 `main`、向 `main` 提 PR、手动运行、被发布工作流复用 | Ubuntu 24.04 上的格式、Leptos WASM 前端、Trunk 构建、Clippy 与全工作区测试 |
| `release.yml`（Desktop packages） | 手动运行；推送 `v*` 标签 | 版本核对 + 三平台打包（产物保留 14 天）；标签触发时再生成 Release 草稿 |

两条工作流的第三方 Action 均固定到完整提交 SHA（`checkout`、`rust-cache`、`upload-artifact`、`download-artifact`），`checkout` 还设置 `persist-credentials: false`；工作流权限为最小的 `contents: read`，只有创建草稿的作业临时申请 `contents: write`。

## Rust checks 实际步骤

`rust.yml` 按以下顺序执行，任一步失败即中断：

1. 安装 Linux 桌面依赖：`libgtk-3-dev`、`libwebkit2gtk-4.1-dev`、`librsvg2-dev`、`libxdo-dev`、`libdbus-1-dev`。
2. 安装稳定版 Rust、`rustfmt`、`clippy` 与 `wasm32-unknown-unknown` 目标；Rust 缓存按默认 key 复用。
3. `cargo fmt --all -- --check`。
4. `cargo clippy --locked -p qt-hook-ui --target wasm32-unknown-unknown -- -D warnings`：先检查 Leptos 前端。
5. 下载官方预编译 Trunk 0.22.3，执行 `trunk build --release --locked` 生成 `dist/`。
6. `cargo clippy --workspace --locked --all-targets -- -D warnings` 与 `cargo test --workspace --locked`：再检查并测试原生工作空间。

本地复现同样的检查（系统库与平台打包依赖见[桌面端构建](/docs/development/desktop)）：

```bash
rustup component add rustfmt clippy
rustup target add wasm32-unknown-unknown
cargo fmt --all -- --check
cargo clippy --locked -p qt-hook-ui --target wasm32-unknown-unknown -- -D warnings
trunk build --release --locked
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo test --workspace --locked
```

## 手动试包

在 Actions 页手动运行 `Desktop packages` 时，`checks` 作业复用 `rust.yml`，`version` 作业核对版本，`bundle` 三个目标只依赖 `version`、与检查并行打包；`draft` 作业仅在标签推送时运行。

| 运行器 | 目标 | 产物名 | 安装包 |
| --- | --- | --- | --- |
| Ubuntu 24.04 | `x86_64-unknown-linux-gnu` | `packages-linux-x64` | DEB、RPM、AppImage |
| Windows 2022 | `x86_64-pc-windows-msvc` | `packages-windows-x64` | NSIS EXE、MSI |
| macOS 15 | `aarch64-apple-darwin` | `packages-macos-arm64` | DMG |

`version` 作业用 Python 同时读取 `src-tauri/tauri.conf.json` 与 `src-tauri/Cargo.toml`，两者版本必须一致；标签推送时还要求标签严格等于 `v<version>`（当前快照版本见 `tauri.conf.json`，工作区版本为 `0.1.6`）。

打包前 CI 下载与运行器架构相符的预编译 Trunk 0.22.3 与 Tauri CLI 2.13.1，并按操作系统逐个核对内置的 SHA-256（哈希写在工作流里，升级工具版本时必须同步更新）。实际构建命令为：

```bash
TRUNK_BUILD_LOCKED=true APPIMAGE_EXTRACT_AND_RUN=1 \
  cargo tauri build --ci --no-sign --target <triple> --bundles <bundles> -- --locked
```

产物在 `target/<triple>/release/bundle/` 下，手动运行只上传 Actions Artifacts（保留 14 天），请在对应运行记录下载，不要到 Releases 找测试包。`--no-sign` 表示不做代码签名与公证，打包成功不等于可直接通过系统安全提示。

## 标签发布与验收

```pipeline ci-release
```

1. 核对两份桌面版本一致，标签严格为 `v<version>`（前端包和业务库版本不是发版依据）。
2. 检查与三个打包目标全部成功后，`draft` 作业下载全部产物，校验 6 个预期附件（DEB、RPM、AppImage、EXE、MSI、DMG）每种**恰好一个**，GitHub 自动生成的源码压缩包不计入；已有同标签草稿则上传，否则用 `--generate-notes` 新建草稿。
3. 在目标系统试装，检查窗口、托盘、任务恢复和资源采样；macOS 还需验证未签名应用的打开方式。
4. 核对附件、版本说明与已知问题，手动公开草稿，再从[公开发行列表](https://github.com/KL-Hook/QT-Hook/releases)确认用户可见文件。用户升级步骤见[更新与数据隐私](/docs/settings/data)。

## 网站侧检查

`Next-web` 没有 CI，提交前在本地执行：

```bash
bun install --frozen-lockfile && bun run check && bun run build
```

`check` 串联 ESLint、路由类型生成、TypeScript、43 个 Bun 测试与 Prettier；生产构建单独执行。改动博客、搜索接口或 Markdown 处理后，另开终端运行 `bun run test:content http://localhost:3000`（脚本会临时创建、修改并删除测试文章，只能指向本地 dev 服务）。服务器部署流程、CDN 刷新与健康检查见[部署与运维](/docs/delivery/deployment)。
