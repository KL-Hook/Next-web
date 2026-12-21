import { expect, mock, test } from "bun:test"

import {
  activeSearchIndex,
  matchesSearch,
  searchEntry,
} from "../lib/site/search"

const article = {
  label: "QT-Hook 的主题与动态背景",
  href: "/blog/site-theme",
  keywords: "Next.js React Bits WebGL Tailwind CSS",
}

const doc = {
  href: "/docs/download/bilibili",
  label: "Bilibili 下载",
  keywords: "使用手册 下载 bilibili",
  sections: [
    { id: "", label: "", text: "只下载自己发布或已获授权的内容。" },
    {
      id: "section-playlist",
      label: "多分 P、合集、番剧与 UP 主空间",
      text: "在选集窗口核对标题和「当前」标记。需要更多条目时先点「加载更多」。",
    },
  ],
}

test("matches mixed-case tags and multiple terms", () => {
  expect(matchesSearch(article, "  webGL  NEXT.JS ")).toBe(true)
  expect(matchesSearch(article, "主题 WEBGL")).toBe(true)
  expect(matchesSearch(article, "webgl rust")).toBe(false)
})

test("supports empty queries and entries without keywords", () => {
  expect(matchesSearch(article, "  ")).toBe(true)
  expect(matchesSearch({ label: "文档", href: "/docs" }, "DOCS")).toBe(true)
})

test("finds body matches in a section and links to its anchor", () => {
  const match = searchEntry(doc, "选集窗口")
  expect(match).not.toBeNull()
  expect(match?.href).toBe("/docs/download/bilibili#section-playlist")
  expect(match?.sectionLabel).toBe("多分 P、合集、番剧与 UP 主空间")
  expect(match?.snippet).toContain("选集窗口")
})

test("keeps the page link for title hits and requires every term", () => {
  expect(searchEntry(doc, "bilibili")?.href).toBe("/docs/download/bilibili")
  expect(searchEntry(doc, "bilibili 选集窗口")?.href).toBe(
    "/docs/download/bilibili#section-playlist"
  )
  expect(searchEntry(doc, "选集窗口 不存在的词")).toBeNull()
  expect(searchEntry(doc, "   ")).toEqual({ href: doc.href, score: 1 })
})

test("indexes continuous Chinese across inline markup without merging paragraphs", async () => {
  mock.module("server-only", () => ({}))
  const { parseSearchSections } = await import("../lib/docs/search-index")
  const sections = await parseSearchSections(
    "## 下载**队列**设置\n\n打开**选集**[窗口](/docs)查看`当前`标记。\n\nNext **Web**"
  )
  expect(sections[0].label).toBe("下载队列设置")
  expect(sections[0].text).toBe("打开选集窗口查看当前标记。 Next Web")
  const match = searchEntry({ ...doc, sections }, "打开选集窗口")
  expect(match?.href).toBe(`${doc.href}#${sections[0].id}`)
  expect(match?.snippet).toContain("打开选集窗口")
})

test("keeps a keyboard selection when merged results move and gain anchors", () => {
  const initial = [{ pageHref: "/docs" }, { pageHref: doc.href }]
  const selectedHref = initial[1].pageHref
  const merged = [
    { pageHref: article.href, href: article.href },
    ...initial.slice(0, 1),
    { pageHref: doc.href, ...searchEntry(doc, "选集窗口") },
  ]
  const active = activeSearchIndex(merged, selectedHref)
  expect(active).toBe(2)
  expect(merged[active].href).toBe(`${doc.href}#section-playlist`)
  expect(activeSearchIndex(merged, null)).toBe(0)
  expect(activeSearchIndex(merged, "/removed")).toBe(0)
  expect(activeSearchIndex(initial, initial[0].pageHref)).toBe(0)
  expect(activeSearchIndex(merged, initial[0].pageHref)).toBe(1)
})

test("scores title matches above body-only matches", () => {
  const titleHit = searchEntry(
    { href: "/docs/download/bilibili", label: "Bilibili 下载" },
    "bilibili"
  )
  const bodyHit = searchEntry(
    { href: "/docs/download/bilibili", label: "下载队列", body: "bilibili" },
    "bilibili"
  )
  expect(titleHit?.score).toBeGreaterThan(bodyHit?.score ?? 0)
})
