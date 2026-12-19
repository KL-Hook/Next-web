# 内容管线：从源文件到页面与搜索

本文面向维护读取、缓存和渲染逻辑的开发者。发布步骤见[内容发布指南](../content-pages.md)，弹窗交互见[主题与导航实现](../theme-and-navigation.md)。

## 先判断是哪条读取路径

| 入口 | 数据来源与处理 | 更新边界 |
| --- | --- | --- |
| `/docs`、`/docs/<folder>/<slug>` | 导航登记表 → `.md` → 分节渲染 → `Reader` | 生产页面在构建期生成，修改正文或登记表后重新构建 |
| `/blog` | `getBlogMetadata()` → 卡片元数据 → 客户端筛选排序 | 动态请求扫描文件系统，不把所有文章正文传给列表 |
| `/blog/<slug>` | `getBlogPost(slug)` → 元数据、正文与 `bundled` 标志 → Markdown | 动态请求；非法或不存在的 slug 返回 `null`，页面走 404 |
| `/api/blog-search` | `getBlogSearchEntries()` → `{ href, label, keywords }[]` | 接口不缓存；弹窗独立复用成功结果 60 秒 |
| `/blog-assets/<slug>/...` | `blogAsset` 单独校验入口和目标图片 | 根据当前文件返回图片或 404，不依赖上一次扫描结果 |
| `/about` | GitHub GraphQL → 本地快照 → 空状态 | 在线请求设置一小时重新验证；贡献卡片有独立 Suspense 边界 |

### 文档路由不是目录扫描

[导航配置](../../lib/site/navigation.ts) 把 `docGroups` 中的 `files` 转成页面对象，展开得到 `docFiles`。`docPages.index` 单独对应 `/docs`，与 `docFiles` 合并为 `docLinks`。例如 `monitor` 组的 `dashboard` 对应 `/docs/monitor/dashboard`，标题取登记值「Web 仪表盘」，而非正文 H1。

[分类路由](../../app/docs/%5Bfolder%5D/%5Bslug%5D/page.tsx) 用 `generateStaticParams` 枚举 `docFiles`，生成元数据和页面时都按 `folder + slug` 查表，未登记则 `notFound()`。[Document](../../app/docs/_components/document.tsx) 只按登记结果读取 `content/docs/index.md` 或 `content/docs/<folder>/<slug>.md`，直接传给 `renderMarkdown`。缺失已登记文件是读取错误，不等同于未登记路由。

## 博客扫描、失效与并发

[posts.ts](../../lib/blog/posts.ts) 仅在服务端运行。列表、详情和搜索接口均声明 `force-dynamic`。动态请求要重新检查目录，不等于每次都读完全部正文。

1. `blogSources` 解析 `content/blog` 的真实路径，只枚举根目录普通文件和一级目录。slug 必须匹配 `/^[\p{L}\p{N}][\p{L}\p{N}-]*$/u`。同名优先级为 `<slug>.md` → `<slug>.mdx` → `<slug>/index.md` → `<slug>/index.mdx`。后两者才是目录文章。
2. `inspectSources` 通过 `realpath` 和 `relative` 检查目标严格位于内容根目录内，再用 bigint `stat` 确认普通文件。根目录缺失得到空索引；扫描或读取期间遇到 `ENOENT` 跳过消失的条目，其他文件系统错误不一律当作空内容。
3. 版本键按 `path、dev、ino、size、mtimeNs、ctimeNs` 顺序用 NUL 分隔。它不是内容哈希。即使新旧文件大小相同、写入者恢复了修改时间，原子替换仍可通过 inode 或状态变更时间被识别。不能简化成只比较 `mtime`。
4. `scanBlogIndex` 复用未变化的元数据，仅为新增或变化的条目解析正文。完成后以本轮可用条目替换旧表，按发布日期降序、同日 slug 升序返回。列表组件另行处理精选优先和日期方向；搜索索引不按精选重排。

| 共享范围 | 键及容量 | 何时释放或重算 |
| --- | --- | --- |
| React `cache()` | `getBlogIndex`、`getBlogPost`、`readPost` 在同一服务端渲染请求内复用 | 不作为跨请求的文件快照 |
| 模块变量 `scanning` | 同时只共享一个在途扫描 Promise | 成功或失败都在 `finally` 清空，后续非重叠请求重新扫描 |
| `metadataCache` | slug → 源信息和元数据，规模随当前文章数变化 | 版本键和 `bundled` 都一致才复用；删除项随重建消失 |
| `parsedPosts` | 版本键 → 正文与 YAML 数据的 Promise，最多 64 项 | 详情命中可避免再次读文件；逐出后按需重读 |
| `cachedTrees` | `JSON.stringify([articleTitle, source])` → HAST Promise，最多 24 项 | 标题或正文改变时重建；资源前缀和分节选项留到克隆后处理 |

