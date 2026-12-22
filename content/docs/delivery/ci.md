`Next-web` 和 `QT-Hook` 是两个独立仓库。站点按 `package.json` 在本地检查；桌面仓库通过 `.github/workflows/rust.yml` 检查代码，通过 `release.yml` 试包或创建发布草稿。**手动运行不会发布，推送匹配标签也不会自动公开版本。**

## 检查站点

在 `Next-web` 根目录使用 Bun 安装锁定的依赖。以下命令按顺序执行，前一步失败时先处理报错。

```bash
bun install --frozen-lockfile && bun run check && bun run build
```

`check` 依次执行 ESLint、路由类型生成与 TypeScript 检查、Bun 单元测试和 Prettier 格式检查。`build` 单独执行 Next.js 生产构建。需要检查生产页面时，构建完成后运行 `bun run start`。

修改博客、搜索接口或 Markdown 处理逻辑后，还要检查运行中的站点。先停掉占用同一端口的生产服务，在 `Next-web` 运行 `bun run dev`，再从同一目录的另一个 Bash 终端执行：

```bash
bun run test:content http://localhost:3000
```

端口以开发服务输出为准。脚本会在本地新增、改写和删除测试文章，只能指向使用这份工作目录的本地测试服务。单纯编辑说明文档时，检查链接及 `git diff --check` 即可。

## 检查桌面工作空间

`Rust checks` 在面向 `main` 的拉取请求、手动运行或其他工作流调用时执行，不监听普通分支推送。检查环境是 Ubuntu 24.04，超时 20 分钟。`rustup` 从 `rust-toolchain.toml` 读取 Rust 1.100、rustfmt 和 Clippy。工作空间使用 Rust 2024 edition，`Cargo.lock` 锁定 Dioxus Desktop 0.7.10。

按 [Linux](/docs/development/linux)、[Windows](/docs/development/windows) 或 [macOS](/docs/development/macos) 开发指南准备环境。在 `QT-Hook` 根目录逐条执行，任一步失败就停下：

```bash
cargo fmt --all -- --check
cargo check --workspace --locked
cargo test --workspace --locked
cargo clippy --workspace --locked --all-targets -- -D warnings
git diff --check
```

本地 `git diff --check` 检查未暂存差异。CI 检出两层历史，用 `git diff --check HEAD^ HEAD` 比较当前提交和第一父提交。`--locked` 要求现有 `Cargo.lock` 可用；`--all-targets` 不等于跨系统测试。

## 选择试包或发布草稿

`Release` 同时调用 Rust 检查并读取根 `Cargo.toml` 的 `[workspace.package].version`。两项都成功后才进入打包矩阵。

- **手动试包**：在 Actions 中手动运行 `Release`。即使选择标签，也只上传测试产物，不创建 Release 草稿。
- **标签发版**：推送 `dioxus-v*` 标签触发工作流，标签必须严格等于 `dioxus-v` 加工作空间版本。当前 `0.1.0` 对应 `dioxus-v0.1.0`。前缀匹配但版本不符会在版本检查失败；旧式 `v*` 不触发。

```pipeline ci-release

```

## 原生构建矩阵

每个任务限时 90 分钟，某个平台失败不会立即取消其他平台。工作流按 Rust 主机架构下载并核对 `dx` 0.7.10，下载或校验失败时回退到 Cargo 安装。下表文件名都省略了 `QT-Hook_<版本>_` 前缀。

| 运行器           | Actions 产物            | 文件名后缀                                                             |
| ---------------- | ----------------------- | ---------------------------------------------------------------------- |
| `windows-2022`   | `packages-windows_x64`  | `windows_x64_setup.exe`、`windows_x64.msi`、`windows_x64_portable.exe` |
| `ubuntu-24.04`   | `packages-linux_x86_64` | `linux_amd64.deb`、`linux_x86_64.rpm`、`linux_x86_64.AppImage`         |
| `macos-15-intel` | `packages-macos_x64`    | `macos_x64.dmg`                                                        |
| `macos-15`       | `packages-macos_arm64`  | `macos_arm64.dmg`                                                      |

在 `QT-Hook/packages/desktop` 本地复现时，先按平台指南准备依赖。在对应平台选择一行；macOS 还需先按指南安装 `llvm-tools-preview` 并设置 LLVM 库路径。

```bash
# Windows x64
dx bundle --locked --platform desktop --release --out-dir bundles --package-types nsis --package-types msi
# Linux x86_64
APPIMAGE_EXTRACT_AND_RUN=1 dx bundle --locked --platform desktop --release --out-dir bundles --package-types deb --package-types rpm --package-types appimage
# macOS 原生架构
dx bundle --locked --platform desktop --release --out-dir bundles --package-types dmg
```

工作流核对运行器架构，要求每个文件模式恰好匹配一个非空文件，再复制到仓库根目录的 `dist` 并统一命名，测试产物保留 14 天。若收集失败，检查 `packages/desktop/bundles` 中是否缺包或有旧包重名。Windows 便携版例外：它取自 `target/dx/qt-hook/bundle/windows/qt-hook.exe`，不是 NSIS 安装器。

## 草稿验收与公开发布

只有标签推送且整个矩阵成功时，`draft` 任务才获得 `contents: write`。它合并四组产物，要求八个安装包名称正确且非空，生成 `SHA256SUMS` 和记录版本、文件名、大小与 SHA-256 的 `latest.json`。工作流对清单和八个安装包分别生成 Ed25519 `.sig` 文件，逐一验签后才创建未公开草稿。

仓库变量 `QT_HOOK_UPDATE_PUBLIC_KEY` 为标准 Base64 编码的 32 字节公钥，构建时嵌入应用。对应私钥只配置在 Actions Secret `QT_HOOK_UPDATE_PRIVATE_KEY`，仅供草稿签名步骤使用。没有草稿时先核对触发方式、版本检查及四个打包任务。

公开前由维护者完成以下检查：

1. 核对标签、说明和八个安装包、更新清单及九个签名文件。在同一目录下载全部文件和清单，用 `sha256sum -c SHA256SUMS` 核对内容。校验和不能代替代码签名；工作流未显式配置 Windows 签名或 macOS 公证。
2. 在对应架构和系统上验证安装或直接启动，确认图标和样式、下载和设置页切换、关闭与恢复、彻底退出。Windows 的 NSIS、MSI 和便携版均依赖系统 WebView2 Runtime，`webview_install_mode = "Skip"` 不负责安装运行时。
3. 验收通过后再人工公开草稿。桌面端检查 `KL-Hook/QT-Hook` 的 GitHub Releases，按语义版本比较 `dioxus-v` 正式版本，忽略草稿、预发布、带预发布后缀的版本和旧式 `v*` 标签。上传测试包或创建草稿不会让用户收到正式更新提示。
