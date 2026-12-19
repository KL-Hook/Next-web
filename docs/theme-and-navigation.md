# QT-Hook 主题与导航实现

[根布局](../app/layout.tsx) 在页面路由之外挂载一个 `ThemeProvider`、一个 `ThemeBackground` 和一个 `SiteHeader`。新页面只提供正文，不再包一套页头或背景。保留「跳转到正文」和可聚焦的 `main#main`，让键盘用户能跳过导航。

## 接入页面：先确定入口在哪儿

[站点配置](../lib/site/navigation.ts) 同时控制导航、路径匹配和静态搜索项。站名 `siteName` 为 `QT-Hook`，GitHub 链接由 `defaultGithubUsername`（`KL-Hook`）生成，两者不要一起替换。

| 目标 | 修改位置 | 预期结果 |
| --- | --- | --- |
| 新增主栏目 | `primaryLinks` | 桌面导航和移动抽屉同步更新，普通栏目也进入页面搜索 |
| 只增加搜索入口 | `searchLinks` | 参考 `/login`，可补充 `keywords`，不占主导航位置 |
| 增加文档 | `docGroups` 和对应 Markdown | 目录与文档搜索同步更新；`/docs` 以「快速开始」进入文档索引，不在页面搜索重复出现 |
| 改变滚动后可收窄的路由 | `usesPill` | 只影响顶栏形状，不改变当前栏目或抽屉的判断 |

例如 `/blog/first-post` 的父栏目是 `/blog`，`/blogger` 则不是。`matchesPath` 只接受完全相等或以栏目路径加 `/` 开头的地址；首页只匹配 `/`。桌面链接精确命中用 `aria-current="page"`，子路径用 `location`。

首页保留轮播，不再从主导航生成栏目卡片。`/dashboard` 进入「我的设备」，`/dashboard/<deviceId>` 仍属仪表盘栏目。仅本机套接字直连限开发环境；远程设备走默认关闭的独立认证接口，不能用导航可见性判断权限。详见[监控说明](technical/monitor.md)。

## 顶栏：滚动和空间分别判断

[SiteHeader](../components/layout/site-header.tsx) 的两个状态可以同时成立。窄屏不一定是药丸形，药丸形也不一定要打开移动菜单。

- **滚动状态 `data-pill`**：仅当 `scrollY > 24` 且路径是首页、博客、关于页或后两者的子路径时收窄。文档、仪表盘和登录页保持通栏。[站点样式](../app/styles/site.css) 为外壳保留 `4.025rem` 高度，药丸高 `3.45rem`、最大宽 `73.6rem`，变形不应推移正文。
- **空间状态 `data-compact`**：`ResizeObserver` 观察容器和四个测量槽。所需宽度为品牌、主导航、搜索与主题、GitHub 与登录的宽度之和加三段间距；可用宽度要扣除左右内边距。放不下才切紧凑态。桌面导航及操作区移出排版并设为 `inert`，内部仍须可测量，不要用 `display: none` 让测量值归零。空间恢复时自动关闭抽屉。

[顶栏样式](../app/styles/header.css) 在窄屏或药丸态将搜索收为图标。低于 `22.5rem` 时隐藏品牌字样，保留有可访问名称的首页图标。图标与 [SignalType 字样](../components/layout/site-brand-text.tsx) 都链接首页，点击字样或聚焦后按 Enter 可重播动效。品牌与 GitHub 用仓库 SVG，通用操作图标用 Lucide。

右侧抽屉使用 UI SDK Dialog 管理模态与焦点。保留不透明侧栏底色、带边框的导航链接和当前项高亮；底部先 GitHub、后登录，两项全宽。抽屉打开时阻止搜索快捷键，避免两个模态层争抢焦点。

## 搜索：焦点留在输入框

[SearchDialog](../components/layout/site-dialogs.tsx) 将博客、文档、页面按此顺序合并。点击搜索或按 `Ctrl+K` / `⌘K` 后输入框获得焦点。快捷键忽略输入法组合、重复按键、已被处理的事件和额外的 Alt 或 Shift 修饰键。

