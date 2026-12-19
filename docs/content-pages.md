# QT-Hook 内容发布指南

从 `Next-web/` 根目录操作。**站内文档写在 `content/docs/`，仓库的 `docs/` 只存放维护说明。** 先按读者看到的地址选文件：

| 页面 | 修改位置 | 生产环境何时可见 |
| --- | --- | --- |
| `/docs` 快速开始 | [入口正文](../content/docs/index.md) | 重新构建并发布 |
| `/docs/monitor/dashboard` | [Web 仪表盘正文](../content/docs/monitor/dashboard.md) | 重新构建并发布；新增或改名还要登记路径 |
| `/blog/<slug>` | `content/blog/` 下的文章 | 运行实例读到新文件后的下一次请求；只读部署需发布新版本 |
| `/about` | [个人资料与页面布局](../app/about/page.tsx)、服务端环境变量或贡献快照 | 页面代码随版本发布；在线数据按小时重新验证 |

## 新增一篇站内文档

以在「开发环境」下增加「macOS」为例：

1. 新建 `content/docs/development/macos.md`，用 `# macOS` 写页标题，随后用 `##` 分节。文档直接读取 Markdown，不使用博客的 YAML 头。
2. 在 [navigation.ts](../lib/site/navigation.ts) 的 `docGroups` 中找到 `folder: "development"`，将原来的 `files` 扩充为下例，保留已有条目。文件名不写 `.md`，值是目录和搜索显示的名称。

   ```ts
   files: { windows: "Windows", linux: "Linux", macos: "macOS" },
   ```

3. 运行 `bun run dev`，直达 `/docs/development/macos`，再从左侧目录和站内搜索分别进入。检查面包屑、章节锚点与滚动高亮。宽度低于 `50rem` 时目录默认收起，展开后仍应能选页；切换专注模式后其他段落应保持可读。
4. 发布前执行 `bun run build`。仅放文件不会生成可访问的页面；反过来，只登记而缺少对应文件会导致读文件失败。改名或删除时同步更新登记项和指向旧地址的链接。

## 发布一篇带图博客

没有随文图片时可直接写 `content/blog/first-post.md`。需要配图时改用下面的目录结构，两种写法都对应 `/blog/first-post`，**不要同时保留**。名称以 Unicode 字母或数字开头，后续只能用字母、数字或连字符，不能用空格或下划线。

```text
content/blog/first-post/index.md
content/blog/first-post/images/preview.webp
public/blog/covers/first-post.webp
```

把下面的示例写入 `index.md`，换成实际图片和发布日期。没有封面时删掉 `cover` 即可。

````markdown
---
title: 第一次预览站点
summary: 启动本地服务，检查文档入口和预览效果。
publishedAt: '2026-04-19'
category: Next.js
tags: [Markdown, TypeScript]
cover: /blog/covers/first-post.webp
icon: NextJS_Icon
featured: false
---

[跳到预览](#preview)

## Preview

![本地预览中的文档入口](./images/preview.webp)

> [!TIP]
> 修改正文后刷新详情页。

```tsx title="app/page.tsx" {1,3-4}
export default function Page() {
  return (
    <main>预览</main>
  )
}
```
````

- **标题与日期**：所有字段均可省略。没有 `title` 就取正文第一个顶层一级标题，再没有则用文件名或目录名。与页面标题相同的首个一级标题不会重复显示。日期必须是实际存在的 `YYYY-MM-DD`，否则按文件修改时间的 UTC 日期显示。建议显式填写，避免复制文件后排序改变。
- **列表与搜索**：自动摘要取正文前 90 个字符，摘要和阅读时长都跳过代码块。分类默认「未分类」；标签写成数组。多选标签时文章必须全部匹配。`featured: true` 在新旧两种排序下都置顶。站内搜索可查标题、路径、分类和标签，不检索正文。
- **图片**：封面从 `public/blog/` 引用，路径不带 `public`。加载失败时依次尝试图标名、分类、标签对应的图标，最后显示标题前两个字符。正文的 `./images/...` 只适用于目录文章，支持 PNG、JPG/JPEG、WebP、AVIF、GIF，不支持 SVG、跨目录引用或查询参数。单独成段的图片会把替代文本显示为图注。
- **排版**：博客和文档都支持 GFM 表格、脚注、提示块和代码复制。围栏中的行号从 1 开始，未知语言显示纯文本。`.mdx` 博客也只按 Markdown 读取，不执行 JSX、导入或原始 HTML。

### 更新、撤下与验收

运行时可写的部署应让各实例读取同一份 `content/blog/`。先写临时文件，再原子替换正式文件。撤下文章时移走单文件或目录入口，检查详情和随文图片均返回 404。**不要把草稿、私密图片或密钥放进发布目录**，YAML 写错也不会阻止文章上线。

不可变部署要随新版本发布 `content/blog/` 和 `public/blog/`；使用 standalone 时还要复制 `public/` 和 `.next/static/`。不要把运行时更新文章和新增静态封面当成同一件事。

1. 刷新 `/blog`，用分类和标签筛选，直达详情并检查目录、图注、脚注、代码复制及明暗配色。
2. 打开 `/api/blog-search`，确认有 `/blog/first-post`。如果接口已更新而 `Ctrl/⌘ + K` 仍显示旧标题，等上次成功加载满 60 秒后关闭再打开，或刷新整页。刷新失败时可点「重试」。
3. 若列表和接口都为空，先检查运行目录是否包含 `content/blog/`；若只有图片失败，先排除同名单文件，再检查图片大小写、格式和相对路径。需要自动验证增删改时，见[内容管线与本地检查](technical/content-pipeline.md)。

## 维护关于页贡献日历

站名是 `QT-Hook`，默认 GitHub 用户是 `KL-Hook`。修改贡献来源时只需在服务端配置 `GITHUB_USERNAME`。在线查询使用 `GITHUB_TOKEN` 或 `GITHUB_TOKENS`，多个令牌以空白、逗号或分号分隔。只在本地 `.env.local` 或部署环境中配置，不提交文件、不向浏览器传递令牌。

无法访问 GitHub 时，可提供已核实的 `data/github-contributions.json`：`total` 是贡献总数，`days` 是非空数组，每项包含 `date`（`YYYY-MM-DD`）、`count`（非负整数）、`level`（整数 0–4）。按日期从早到晚逐日排列，零贡献日和闰日都不能跳过。可选 `updatedAt` 用于显示快照日期。

打开 `/about`，确认在线数据、标有「快照」的数据或暂无数据提示与实际来源一致。不要为填满日历编造统计。窄屏应能查看最近日期，用方向键、Home 和 End 检查日期提示；开启减少动态效果后，标题和技术栈链接仍应可读可用。
