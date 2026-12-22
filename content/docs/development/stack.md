QT-Hook 有两个可以独立运行的应用。`Next-web` 用 Next.js 提供文档、博客和仪表盘；`QT-Hook` 用 Rust 和 Dioxus Desktop 提供下载、监控和设置窗口。只阅读文档不需要桌面端，只运行桌面端也不需要启动网站。两端在监控功能上交换数据，不共享界面运行时。

## 怎样读版本和使用范围

- **锁定版本**：网站按 `package.json` 和 `bun.lock` 核对，桌面端按根 `Cargo.toml`、七份 `packages/*/Cargo.toml` 和 `Cargo.lock` 核对。下表列直接依赖，不展开整棵传递依赖树。版本是当前仓库快照，不是上游最新版本。
- **声明范围**：网站的 `^` 表示兼容范围，不带 `^` 的数字是精确声明。Cargo 中 `1`、`0.18` 甚至 `0.7.10` 默认都是兼容要求；精确解析结果看锁文件。工作空间集中声明不等于每个成员都引入。
- **系统与可选**：编译器、系统库、命令行程序和在线接口分别看工具链配置、系统安装和运行时探测。按功能启用不代表依赖声明有 `optional` 标记；开发依赖也可能是构建所必需的。
- **使用证据**：下文的适配理由来自调用方式、接口和平台约束。类型导入、CSS 导入、编译插件与运行时代码分开看；只在示例、注释或锁文件中出现，不算业务直接使用。

## 网站：页面、交互和图表

`next-web` 的包版本是 `0.0.1`，使用 ECMAScript Modules（ES 模块）。下列各表中，网站版本栏列 `bun.lock` 的解析结果。`next`、`react`、`react-dom`、`apexcharts`、`react-apexcharts`、`sharp` 和开发依赖 `eslint-config-next` 精确声明，其余直接依赖声明为表中版本前加 `^`。

| 技术与包名 | 锁定版本 | 使用点与适配理由 |
| --- | --- | --- |
| Next.js 全栈框架 `next` | 16.4.6 | `app/` 使用 App Router（应用路由），布局、页面和 `app/api/` 路由处理器可以共用服务端数据模块。 |
| React 组件库 `react` | 19.3.1 | 服务端组件读取内容；`app/docs/_components/reader.tsx` 在客户端管理目录和章节状态，交互不必覆盖整篇正文。 |
| React DOM 渲染器 `react-dom` | 19.3.1 | 与 React 同版，供框架渲染网页；`tests/dashboard-ui.test.js` 还直接使用服务端渲染接口检查输出。 |
| 服务端边界 `server-only` | 0.0.1 | `lib/blog/posts.ts`、`lib/github/contributions.ts` 标记只允许服务端导入，避免把文件读取或令牌相关模块带入浏览器。 |
| 主题管理 `next-themes` | 0.4.6 | `components/theme-provider.tsx` 提供主题，仪表盘也可读取当前主题来调整图表颜色。 |
| UI SDK 样式基础 `@ui-sdk/core` | 0.1.0-beta.26 | `app/globals.css` 导入 `layer.css`，给组件样式提供统一的层叠顺序。 |
| UI SDK React 组件 `@ui-sdk/react` | 0.1.0-beta.26 | 按子路径使用按钮、搜索对话框和贡献图提示框，复用交互行为并保留站点样式。 |
| shadcn 组件样式 `shadcn` | 4.24.1 | 全局导入 `shadcn/tailwind.css`；本地组件可独立调整，不能把它仅算作生成代码的命令行工具。 |
| 类名变体 `class-variance-authority` | 0.7.1 | `button.tsx` 和 `code-block.tsx` 用 `cva` 集中定义变体，避免在调用处重复拼装样式。 |
| 条件类名 `cn` | 0.5.2 | `lib/utils.ts` 重导出同名函数，组件按状态组合类名，调用处不必手写字符串连接。 |
| Lucide 图标 `lucide-react` | 1.94.0 | 阅读器和导航直接组合 SVG 图标组件，尺寸和颜色可随按钮变化。 |
| CSS 动画 `tw-animate-css` | 1.5.0 | 全局样式导入动画工具类，简单过渡可留在样式层。 |
| GSAP 动画引擎 `gsap` | 3.15.1 | `components/react-bits/stroke-text.tsx` 使用 ScrollTrigger（滚动触发器），让文字描边随滚动进度变化。 |
| Three.js 三维渲染 `three` | 0.187.0 | `prism-carousel.tsx` 用于棱柱轮播，复杂场景按需加载，静态展示无需依赖持续绘制。 |
| ApexCharts 图表引擎 `apexcharts` | 6.10.0 | `app/dashboard/_components/monitor.tsx` 直接导入 `ApexOptions` 类型，按采样时间配置面积图和双序列。 |
| React 图表适配器 `react-apexcharts` | 2.1.1 | 同一组件通过 `next/dynamic` 加载图表并关闭该图表的服务端渲染，浏览器绘图逻辑不在服务端执行。 |
| Sharp 图像处理 `sharp` | 0.35.6 | `lib/monitor/remote.ts` 按需加载并读取图像元数据，限制上传应用图标的格式、像素和帧数，而非只看扩展名。 |

