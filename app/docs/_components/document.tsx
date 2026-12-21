import { readFile } from "node:fs/promises"
import { resolve } from "node:path"

import { Reader } from "./reader"
import { renderMarkdown } from "@/lib/markdown/render"
import { docPages } from "@/lib/site/navigation"

type DocumentProps =
  | { id: keyof typeof docPages }
  | {
      page: {
        href: string
        label: string
        folder: string
        slug: string
        section: string
        group: string
      }
    }

export async function Document(props: DocumentProps) {
  const { href, label } = "id" in props ? docPages[props.id] : props.page
  const id =
    "id" in props ? props.id : `${props.page.folder}/${props.page.slug}`
  const section = "id" in props ? "使用手册" : props.page.section
  const group = "id" in props ? "开始" : props.page.group
  const source = await readFile(resolve("content/docs", `${id}.md`), "utf8")
  const { content } = await renderMarkdown(source, { sections: true })
  return (
    <Reader
      key={href}
      title={label}
      href={href}
      section={section}
      group={group}
    >
      {content}
    </Reader>
  )
}
