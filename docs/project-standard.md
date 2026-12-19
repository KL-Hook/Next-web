# 项目开发规范

本站显示名称是 **QT-Hook**，`KL-Hook` 是默认 GitHub 用户名。修改作者、站名或仓库链接时，先看[导航配置](../lib/site/navigation.ts)，不要全局替换。

## 本地环境

项目使用 Bun 管理依赖和运行脚本。建议使用 Node.js 24，兼顾当前 Next.js、ESLint 和私有看板使用的 SQLite 接口。团队和 CI 应使用相同的运行时版本。开始前在仓库根目录执行：

```bash
bun --version
node --version
git status --short
bun install --frozen-lockfile
bun run dev
```

锁文件与依赖声明不一致时，先核对 [package.json](../package.json) 和 [bun.lock](../bun.lock) 的差异。只有明确调整依赖时才更新锁文件。涉及路由、缓存或服务端渲染时，先查当前安装版本的 `node_modules/next/dist/docs/` 和 [AGENTS.md](../AGENTS.md)。

## 代码放在哪里

| 改动 | 位置与约束 |
| --- | --- |
| 新增页面 | 在 `app/` 下建路由。页面私有组件放到同级 `_components/`，不要先做全局封装。 |
| 多页交互 | 复用 `components/` 下的组件；通用 React Hook 放进 `hooks/`。 |
| 数据读取与校验 | 使用 `lib/`。服务端组件可以直接调用服务端函数；浏览器或外部程序需要 HTTP 时再增加 `route.ts`。 |
| 静态文件 | 可直接公开的文件放 `public/`；文章配图按[内容规范](content-pages.md)随文章维护。 |
| 文档 | 用户能在网站阅读的内容写入 `content/docs/`，仓库维护说明写入 `docs/`。 |

沿用 Next.js 约定的 `page.tsx`、`layout.tsx`、`route.ts` 等文件名。其他新文件用 `kebab-case`，组件名用 `PascalCase`，Hook 以 `use` 开头。相邻模块用相对路径，跨目录引用用 `@/`。保持 TypeScript 严格模式和[格式配置](../.prettierrc)。

## 服务端与浏览器的分工

页面和布局默认是服务端组件。把事件、浏览器 API 和交互状态留在最小的客户端组件中，跨边界只传递界面所需的可序列化值。比如贡献图可以接收日期和计数，不应接收读取 GitHub 的令牌。

- 文件内容、路由参数和外部响应都要在使用前校验。未知结构先按 `unknown` 处理。
- 对有权限要求的读写在服务端逐次授权，不能把隐藏按钮当成权限判断。
- 新增配置时记录用途、生效阶段、默认行为和缺失后的表现。私密值只放本地 `.env.local` 或部署环境，不能写入 `NEXT_PUBLIC_`、日志和示例。
- 需要缓存时说明缓存键、容量、失效条件和失败后的重试行为。共享 Markdown 语法树不得原地改写。

## 界面与可访问性

优先复用 [UI 组件](../components/ui/) 的尺寸和样式变体。引入新组件前核对 [components.json](../components.json) 与本地定制，避免生成代码覆盖现有实现。颜色使用语义变量，条件类名使用 `cn`，按[主题与导航约定](theme-and-navigation.md)维护样式顺序。

通用操作图标从 Lucide 按需导入；自定义、品牌和系统 SVG 集中放在 [图标模块](../components/icons/index.tsx)，使用 `currentColor` 跟随主题。

纯图标按钮提供可访问名称；装饰图标不参与朗读。表单控件关联标签和错误说明。检查键盘焦点、明暗主题、减少动画偏好，以及 320、390、430 像素宽度下的菜单和长文本。

## 提交前

1. 根据[验证清单](technical/operations.md)选择检查。文档改动检查相对链接和 `git diff --check`；业务代码运行 `bun run check`。
2. 改变启动步骤、配置或跨模块协议时，同步修改对应入口和技术说明。涉及迁移的变更需说明兼容范围及如何回退。
3. 用 `git diff --stat` 和 `git diff --cached` 核对范围，排除本机配置、构建产物和无关格式化。每次提交描述一个可验证的结果，并注明未验证的平台或环境。