## 网站：从 Markdown 到阅读器

文章和站内文档复用解析、渲染和高亮模块。`lib/markdown/source.ts` 处理源码，`render.tsx` 负责把结构化内容交给 React，`highlighter.tsx` 处理代码。把语法解析和展示分开，目录、正文和代码块就能使用同一份内容结构。

| 技术与包名 | 锁定版本 | 作用与适配理由 |
| --- | --- | --- |
| YAML 元数据 `yaml` | 2.9.1 | `lib/blog/posts.ts` 解析博客文件头，便于在正文之外维护索引字段。站内手册直接从导语开始，不使用博客文件头。 |
| Unified 处理管线 `unified` | 11.0.5 | 按顺序组合解析器和插件，语法扩展与页面组件解耦。 |
| Markdown 解析 `remark-parse` | 11.0.0 | 生成 Markdown 抽象语法树（mdast），可按节点处理标题、链接等结构。 |
| GitHub 风格 Markdown `remark-gfm` | 4.0.1 | 支持表格、任务列表等扩展，本页版本表无需手写 HTML。 |
| 语法树转换 `remark-rehype` | 11.1.2 | 将 mdast 转成 HTML 抽象语法树（hast），使后续插件能处理元素和属性。 |
| 标题锚点 `rehype-slug` | 6.0.0 | 为标题生成标识符，目录跳转和章节高亮可定位到正文元素。 |
| JSX 运行时转换 `hast-util-to-jsx-runtime` | 2.3.7 | 把 hast 节点映射为 React 元素，链接、代码块等可由站点组件接管。 |
| Shiki 语法高亮 `shiki` | 4.6.1 | 按语言和主题处理代码，阅读器无需在浏览器中重新解析整篇文章。 |

## 网站：工具链与开发依赖

**Bun（包管理、脚本与测试运行器）**使用 `bun.lock`，`package.json` 没有固定 Bun 可执行文件版本。**Node.js（服务端 JavaScript 运行时）**按 `docs/project-standard.md` 建议使用 24。已安装的 Next.js 要求 Node.js `>=20.9.0`，ESLint 要求 `^20.19.0`、`^22.13.0` 或 `>=24`；只满足框架下限不代表能运行全部检查或私有看板。类型包版本也不代表实际运行时。

| 开发技术与包名 | 锁定版本 | 使用点与适配理由 |
| --- | --- | --- |
| TypeScript 静态类型检查 `typescript` | 5.9.3 | `tsconfig.json` 开启严格模式，目标为 ES2017；先由 `next typegen` 生成路由类型，再用 `tsc --noEmit` 检查，不重复输出构建文件。 |
| Node.js 类型 `@types/node` | 20.19.43 | 为文件、网络和进程接口提供编译期声明，不安装 Node.js 本身。 |
| React 类型 `@types/react` | 19.3.4 | 检查 JSX、组件属性和 Hook 的类型，覆盖 React 19 接口。 |
| React DOM 类型 `@types/react-dom` | 19.3.0 | 补充网页渲染相关声明，与核心组件类型分包。 |
| Three.js 类型 `@types/three` | 0.187.0 | 对应轮播使用的三维对象和材质接口，便于在编译时检查参数。 |
| HTML 语法树类型 `@types/hast` | 3.0.5 | `render.tsx` 从 `hast` 导入 `Root`、`Element` 类型，遍历节点时可区分根和元素。 |
| Tailwind CSS 工具类 `tailwindcss` | 4.3.5 | `app/globals.css` 引入样式入口，组件可复用主题变量和响应式工具类。 |
| PostCSS 构建插件 `@tailwindcss/postcss` | 4.3.5 | `postcss.config.mjs` 接入 Tailwind 4 的 CSS 转换；`postcss` 本身不是清单里的直接依赖。 |
| ESLint 静态检查 `eslint` | 10.17.0 | `lint` 直接调用 ESLint，独立于生产构建检查源码。 |
| Next.js 规则 `eslint-config-next` | 16.4.6 | `eslint.config.mjs` 接入与框架同版的规则，补充通用检查。 |
| Prettier 格式化 `prettier` | 3.10.3 | `format:check` 只检查脚本指定的源码和配置，不覆盖 `content/docs/`。 |
| Tailwind 类名排序 `prettier-plugin-tailwindcss` | 0.8.1 | `.prettierrc` 指向全局样式并识别 `cn`、`cva`，条件类名也遵循统一顺序。 |

