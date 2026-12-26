import "server-only"

import { toJsxRuntime } from "hast-util-to-jsx-runtime"
import type { Element, Root } from "hast"
import Link from "next/link"
import { Fragment, type ReactNode } from "react"
import { jsx, jsxs } from "react/jsx-runtime"
import rehypeSlug from "rehype-slug"
import remarkRehype, { defaultHandlers } from "remark-rehype"

import { DocAgentRelay } from "@/components/docs/agent-relay-diagrams"
import { DocPipeline } from "@/components/docs/pipeline-diagrams"
import { DocTerminal } from "@/components/docs/terminal-demos"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block"
import { highlightCode } from "@/lib/markdown/highlighter"
import {
  boundedCache,
  createMarkdownProcessor,
  firstTitleIndex,
} from "@/lib/markdown/source"

export type Heading = { id: string; label: string; depth: number }

// 文档中的流程配图由可交互的 Pipeline 组件渲染，路径与组件预设一一对应。
const pipelineImages: Record<string, string> = {
  "/images/docs/diagrams/download-flow.svg": "download",
  "/images/docs/diagrams/playlist-flow.svg": "playlist",
  "/images/docs/diagrams/dashboard-flow.svg": "dashboard",
  "/images/docs/diagrams/data-boundaries.svg": "data",
}

const imageDimensions = new Map<string, readonly [number, number]>([
  ["/images/docs/overview/apps.png", [1036, 668]],
  ["/images/docs/overview/download.png", [1036, 668]],
  ["/images/docs/overview/resources.png", [1036, 668]],
  ["/images/docs/overview/tools.png", [1036, 668]],
  ["/images/docs/screenshots/bilibili-episodes.png", [920, 598]],
  ["/images/docs/screenshots/desktop-dashboard-connect.png", [920, 600]],
  ["/images/docs/screenshots/desktop-download-settings.png", [920, 598]],
  ["/images/docs/screenshots/web-dashboard.png", [441, 306]],
  ["/images/docs/screenshots/web-device-detail.png", [1326, 723]],
  ["/images/docs/screenshots/web-search.png", [1051, 703]],
])

function safeUrl(raw: string | undefined) {
  if (!raw) return null
  const url = raw.trim()
  if (!url || /[\\\u0000-\u0020\u007f]/.test(url) || url.startsWith("//"))
    return null
  if (/^[a-z][a-z\d+.-]*:/i.test(url) && !/^(https?:|mailto:)/i.test(url))
    return null
  return url
}

async function codeBlock(code: string, lang: string, meta: string) {
  const widget = (meta.trim() || code.trim()) as string
  if (lang === "pipeline") return <DocPipeline name={widget} />
  if (lang === "agent-relay") return <DocAgentRelay name={widget} />
  if (lang === "terminal-replay") return <DocTerminal name={widget} />
  const raw = code.replace(/\n$/, "")
  const plain = raw.split("\n")
  const highlighted = await highlightCode(raw, lang).catch(() => null)
  const title = /\btitle="([^"]+)"/.exec(meta)?.[1]
  const range = /\{([\d,\s-]+)\}/.exec(meta)?.[1]
  const ranges =
    range?.split(",").map((entry) => entry.trim().split("-").map(Number)) ?? []
  return (
    <CodeBlock>
      <CodeBlockHeader>
        <CodeBlockTitle>{title || lang || "代码"}</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={raw} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent lineNumbers aria-label={title || lang || "代码"}>
        {plain.map((line, index) => {
          const number = index + 1
          const variant =
            lang === "diff" && line.startsWith("+")
              ? "added"
              : lang === "diff" && line.startsWith("-")
                ? "removed"
                : ranges.some(
                      ([start, end = start]) => number >= start && number <= end
                    )
                  ? "highlighted"
                  : "default"
          return (
            <CodeBlockLine key={number} variant={variant}>
              {highlighted?.[index] ?? line}
            </CodeBlockLine>
          )
        })}
      </CodeBlockContent>
    </CodeBlock>
  )
}

