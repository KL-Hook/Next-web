---
title: 用 Markdown 发布站点内容
summary: 从一份 Markdown 开始，把同一篇文章同步到列表、阅读页和站内搜索。
publishedAt: '2026-12-12'
category: 工程实践
tags: [Markdown, Bun]
---

## 选择内容组织方式

普通文章我直接写在 `content/blog/my-post.md`。配图多的时候，我会改用 `content/blog/my-post/index.md`。两种写法对应的地址都是 `/blog/my-post`，同一篇只留一份。

| 文件 | 用途 |
| --- | --- |
| `index.md` | 正文和可选元数据 |
| `images/` | 与正文一起发布的图片，例如在正文里写 `![窗口截图](./images/window.png)` |

## 更新与验证

在 `Next-web` 根目录启动开发服务：

```bash
bun run dev
```

本地增删或修改文章都不用重启。保存后我会刷新[博客列表](/blog)，打开文章确认标题、日期和图片，再用 `Ctrl / ⌘ + K` 查标题、路径、分类或标签。站内搜索不查正文。

如果列表已经更新，搜索却还是旧标题，我会先看 [博客搜索接口](/api/blog-search)。弹层会缓存索引 60 秒，马上关掉再打开不一定能拿到新数据。等缓存过期后再打开，或刷新页面再查。

要验证新增、改写和删除的完整流程，在同一目录另开一个终端运行下面的命令，端口跟着开发服务改。脚本会临时写入测试文章，只能对这份工作目录的本地服务运行。

```bash
bun run test:content http://localhost:3000
```

## 部署

运行中的站点能读到持久化内容目录里的改动。使用不可变部署时，文章和图片要随新构建一起发布。站内文档则另有目录：新增 `content/docs/` 下的页面还要在 `lib/site/navigation.ts` 登记并重新构建。