`bun run check` 串联静态检查、类型检查、`bun test ./tests` 和格式检查。生产构建另用 `bun run build`。`test:content` 是 Bash 内容冒烟脚本，会操作临时文章并请求本地测试站点，不属于只读版本复核。

## 桌面端：工作空间与界面

`QT-Hook/Cargo.toml` 使用 Cargo Workspace（工作空间）和依赖解析器 `resolver = "3"`。七个本地包均为 `0.1.0`，通过路径关联。下表的成员简称也用于后面的依赖表，源码路径以 `packages/<成员>/src/` 为起点。

| 成员与包名 | 职责及直接依赖的本地包 |
| --- | --- |
| `desktop` 桌面入口 | `main.rs` 生成 `qt-hook` 可执行程序，组装窗口、路由、页面和后台服务，直接依赖其余六包。 |
| `ui` 通用组件 | `lib.rs` 提供开关、模态框等复用能力；只依赖 Dioxus，不反向依赖入口。 |
| `core` / `qt-hook-core` 基础服务 | `proxy.rs`、`updates.rs` 处理代理配置与版本检查，供入口和下载模块复用。 |
| `download` / `qt-hook-download` 下载服务 | 依赖 `core`，把站点解析、任务执行、工具管理和历史记录与窗口分离。 |
| `monitor` / `qt-hook-monitor` 资源采样 | `lib.rs` 从系统读取指标，采样不要求打开图表页面。 |
| `usage` / `qt-hook-usage` 应用使用统计 | `detect.rs`、`store.rs` 等分开处理应用识别和统计存储，平台差异不进入页面。 |
| `dashboard` / `qt-hook-dashboard` 看板客户端 | 依赖 `monitor` 和 `usage`，由 `payload.rs` 组装上传数据，不需要桌面组件参与序列化。 |

### 窗口、文件与平台适配

以下 Rust 外部包版本均按「根清单要求 → `Cargo.lock` 锁定」列出。成员的附加功能开关（features）和目标平台条件来自各自清单。

| 技术与包名 | 声明 → 锁定 | 成员、作用与适配理由 |
| --- | --- | --- |
| Dioxus 声明式界面 `dioxus` | 0.7.10 → 0.7.10 | `desktop` 启用 `router`，默认特性 `desktop` 转发到 `dioxus/desktop`；`ui` 复用组件模型。RSX 界面语法和 Signal 响应式状态让页面只订阅需要的变化。 |
| 系统目录 `dirs` | 6 → 6.0.0 | `desktop` 定位自启动和看板配置目录，避免写死用户主目录。 |
| 原生文件对话框 `rfd` | 0.17.2 → 0.17.2 | `desktop/download_options.rs` 让用户通过系统选择器指定下载位置。 |
| 默认浏览器 `webbrowser` | 1 → 1.2.8 | `desktop/updates.rs` 将发布页交给外部浏览器，检查更新与安装操作分开。 |
| 图像编解码 `image` | 0.25 → 0.25.10 | 关闭默认特性，`desktop` 解码 PNG 窗口图标，`usage` 再启用 WebP 处理看板图标；按需引入格式。 |
| GIO 系统接口 `gio` | 0.18 → 0.18.4 | 仅 Linux `desktop`，`lifecycle.rs`、`runtime.rs` 接入 D-Bus 会话总线和系统设置，适配桌面环境。 |
| GLib 基础库绑定 `glib` | 0.18 → 0.18.5 | 仅 Linux `desktop`，`main.rs` 为托盘库设置日志处理器，保留其他系统消息。 |
| WebKitGTK 网页视图绑定 `webkit2gtk` | 2.0.1 → 2.0.1 | 仅 Linux `desktop`，启用 `v2_16` 并在 `main.rs` 设置硬件加速策略；特性名不是系统库版本。 |
| GDK Pixbuf 图像绑定 `gdk-pixbuf` | 0.18 → 0.18.5 | 仅 Linux `usage`，`detect.rs` 读取桌面图标，便于向统一统计界面提供图像。 |

