import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import { unified } from "unified"

export function boundedCache<T>(limit: number) {
  const entries = new Map<string, T>()
  return (key: string, create: () => T): T => {
    if (entries.has(key)) {
      const value = entries.get(key)!
      entries.delete(key)
      entries.set(key, value)
      return value
    }
    const value = create()
    entries.set(key, value)
    if (entries.size > limit) entries.delete(entries.keys().next().value!)
    if (value instanceof Promise)
      value.catch(() => {
        if (entries.get(key) === value) entries.delete(key)
      })
    return value
  }
}

export function createMarkdownProcessor() {
  return unified().use(remarkParse).use(remarkGfm)
}

type MarkdownTree = ReturnType<
  ReturnType<typeof createMarkdownProcessor>["parse"]
>
type MarkdownNode = MarkdownTree["children"][number]

function normalizedText(text: string) {
  return text.replace(/\s+/g, " ").trim()
}

function readableText(node: MarkdownNode): string {
  switch (node.type) {
    case "text":
    case "inlineCode":
      return node.value
    case "image":
    case "imageReference":
      return node.alt ?? ""
    case "break":
      return " "
    case "blockquote":
    case "list":
    case "listItem":
    case "table":
    case "tableRow":
    case "footnoteDefinition":
      return node.children.map(readableText).join(" ")
    default:
      return "children" in node ? node.children.map(readableText).join("") : ""
  }
}

export function firstTitleIndex(tree: MarkdownTree, declaredTitle?: string) {
  const index = tree.children.findIndex(
    (node) => node.type === "heading" && node.depth === 1
  )
  if (index < 0 || !declaredTitle) return index
  const title = normalizedText(readableText(tree.children[index]))
  return title === normalizedText(declaredTitle) ? index : -1
}

export function describeMarkdown(source: string, declaredTitle?: string) {
  const tree = createMarkdownProcessor().parse(source)
  const index = firstTitleIndex(tree, declaredTitle)
  const title =
    declaredTitle ||
    (index < 0 ? "" : normalizedText(readableText(tree.children[index])))
  const text = tree.children
    .filter((_, i) => i !== index)
    .map(readableText)
    .join(" ")
  return { title, text: normalizedText(text) }
}
