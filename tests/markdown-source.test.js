import { expect, test } from "bun:test"

import { boundedCache, describeMarkdown } from "../lib/markdown/source"

test("缓存保留最近使用的版本，并允许失败后重试", async () => {
  const cached = boundedCache(2)
  cached("a", () => 1)
  cached("b", () => 2)
  expect(cached("a", () => 0)).toBe(1)
  cached("c", () => 3)
  expect(cached("b", () => 4)).toBe(4)
  await expect(
    cached("d", () => Promise.reject(new Error("读取失败")))
  ).rejects.toThrow("读取失败")
  expect(await cached("d", () => Promise.resolve(5))).toBe(5)
})

test("uses a real Markdown heading for the title and ignores code blocks", () => {
  const source = [
    "~~~md",
    "# Example header",
    "~~~",
    "",
    "A **Markdown** [title][reference]",
    "================================",
    "",
    "Read about `Bun_test` and ![diagram](./diagram.png).",
    "",
    "[reference]: /docs",
  ].join("\n")
  expect(describeMarkdown(source)).toEqual({
    title: "A Markdown title",
    text: "Read about Bun_test and diagram.",
  })
})

test("keeps nonduplicate headings when the title is declared separately", () => {
  expect(describeMarkdown("# A section\n\nText.", "Article title")).toEqual({
    title: "Article title",
    text: "A section Text.",
  })
  expect(
    describeMarkdown("# **Article** title\n\nText.", "Article title")
  ).toEqual({
    title: "Article title",
    text: "Text.",
  })
})

test("leaves the title empty when there is no top-level H1", () => {
  expect(describeMarkdown("> # Quote\n\n## A section")).toEqual({
    title: "",
    text: "Quote A section",
  })
})