### 网络、任务和系统采样

| 技术与包名 | 声明 → 锁定 | 成员、作用与适配理由 |
| --- | --- | --- |
| Tokio 异步运行时 `tokio` | 1 → 1.54.2 | 公共特性 `time`；`desktop` 加文件、宏、进程、网络和 I/O，`download` 加文件、进程、I/O、同步和运行时，`dashboard` 加运行时。定时上报和进程等待不必阻塞界面。 |
| 异步流工具 `futures-util` | 0.3 → 0.3.34 | `desktop`、`download` 用流扩展组合异步事件和列表任务，适配逐项到达的结果。 |
| HTTP 客户端 `reqwest` | 0.12 → 0.12.28 | `core`、`download`、`dashboard` 共用关闭默认特性并启用 `rustls-tls` 的配置；后两者增加 `json`，适配结构化请求与响应。Rustls 是此处的 TLS 后端，不另算直接包。 |
| 网址解析 `url` | 2 → 2.5.9 | `core`、`download` 解析代理、更新和媒体地址，按协议、主机等字段判断而非仅比较字符串。 |
| 语义化版本 `semver` | 1 → 1.0.28 | `core/updates.rs` 比较 GitHub 发布版本，避免按文本排序误判多位版本号。 |
| 系统信息 `sysinfo` | 0.40.5 → 0.40.5 | 关闭默认特性，基础启用 `system`；`monitor` 增加 `disk`、`network`，`dashboard` 增加 `disk`，`usage` 仅 Linux 引入。采样、设备信息和进程识别可各取所需。 |

### 数据、错误和日志

| 技术与包名 | 声明 → 锁定 | 成员、作用与适配理由 |
| --- | --- | --- |
| Serde 序列化 `serde` | 1 → 1.0.230 | `core`、`desktop`、`download`、`usage`、`dashboard` 启用 `derive`，从 Rust 结构体生成读写实现，减少手工字段映射。 |
| JSON 编解码 `serde_json` | 1 → 1.0.157 | 同上五包，处理配置、下载历史、使用记录、外部响应和看板载荷，便于与网站交换数据。 |
| Chrono 日期时间 `chrono` | 0.4 → 0.4.46 | `desktop`、`usage`、`dashboard` 处理展示时间、按日统计和上报日期，区分日历日期与持续时间。 |
| Base64 二进制文本编码 `base64` | 0.22 → 0.22.1 | `download`、`usage`、`dashboard` 传递缩略图或图标；`desktop` 仅 Windows 用于内嵌资源，便携版不依赖旁置资源目录。编码不等于加密。 |
| SHA-2 摘要 `sha2` | 0.10 → 0.10.9 | `download/managed.rs` 校验工具文件，`usage/web_icon.rs` 生成图标摘要，方便按内容识别资源。 |
| 临时文件 `tempfile` | 3 → 3.27.0 | `core`、`desktop`、`download`、`usage` 用于临时目录、配置暂存或测试隔离；先写临时文件再持久化可减少半写入状态。 |
| 结构化错误 `thiserror` | 2 → 2.0.21 | `core` 定义更新和代理错误，调用方可按错误类型处理。 |
| 错误上下文 `anyhow` | 1 → 1.0.105 | `desktop`、`usage` 汇集初始化、平台调用和存储错误，适合需要附加上下文的应用边界。 |
| 结构化追踪 `tracing` | 0.1 → 0.1.45 | `desktop`、`download` 记录服务与任务事件，不要求业务库自行选择日志输出。 |
| 追踪订阅器 `tracing-subscriber` | 0.3 → 0.3.24 | `desktop/runtime.rs` 在入口配置日志收集，让多个模块使用同一输出策略。 |