后两项使用 [boundedCache](../../lib/markdown/source.ts)：命中后删除再插入以刷新最近使用顺序，超限逐出最旧项。Promise 拒绝时仅当键仍指向该 Promise 才删除，既允许下次重试，也避免旧失败误删新值。

### 从 YAML 到列表字段

`parsePost` 统一 CRLF 为 LF，只识别文件开头以独立 `---` 行包围的头部。匹配成功就先分离正文，再用 `yaml.parse`（`maxAliasCount: 0`）读取对象。解析失败或结果不是非数组对象时仍发布正文，元数据按空对象处理；没有闭合分隔符则整篇作为 Markdown。`.mdx` 不进入 JSX 编译器。

- `describeMarkdown` 从语法树根节点找第一个一级标题，支持 Setext 写法。`title` 优先取非空声明，再取该标题的纯文本，最后回退到 slug。未声明标题时从摘要中去掉用作标题的 H1；已声明时仅去掉折叠空白后相同的首个 H1。代码示例里的 `#` 不是标题。
- `summary` 默认取规范化正文的前 90 个 Unicode 码点。正文包括行内代码和图片替代文本，不包括围栏代码。阅读分钟数为 `max(1, ceil(CJK 字符数 / 400 + 其余词数 / 220))`，汉字、平假名、片假名和韩文按字符计，其余连续字母或数字按词计。
- `publishedAt` 经 [ISO 日期校验](../../lib/iso-date.ts)，非法值如 `2026-02-30` 回退到 `mtime.toISOString()` 的日期部分。分类默认「未分类」，标签仅接受数组，字符串去空白、去空项并去重。只有布尔值 `true` 才启用 `featured`。
- `icon` 取非空字符串。`cover` 要求 `/blog/` 前缀，子目录用 ASCII 字母、数字、下划线或连字符，文件名还可含点；扩展名允许 PNG、JPG/JPEG、WebP、AVIF、GIF、SVG。封面与随文资源不共用白名单。

## Markdown 渲染与隔离

[renderMarkdown](../../lib/markdown/render.tsx) 返回 `{ headings, content }`。处理顺序为 `remark-parse + remark-gfm` 生成 mdast，`remark-rehype` 把语言和围栏参数带到 HAST，`rehype-slug` 生成 `section-` 前缀的标题 ID，最后用 `toJsxRuntime` 输出 React 节点。不执行原始 HTML。

**缓存的是改写前的 HAST，不是最终页面。** 传入 `articleTitle` 时，解析阶段移除与文章标题相同的首个顶层 H1，其余顶层 H1 降为 H2，因此标题必须进缓存键。取树后先 `structuredClone` 再遍历，不能在共享树上替换代码块或图片。例如两篇同名同正文的目录文章都引用 `./images/a.png`，输出必须分别指向各自的 slug。

- **目录与分节**：收集标题的 `id`、`label`、`depth`。`sections: true` 时按顶层标题拆成带 `data-reading-section` 的 `section`，供[阅读器](../../app/docs/_components/reader.tsx)跟踪。仅当首个标题前有节点时才输出 `intro`，不能假定第一节固定为 `intro`。
- **链接**：`safeUrl` 拒绝空值、控制字符、内部空格、反斜杠和 `//` 开头的地址。显式协议仅允许 HTTP、HTTPS、mailto。根相对链接用 `next/link`，HTTP(S) 新窗口链接带 `noopener noreferrer`，无效链接保留文本。`#preview` 仅在原 ID 不存在且 `section-preview` 存在时补前缀；`#article-top` 等非标题目标和脚注引用、回链保持原样。
- **排版**：仅含单图的段落变成 `figure`，非空 alt 生成图注；表格包入 `.markdown-table` 以便横向滚动。引用开头的 `[!NOTE]`、`[!TIP]`、`[!IMPORTANT]`、`[!WARNING]`、`[!CAUTION]` 分别生成说明、提示、重要、警告、注意标签。
- **代码**：[CodeBlock](../../components/ui/code-block.tsx) 提供行号和原文复制，`tsx title="demo.tsx" {1,3-5}` 指定标题与行范围。`diff` 行首 `+`、`-` 的增删样式优先于范围高亮。未知语言或高亮异常回退到原文。

