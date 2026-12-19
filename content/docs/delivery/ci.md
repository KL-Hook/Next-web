`Next-web` 和 `QT-Hook` 是两个独立仓库，当前都没有提交 GitHub Actions 工作流。下面是可以在本地复现的检查和构建步骤。推送提交或标签不会凭这些命令自动生成安装包、签名或发布草稿。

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

按 [Linux](/docs/development/linux) 或 [Windows](/docs/development/windows) 指南准备编译环境。在 `QT-Hook` 根目录逐条执行，任一步失败就停下：

```bash
cargo fmt --all -- --check
cargo check --workspace --locked
cargo test --workspace --locked
cargo clippy --workspace --locked --all-targets -- -D warnings
git diff --check
```

`--locked` 要求现有 `Cargo.lock` 可用。`--all-targets` 检查当前平台的各类 Cargo 目标，不代表已在其他操作系统上通过验证。

## 运行与打包

在 `QT-Hook/packages/desktop` 运行 `dx serve --platform desktop`。确认窗口能显示、下载和设置等页面能切换，并按托盘设置检查关闭、恢复和退出。编译成功不能代替这一步。

在 Debian 或 Ubuntu 上，停止开发进程后，可在同一目录构建安装包：

```bash
dx bundle --platform desktop --release --package-types deb
```

`Dioxus.toml` 声明了应用标识、图标和 Debian 运行依赖。构建后按终端输出定位 `.deb`，在目标系统单独验证安装和启动。

## 区分发布和更新检查

桌面端从 `KL-Hook/QT-Hook` 的 GitHub Releases 查找 `dioxus-v` 加语义版本号的正式版本，例如 `dioxus-v0.1.0`。草稿、预发布和旧版 `v*` 标签不参与这条更新检查。这个命名规则用于识别版本，不是发布触发器。