1. 切换「全部 / 博客 / 文档 / 页面」会重置选中项并让输入框重新获得焦点。按[匹配规则](../lib/site/search.ts)，查询按空白拆分、忽略大小写，每个词都必须出现在类型、名称、路径或关键词组成的文本中。例如「开发环境 windows」应命中 `/docs/development/windows`。
2. 输入框是 `combobox`，以 `aria-activedescendant` 指向 `listbox` 中的当前结果。↑ / ↓ 循环选择，Enter 打开，输入法组词时不抢键。结果链接设有 `tabIndex={-1}`，不要用 Tab 逐条遍历；Tab 用于其他控件。正常站内跳转或 Esc 关闭后清空查询，恢复「全部」。
3. 文档与页面无需等待网络。首次打开或上次成功已满 60 秒时才请求博客索引；保持弹窗打开不会定时轮询。关闭会中止在途请求。首次失败仍可搜静态条目，刷新失败保留旧博客；在「全部」或「博客」范围可见失败提示和重试按钮。接口与缓存边界见[内容管线](technical/content-pipeline.md)。

## 主题与背景的生命周期

[主题提供器](../components/theme-provider.tsx) 用 `next-themes` 控制根元素的 class。首次访问跟随系统，手动选择会持久化；清除浏览器保存的主题偏好并刷新后重新跟随系统。[反转按钮](../components/layout/theme-controls.tsx) 在水合完成且 `resolvedTheme` 可用前保持同宽禁用态。图标表示下一步：月亮切深色，太阳切浅色。

[背景组件](../components/layout/theme-background.tsx) 固定在正文下方，不拦截指针，且对辅助技术隐藏。仅在主题确定且未要求减少动态效果时加载当前画布。画布以主题而非路径为键，同主题软导航应复用节点。

| 状态 | 显示与降级 |
| --- | --- |
| 浅色 | `GhostFibers` 默认 3 层、72 线束；进入 `/blog/<slug>` 后通过 `data-reading` 将纤维不透明度降至 25% |
| 深色 | `Particles` 使用 300 个粒子并连线；两套背景都关闭鼠标跟随和点击特效 |
| 减少动态效果 | 不挂载背景画布，品牌字样避免闪烁，轮播保留静态展示 |
| WebGL 2 不可用、初始化失败或上下文丢失 | 以静态主题底色保证可读，导航与正文不依赖画布 |

沿用 [UI SDK Rhea 配置](../components.json) 和 Tailwind CSS v4 语义变量。正文透明，卡片使用有边框的半透明表面。改动时保持 [globals.css](../app/globals.css) 的导入顺序，颜色、顶栏和弹层分别在 `app/styles/` 的 `theme.css`、`header.css`、`overlays.css` 维护。

## 更新 React Bits 组件

[Particles](https://reactbits.dev/backgrounds/particles) 和 [GhostFibers](https://reactbits.dev/backgrounds/ghost-fibers) 采用公开注册表 `-TS-TW` 源码。升级时对比 `components/react-bits/` 下的本地修改，保留在 effect 内更新 `settingsRef` 的处理和静态降级。

[SignalType](https://pro.reactbits.dev/docs/components/signal-type) 与 [Prism Carousel](https://pro.reactbits.dev/docs/components/prism-carousel) 使用授权注册表。常规开发无需重装。持有许可证且确需更新时，仅在当前终端配置 `REACTBITS_LICENSE_KEY`，按需执行其中一条；不要把密钥写进配置、提交到仓库或传给浏览器。

```bash
bun x shadcn@latest add @reactbits-starter/signal-type-tw
bun x shadcn@latest add @reactbits-starter/prism-carousel-tw
```

[Next 配置](../next.config.ts) 在启动或构建时检查源码并设置 Turbopack 别名。缺少 SignalType 时回退到本地字样，缺少 Prism Carousel 时空容器收起。替换源码后重启开发服务。仅换图时把文件放入 `public/images/home/carousel/`，在[轮播数据](../app/_components/home-carousel-items.ts) 中按显示顺序维护 `/images/home/carousel/...`、`alt`、标题和副标题；展示参数见[首页轮播](../app/_components/home-carousel.tsx)。

## 回归检查

- 用 `bun run dev` 预览，在 320、390、430、640、1024、1440 px 和放大字号下检查焦点顺序、间距和抽屉滚动。开抽屉后扩宽，确认自动关闭，隐藏链接不再获得焦点。
- 在可滚动的博客详情对比 24 px 与 25 px，再进入文档确认恢复通栏。用开发者工具比较同主题跳转前后的 `.site-background` 和画布节点。
- 用上面的 Windows 示例验证键盘选中、跳转和高亮，再验证空结果、Esc、移动搜索入口。阻断博客索引请求，分别检查首次失败和缓存过期后的重试。
- 检查系统明暗切换、手动选择后刷新、清除偏好、减少动态效果和禁用 WebGL 后的可读性。改动实现后运行 `bun run check`；涉及别名、路由或构建时另跑 `bun run build`，再用 `bun run start` 预览。
