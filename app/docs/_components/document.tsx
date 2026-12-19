import { readFile } from "node:fs/promises"
import { resolve } from "node:path"

import { Reader } from "./reader"
import { renderMarkdown } from "@/lib/markdown/render"
import { docPages } from "@/lib/site/navigation"

type DocumentProps =
  | { id: keyof typeof docPages }
  | { page: { href: string; label: string; folder: string; slug: string } }

export async function Document(props: DocumentProps) {
  const { href, label } = "id" in props ? docPages[props.id] : props.page
  const id =
    "id" in props ? props.id : `${props.page.folder}/${props.page.slug}`
  const source = await readFile(resolve("content/docs", `${id}.md`), "utf8")
  const { content, headings } = await renderMarkdown(source, { sections: true })
  return (
    <Reader key={href} title={label} href={href} headings={headings}>
      {content}
    </Reader>
  )
}
