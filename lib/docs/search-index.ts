import "server-only"

import type { Root, RootContent } from "hast"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import rehypeSlug from "rehype-slug"
import remarkRehype from "remark-rehype"

import { createMarkdownProcessor } from "@/lib/markdown/source"
import type { SearchEntry, SearchSection } from "@/lib/site/search"
import { docFiles, docPages } from "@/lib/site/navigation"

const root = resolve("content/docs")

function nodeText(node: Root | RootContent): string {
  if (node.type === "text") return node.value
  if (node.type === "element" && node.tagName === "img")
    return typeof node.properties.alt === "string" ? node.properties.alt : ""
  if (node.type === "element" && node.tagName === "br") return " "
  if ("children" in node) return node.children.map(nodeText).join("")
  return ""
}

async function readSections(path: string): Promise<SearchSection[]> {
  const source = (
    await readFile(/* turbopackIgnore: true */ path, "utf8")
  ).replace(/\r\n/g, "\n")
  return parseSearchSections(source)
}

export async function parseSearchSections(
  source: string
): Promise<SearchSection[]> {
  const processor = createMarkdownProcessor()
    .use(remarkRehype)
    .use(rehypeSlug, { prefix: "section-" })
  const tree = (await processor.run(processor.parse(source))) as Root
  const sections: SearchSection[] = []
  let current: SearchSection = { id: "", label: "", text: "" }
  const flush = () => {
    const text = current.text.replace(/\s+/g, " ").trim()
    if (current.label || text) sections.push({ ...current, text })
  }
  for (const child of tree.children) {
    if (
      child.type === "element" &&
      /^h[1-6]$/.test(child.tagName) &&
      typeof child.properties.id === "string"
    ) {
      flush()
      current = {
        id: child.properties.id,
        label: nodeText(child).replace(/\s+/g, " ").trim(),
        text: "",
      }
    } else {
      current.text += ` ${nodeText(child)}`
    }
  }
  flush()
  return sections
}

export async function getDocSearchEntries(): Promise<SearchEntry[]> {
  const sources = [
    {
      href: docPages.index.href,
      label: docPages.index.label,
      id: "index",
      keywords: "文档 首页 快速开始 使用手册",
    },
    ...docFiles.map((page) => ({
      href: page.href,
      label: page.label,
      id: `${page.folder}/${page.slug}`,
      keywords: page.keywords,
    })),
  ]
  const entries = await Promise.all(
    sources.map(async (source): Promise<SearchEntry | null> => {
      try {
        const sections = await readSections(resolve(root, `${source.id}.md`))
        return {
          href: source.href,
          label: source.label,
          keywords: source.keywords,
          sections,
        }
      } catch {
        return null
      }
    })
  )
  return entries.filter((entry): entry is SearchEntry => entry !== null)
}