function collectText(node: Root | Element): string {
  return node.children
    .map((child) =>
      child.type === "text"
        ? child.value
        : child.type === "element"
          ? collectText(child)
          : ""
    )
    .join("")
}

const cachedTrees = boundedCache<Promise<Root>>(24)

async function parseTree(source: string, articleTitle?: string) {
  const processor = createMarkdownProcessor()
    .use(remarkRehype, {
      handlers: {
        code(state, node) {
          const pre = defaultHandlers.code(state, node)
          pre.properties.codeLanguage = node.lang || ""
          pre.properties.codeMeta = node.meta || ""
          return pre
        },
      },
    })
    .use(rehypeSlug, { prefix: "section-" })
  const parsed = processor.parse(source)
  if (articleTitle !== undefined) {
    const titleIndex = firstTitleIndex(parsed, articleTitle)
    if (titleIndex >= 0) parsed.children.splice(titleIndex, 1)
    for (const node of parsed.children)
      if (node.type === "heading" && node.depth === 1) node.depth = 2
  }
  return (await processor.run(parsed)) as Root
}

export async function renderMarkdown(
  source: string,
  options: {
    articleTitle?: string
    assetBase?: string
    sections?: boolean
  } = {}
) {
  // 后续遍历会改写链接和代码块，不能直接修改共享的语法树。
  const key = JSON.stringify([options.articleTitle, source])
  const tree = structuredClone(
    await cachedTrees(key, () => parseTree(source, options.articleTitle))
  )
  const headings: Heading[] = []
  const blocks = new Map<string, ReactNode>()
  const fragmentLinks: Element[] = []
  let codeId = 0
  let taskId = 0

  async function walk(node: Root | Element) {
    await Promise.all(
      node.children.map(async (child) => {
        if (child.type !== "element") return
        if (child.tagName === "pre") {
          const id = String(codeId++)
          const lang = String(child.properties.codeLanguage || "")
          const meta = String(child.properties.codeMeta || "")
          child.properties = { dataCodeId: id }
          blocks.set(id, await codeBlock(collectText(child), lang, meta))
          return
        }
        if (
          /^h[1-6]$/.test(child.tagName) &&
          typeof child.properties.id === "string"
        )
          headings.push({
            id: child.properties.id,
            label: collectText(child),
            depth: Number(child.tagName[1]),
          })
        if (child.tagName === "a") {
          const href = safeUrl(
            typeof child.properties.href === "string"
              ? child.properties.href
              : undefined
          )
          if (!href) delete child.properties.href
          else {
            child.properties.href = href
            if (href.startsWith("#")) fragmentLinks.push(child)
          }
        }
        if (child.tagName === "input" && child.properties.type === "checkbox") {
          child.properties.name = `markdown-task-${taskId++}`
        }
        if (child.tagName === "img") {
          let src = safeUrl(
            typeof child.properties.src === "string"
              ? child.properties.src
              : undefined
          )
          if (src?.startsWith("./")) {
            const path = src.slice(2).split("/")
            src =
              options.assetBase &&
              path.every(
                (part) => part && !/^\.{1,2}$/.test(part) && !/[?#]/.test(part)
              )
                ? `${options.assetBase}/${path
                    .map((part) => {
                      try {
                        return encodeURIComponent(decodeURIComponent(part))
                      } catch {
                        return encodeURIComponent(part)
                      }
                    })
                    .join("/")}`
                : null
          }
          if (!src || !/^(\/|https?:)/i.test(src)) delete child.properties.src
          else {
            child.properties.src = src
            const size = imageDimensions.get(src)
            if (size) {
              const [width, height] = size
              Object.assign(child.properties, {
                width,
                height,
                loading: "lazy",
              })
            }
          }
        }
        if (child.tagName === "blockquote") {
          const first = child.children.find(
            (entry) => entry.type === "element" && entry.tagName === "p"
          )
          if (first?.type === "element" && first.children[0]?.type === "text") {
            const text = first.children[0]
            const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/.exec(
              text.value
            )
            if (match) {
              text.value = text.value.slice(match[0].length)
              child.properties.dataCallout = match[1].toLowerCase()
              const labels: Record<string, string> = {
                NOTE: "说明",
                TIP: "提示",
                IMPORTANT: "重要",
                WARNING: "警告",
                CAUTION: "注意",
              }
              child.children.unshift({
                type: "element",
                tagName: "strong",
                properties: {},
                children: [{ type: "text", value: labels[match[1]] }],
              })
            }
          }
        }
        if (child.tagName === "p") {
          const image = child.children.length === 1 ? child.children[0] : null
          if (image?.type === "element" && image.tagName === "img") {
            const src =
              typeof image.properties.src === "string"
                ? image.properties.src.trim()
                : ""
            const pipeline = pipelineImages[src]
            if (pipeline) {
              const id = String(codeId++)
              const caption =
                typeof image.properties.alt === "string"
                  ? image.properties.alt
                  : ""
              child.tagName = "pre"
              child.properties = { dataCodeId: id }
              blocks.set(id, <DocPipeline name={pipeline} caption={caption} />)
              return
            }
            child.tagName = "figure"
            if (
              typeof image.properties.alt === "string" &&
              image.properties.alt
            )
              child.children.push({
                type: "element",
                tagName: "figcaption",
                properties: {},
                children: [{ type: "text", value: image.properties.alt }],
              })
          }
        }
        await walk(child)
      })
    )
  }
  await walk(tree)
  const headingIds = new Set(headings.map(({ id }) => id))
  for (const link of fragmentLinks) {
    // Footnotes keep their original IDs, even if a heading has a similar name.
    if (
      "dataFootnoteRef" in link.properties ||
      "dataFootnoteBackref" in link.properties
    )
      continue
    const href = String(link.properties.href)
    let fragment = href.slice(1)
    try {
      fragment = decodeURIComponent(fragment)
    } catch {
      // Leave unmatched fragments unchanged.
    }
    if (!headingIds.has(fragment) && headingIds.has(`section-${fragment}`))
      link.properties.href = `#section-${href.slice(1)}`
  }

  const optionsJsx = {
    Fragment,
    jsx,
    jsxs,
    components: {
      a: ({ href, children, ...props }: React.ComponentProps<"a">) =>
        href?.startsWith("/") ? (
          <Link {...props} href={href}>
            {children}
          </Link>
        ) : href ? (
          <a
            {...props}
            href={href}
            {...(/^https?:/i.test(href)
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
          >
            {children}
          </a>
        ) : (
          <span>{children}</span>
        ),
      pre: (props: { "data-code-id"?: string }) => (
        <>{blocks.get(props["data-code-id"] ?? "")}</>
      ),
      table: (props: React.ComponentProps<"table">) => (
        <div className="markdown-table">
          <table {...props} />
        </div>
      ),
    },
  }
  if (!options.sections)
    return { headings, content: toJsxRuntime(tree, optionsJsx) }
  const sections: { id: string; nodes: Root["children"] }[] = []
  let section = { id: "intro", nodes: [] as Root["children"] }
  for (const child of tree.children) {
    if (
      child.type === "element" &&
      /^h[1-6]$/.test(child.tagName) &&
      typeof child.properties.id === "string"
    ) {
      if (section.nodes.length) sections.push(section)
      section = { id: child.properties.id, nodes: [] }
    }
    section.nodes.push(child)
  }
  if (section.nodes.length) sections.push(section)
  return {
    headings,
    content: sections.map(({ id, nodes }) => (
      <section key={id} data-reading-section={id}>
        {toJsxRuntime({ type: "root", children: nodes }, optionsJsx)}
      </section>
    )),
  }
}