[高亮器](../../lib/markdown/highlighter.tsx) 使用 Shiki Core 与 JavaScript 正则引擎，不依赖 WASM。首次用到时加载 bash、css、diff、html、javascript、json、jsx、markdown、rust、toml、dockerfile、nginx、python、sql、tsx、typescript、yaml 中的对应语法；别名包括 `js/md/py/rs/docker/sh/shell/shellscript/ts/yml/zsh`，`ansi` 单独逐行处理。`github-light` 与 `github-dark` 同时生成 token 样式，`defaultColor: false`，主题切换只需切换 CSS 变量。

### 图片经过两次检查

1. 渲染阶段只给目录文章传 `/blog-assets/<编码后的 slug>` 作为 `assetBase`。`./` 图片必须有此前缀，路径段不得为空、为 `.` 或 `..`、带查询或片段标记；逐段编码后拼接。最终只保留站内根路径或 HTTP(S) 图片，设置懒加载。
2. 请求阶段不能信任渲染器。`blogAsset` 再验 slug、路径段和位图扩展名，拒绝分隔符、控制字符、同名单文件或缺失入口。文章目录必须在内容根内，入口和图片的真实路径都必须在该文章目录内。仅发送普通文件，不发送 SVG、Markdown 或指向外部的符号链接。[资源路由](../../app/blog-assets/%5Bslug%5D/%5B...asset%5D/route.ts) 成功时设置对应 MIME、`nosniff` 和 `Cache-Control: no-cache`，失败返回 404。

## 搜索与贡献数据的独立更新周期

[博客搜索接口](../../app/api/blog-search/route.ts) 返回 `href`、作为 `label` 的标题及由分类和标签拼成的 `keywords`，不含全文。响应 `Cache-Control: no-store`，首页 HTML 不嵌入文章索引。客户端打开弹窗才检查有效期，成功后 60 秒内复用；过期后重新打开才刷新。排查旧结果先比较接口和列表，再查弹窗，不能用弹窗结果判断服务端是否重新扫描。

[贡献读取器](../../lib/github/contributions.ts) 在服务端从 `GITHUB_USERNAME` 取账户，默认 `KL-Hook`。按 `GITHUB_TOKEN`、`GITHUB_TOKENS` 顺序拆分空白、逗号和分号，去重后最多依次尝试三个令牌。整轮共享 5 秒超时，GraphQL 请求设置 `next.revalidate: 3600`。将 `contributionCalendar.weeks` 展平，`NONE` 到 `FOURTH_QUARTILE` 映射为 0–4。

在线结果不合格或不可用时读取 `data/github-contributions.json`。两种来源共用 [validateCalendar](../../lib/github/data.ts)：`total` 和 `count` 是非负安全整数，`days` 非空，日期合法且逐日连续，`level` 为 0–4 的整数。快照的 `updatedAt` 只取前十位，非法则忽略该字段，不丢弃有效日历。两种来源都失败时返回 `null`，[关于页](../../app/about/page.tsx) 显示空状态，不补造统计。

## 验证与部署

在 `Next-web/` 下按改动选择检查。单元测试覆盖标题和缓存、日期连续性及搜索匹配，不覆盖实际文件路由：

```bash
bun test ./tests/markdown-source.test.js ./tests/contribution-data.test.js ./tests/site-search.test.js
bun run check
```

修改博客、搜索接口或渲染逻辑后，在本地同一工作副本启动 `bun run dev`，另开终端执行：

```bash
bun run test:content http://127.0.0.1:3000
```

[冒烟脚本](../../scripts/check-content.sh) 会在 `content/blog/` 创建并清理临时目录，只能针对本地 `next dev` 或 `next start` 服务运行。它检查首页不泄露索引、标题去重、无效日期回退、代码高亮、片段和脚注、图片响应头与越界拒绝；随后固定修改时间替换文章，确认列表、接口与详情同步更新，最后删除入口，确认文章与图片均为 404 且索引移除条目。脚本不操作浏览器，不能替代弹窗缓存和键盘验收。

`bun run check` 不含生产构建和冒烟测试。涉及路由或部署配置时执行 `bun run build`，再用 `bun run start` 检查生产行为。[文件追踪配置](../../next.config.ts) 为 `/blog*` 和 `/api/blog-search` 包含 `content/blog/**/*`，为 `/about` 包含贡献快照。追踪只决定打包范围，不同步运行实例的文件；部署后仍需分别验证列表、详情、图片和搜索。更多路由背景见[应用架构](architecture.md)。