`Cargo.lock` 还包含 `base64 0.23.1` 和 `thiserror 1.0.69`。它们不是上述成员直接选用的版本；查询同名多版本包时，应沿成员的依赖边核对，不能取搜索结果中的最大版本。

## 桌面端：编译、系统库与交付

- **Rust 工具链**：`rust-toolchain.toml` 指定 `1.100` 通道、`minimal` 配置和 `rustfmt`（格式化）、`clippy`（静态检查）。Rust 2024 是语言版次，不是编译器版本。Cargo 负责解析和构建；工作空间禁止不安全代码，限制 `unwrap` 和 `expect`，发布构建使用 Thin LTO（轻量链接时优化）并移除调试信息。
- **Dioxus CLI（命令行工具）**：发布流程指定 `dioxus-cli 0.7.10`，命令为 `dx`。它与界面库同版但单独安装，不由应用的 `Cargo.lock` 安装。`packages/desktop/Dioxus.toml` 描述打包配置，界面使用本地 `assets/main.css`、Inter 字体和图标，不从网站构建产物加载。
- **Linux 系统库**：GTK 3 提供窗口，WebKitGTK 4.1 和 JavaScriptCoreGTK 4.1 提供网页视图与脚本执行，Ayatana AppIndicator 3 提供托盘集成。构建还涉及 C/C++ 工具、`pkg-config`、librsvg 和 libxdo。发行版决定补丁版本；不能用 Rust 绑定的 `2.0.1` 代替系统 ABI 4.1。见 [Linux 开发环境](/docs/development/linux)。
- **Windows 系统组件**：MSVC 和 Windows SDK 负责原生链接，Microsoft Edge WebView2 Runtime 负责界面。打包设置 `webview_install_mode = "Skip"`，安装包不会代装运行时。见 [Windows 开发环境](/docs/development/windows)。
- **macOS 系统组件**：使用系统 WebKit 网页视图和 Apple 原生构建工具；发布工作流分别在 `macos-15-intel` 与 `macos-15` 构建磁盘映像，不把系统 WebKit 当作 Cargo 包锁定。

GitHub Actions（持续集成与发布）由 `.github/workflows/rust.yml` 和 `release.yml` 定义。前者在 Ubuntu 24.04 做格式、编译、测试和 Clippy 检查；后者复用检查并用 `dx bundle --locked` 打包。Windows Server 2022 产出安装 EXE、MSI 和便携 EXE，Ubuntu 24.04 产出 DEB、RPM 和 AppImage，macOS 产出 DMG。Linux 打包还用到 FUSE、`patchelf` 和 SquashFS 等工具。工作流用 Python 整理产物、GitHub CLI（`gh`）创建发布草稿；这些不是桌面应用运行依赖。

## 下载与系统集成：按功能启用

`packages/download/src/managed.rs` 区分 Managed（应用托管，默认来源）和 System（系统安装）。`release.rs` 查询 GitHub Releases 的最新发布，托管版本会随安装或更新变化；系统版则取决于可执行文件路径。两者都不由 Rust 锁文件固定，测试中的样例版本也不是安装要求。

| 外部技术 | 使用条件与适配理由 |
| --- | --- |
| [yt-dlp 媒体提取器](/docs/dependencies/yt-dlp) | 由下载服务启动子进程处理媒体解析和下载，托管来源为 `yt-dlp/yt-dlp`。`download/src/bilibili/` 另有站点专用解析，不能把所有预览都归给外部进程。 |
| [FFmpeg 媒体处理与 ffprobe 探测](/docs/dependencies/ffmpeg) | `ffmpeg` 负责音视频合并等后处理，`ffprobe` 读取媒体信息。托管来源为 `FFmpeg-Builds/FFmpeg-Builds`，安装时检查配套工具，避免只找到其中一个。 |
| Node.js 脚本运行时 | `download/src/lib.rs` 的 `apply_site_args` 对 YouTube 地址传入 `--js-runtimes node`。这是下载工具的外部运行环境，不是启动 Dioxus 的前提，也不继承网站建议版本。 |
| curl 网络工具与 tar 归档工具 | `download/src/proxy.rs`、`release.rs` 和 `managed.rs` 的外部请求或解包路径会用到，版本随系统；与应用内 `reqwest` 客户端分开核对。 |
| 电源管理与通知 | `desktop/src/power.rs` 按平台调用 Linux 的 `systemd-inhibit`、`notify-send`，macOS 的 `caffeinate`、`osascript` 或 Windows PowerShell，复用系统防休眠和通知能力。 |

