import { expect, test } from "bun:test"

import { matchesSearch } from "../lib/site/search"

const article = {
  label: "QT-Hook 的主题与动态背景",
  href: "/blog/site-theme",
  keywords: "Next.js React Bits WebGL Tailwind CSS",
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
