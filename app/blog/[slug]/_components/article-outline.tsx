"use client"

import { ChevronDown } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import type { Heading } from "@/lib/markdown/render"

export function ArticleOutline({ headings }: { headings: Heading[] }) {
  const [active, setActive] = useState("")
  const details = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const elements = headings.flatMap(({ id }) => {
      const node = document.getElementById(id)
      return node ? [node] : []
    })
    let frame = 0
    function update() {
      const scroller = document.scrollingElement ?? document.documentElement
      const top =
        Number.parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0
      const current = elements
        .filter((node) => {
          const margin =
            Number.parseFloat(getComputedStyle(node).scrollMarginTop) || 0
          return node.getBoundingClientRect().top <= top + margin + 1
        })
        .at(-1)
      setActive(current?.id ?? "")
    }
    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    schedule()
    return () => {
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
      cancelAnimationFrame(frame)
    }
  }, [headings])

  const links = (
    <>
      {headings.map(({ id, label, depth }) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={active === id ? "location" : undefined}
          className="block border-l-2 border-transparent py-0.5 pl-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground aria-current:border-foreground aria-current:font-medium aria-current:text-foreground"
          style={{ paddingInlineStart: depth > 2 ? "1.45rem" : undefined }}
        >
          {label}
        </a>
      ))}
      <a
        href="#article-top"
        className="block pt-2 pl-2.5 text-xs text-muted-foreground hover:text-foreground"
      >
        ↑ 回到顶部
      </a>
    </>
  )

  return (
    <>
      <details
        ref={details}
        className="group order-first rounded-xl border bg-card/70 p-4 lg:hidden"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold marker:content-none">
          本页目录
          <ChevronDown
            className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <nav
          aria-label="文章目录"
          className="mt-3 space-y-1"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a") && details.current) {
              details.current.open = false
            }
          }}
        >
          {links}
        </nav>
      </details>
      <aside className="hidden rounded-xl border bg-card/70 p-4 lg:sticky lg:top-(--site-scroll-offset) lg:order-last lg:block">
        <nav aria-label="文章目录" className="space-y-1">
          <p className="pb-2 text-sm font-semibold">本页目录</p>
          {links}
        </nav>
      </aside>
    </>
  )
}