## 两端数据交换与在线服务

**本机直连**需要桌面端（调试版或正式版）和本机 Next-web 开发服务。Windows 使用命名管道，Linux 和 macOS 使用 Unix Domain Socket（本地域套接字），网站 `lib/monitor/socket.ts` 通过 Node.js 内置 `node:net` 连接。浏览器用 EventSource（事件流客户端）订阅 `/api/monitor/stream` 的 SSE（服务端发送事件），无需直接访问系统套接字。跨设备或生产站点请用上传共享。

**远程看板**默认关闭。站点配置 `QT_DASHBOARD_SECRET` 和指向持久化数据库的绝对路径 `QT_DASHBOARD_DB` 后，浏览器无需登录即可查看设备和生成配对码，网页移除远程设备另需 `QT_DASHBOARD_REVOKE_KEY`，桌面端配对后通过 HTTPS 上传 JSON。`app/api/dashboard/` 处理接口，`lib/monitor/remote-store.ts` 按运行时选用 `node:sqlite` 或 `bun:sqlite`。SQLite 是嵌入式数据库，版本随运行时，不是独立 npm 包或额外数据库服务。远程流用 Fetch 读取响应，应用使用统计还需单独开启。详见[仪表盘](/docs/monitor/dashboard)。

**GitHub 集成**有不同用途。网站 `lib/github/contributions.ts` 通过 GraphQL 查询贡献日历，`GITHUB_TOKEN` 只留在服务端；在线数据不可用时可回退到本地快照。桌面 `core/src/updates.rs` 通过 REST 发布接口读取 `KL-Hook/QT-Hook` 的版本，下载工具另查各自的发布仓库。在线数据没有随项目锁定的固定版本。

**未使用与容易混淆的名称**：当前桌面入口是 Dioxus Desktop，不是 Qt 或旧版 Tauri；网站没有把 `daisyui-charts` 作为直接依赖，监控组件注释中的图表示例由 ApexCharts 实现。`components/react-bits/` 是本地组件目录，不代表另装了同名包。各表所列直接依赖均有源码、样式、类型、脚本或配置用途，不能只按运行时 `import` 数量判断闲置。

## 如何复核版本与使用点

在 `Next-web` 根目录执行以下只读命令。第一组输出运行时和清单要求，第二组从 Bun 文本锁文件读取顶层包的解析记录；`bun pm ls` 可另查本地已安装情况。三者不一致时先区分清单、锁文件与安装目录。

```bash
bun --version
node --version
bun -e 'const p = await Bun.file("package.json").json(); console.table({...p.dependencies, ...p.devDependencies})'
bun -e 'const p = await Bun.file("package.json").json(); const l = Bun.JSONC.parse(await Bun.file("bun.lock").text()); for (const n of Object.keys({...p.dependencies, ...p.devDependencies})) console.log(n, l.packages[n][0])'
bun pm ls
git grep -nE 'react-apexcharts|@ui-sdk/|node:sqlite|bun:sqlite|node:net' -- app components lib
```

在 `QT-Hook` 根目录核对工具链、成员依赖和特性。`--locked` 禁止修改锁文件，`--offline` 需本机已有依赖缓存。`--target all` 包含其他平台的条件依赖，不表示当前平台会编译它们。

```bash
rustup show active-toolchain
rustc -Vv
cargo -V
rustfmt -V
cargo clippy -V
dx --version
cargo metadata --locked --offline --no-deps --format-version 1
cargo tree --locked --offline --workspace --target all --depth 1
cargo tree --locked --offline -p desktop -e features --depth 1
git grep -nE 'DX_VERSION|dx bundle|runs-on' -- .github/workflows
```

Linux 可用 `pkg-config --modversion gtk+-3.0 webkit2gtk-4.1 javascriptcoregtk-4.1` 核对开发库。系统下载工具分别运行 `yt-dlp --version`、`ffmpeg -version`、`ffprobe -version`；若依赖页选的是托管版，请用页面显示的实际路径执行，避免把终端 `PATH` 中的另一份程序当作当前版本。
