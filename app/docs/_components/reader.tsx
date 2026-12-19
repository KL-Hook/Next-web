"use client"

import {
  ChevronRight,
  Focus,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react"
import Link from "next/link"
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import type { Heading } from "@/lib/markdown/render"
import { docGroups, docPages, siteName } from "@/lib/site/navigation"

const query = "(min-width: 50rem)"
function subscribe(listener: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener("change", listener)
  return () => media.removeEventListener("change", listener)
}

function useDirectoryState() {
  const [override, setOverride] = useState<{ wide: boolean; open: boolean }>()
  const [openGroup, setOpenGroup] = useState<string>()
  return { override, setOverride, openGroup, setOpenGroup }
}

const DirectoryContext = createContext<ReturnType<typeof useDirectoryState>>(
  null!
)

export function DirectoryProvider({ children }: { children: ReactNode }) {
  const directory = useDirectoryState()
  return (
    <DirectoryContext.Provider value={directory}>
      {children}
    </DirectoryContext.Provider>
  )
}

export function Reader({
  title,
  href,
  headings,
  children,
}: {
  title: string
  href: string
  headings: Heading[]
  children: ReactNode
}) {
  const wide = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
  const { override, setOverride, openGroup, setOpenGroup } =
    useContext(DirectoryContext)
  const [focus, setFocus] = useState(false)
  const [active, setActive] = useState("intro")
  const [chaptersExpanded, setChaptersExpanded] = useState(false)
  const expanded = override?.wide === wide ? override.open : wide
  const mobileOpen = !wide && expanded
  const reading = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)

  // 从「快速开始」或正文跳到别的目录下的页面时，自动展开该目录，
  // 否则当前页在目录里被折叠隐藏，看不到自己所在的位置。
  useEffect(() => {
    const group = docGroups.find(({ pages }) =>
      pages.some((page) => page.href === href)
    )
    if (group) setOpenGroup(group.folder)
  }, [href, setOpenGroup])

  useEffect(() => {
    if (mobileOpen) close.current?.focus()
  }, [mobileOpen])

  function closeMobileOutline() {
    setOverride({ wide: false, open: false })
    requestAnimationFrame(() => toggle.current?.focus())
  }

  useEffect(() => {
    const container = reading.current
    if (!container) return
    const sections = Array.from(
      container.querySelectorAll<HTMLElement>("[data-reading-section]")
    )
    let previous = container.querySelector<HTMLElement>(
      "[data-reading-section][data-active]"
    )
    let pending = 0
    function update() {
      pending = 0
      if (!container) return
      const line = container.getBoundingClientRect().top + 55
      const atBottom =
        container.scrollTop > 0 &&
        container.scrollHeight - container.clientHeight - container.scrollTop <
          2
      // 章节按正文顺序排列，二分定位阅读线前的最后一节。
      let low = atBottom ? sections.length : 0
      let high = sections.length
      while (low < high) {
        const mid = Math.floor((low + high) / 2)
        if (sections[mid].getBoundingClientRect().top <= line) low = mid + 1
        else high = mid
      }
      const current = sections[low - 1]
      if (current === previous) return
      previous?.removeAttribute("data-active")
      current?.setAttribute("data-active", "")
      previous = current
      setActive(current?.dataset.readingSection || "intro")
    }
    function schedule() {
      if (!pending) pending = requestAnimationFrame(update)
    }
    function syncHash() {
      try {
        const id = decodeURIComponent(location.hash.slice(1))
        const target = id && document.getElementById(id)
        if (target) target.scrollIntoView({ block: "start" })
      } catch {
        /* Ignore malformed fragment encoding. */
      }
      schedule()
    }
    container.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("hashchange", syncHash)
    const observer = new ResizeObserver(schedule)
    observer.observe(container)
    const frame = requestAnimationFrame(syncHash)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      cancelAnimationFrame(pending)
      container.removeEventListener("scroll", schedule)
      window.removeEventListener("hashchange", syncHash)
    }
  }, [])

  return (
    <div
      className="docs-shell site-card"
      data-expanded={expanded || undefined}
      data-focus={focus || undefined}
    >
      {mobileOpen && (
        <div
          className="docs-outline-scrim"
          aria-hidden
          onClick={closeMobileOutline}
        />
      )}
      <aside
        id="docs-outline"
        className="docs-outline"
        inert={!expanded}
        onKeyDown={(event) => {
          if (mobileOpen && event.key === "Escape") closeMobileOutline()
        }}
      >
        <div className="docs-outline-header">
          <p>文档目录</p>
          <button
            ref={close}
            type="button"
            className="site-icon-button docs-outline-close"
            aria-label="关闭文档目录"
            onClick={closeMobileOutline}
          >
            <X aria-hidden />
          </button>
        </div>
        <nav aria-label="文档目录" className="docs-directory">
          <Link
            href={docPages.index.href}
            aria-current={href === docPages.index.href ? "page" : undefined}
            className="docs-outline-item"
            onNavigate={() => {
              setOpenGroup(undefined)
              if (mobileOpen) closeMobileOutline()
            }}
          >
            {docPages.index.label}
          </Link>
          {docGroups.map(({ label, folder: groupId, pages }) => {
            const isOpen = openGroup === groupId
            return (
              <div key={groupId}>
                <button
                  type="button"
                  className="docs-outline-item docs-disclosure"
                  aria-controls={`docs-group-${groupId}`}
                  aria-expanded={isOpen}
                  onClick={() => setOpenGroup(isOpen ? undefined : groupId)}
                >
                  {label}
                  <ChevronRight className="size-4" aria-hidden />
                </button>
                <ul
                  id={`docs-group-${groupId}`}
                  className="docs-subnav"
                  hidden={!isOpen}
                >
                  {pages.map((page) => (
                    <li key={page.href}>
                      <Link
                        href={page.href}
                        aria-current={href === page.href ? "page" : undefined}
                        className="docs-outline-item"
                      >
                        {page.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </nav>
        {headings.length > 0 && (
          <nav aria-label="本页章节" className="docs-chapter-nav">
            <button
              type="button"
              className="docs-outline-item docs-disclosure"
              aria-controls="docs-chapters"
              aria-expanded={chaptersExpanded}
              onClick={() => setChaptersExpanded((open) => !open)}
            >
              本页章节
              <ChevronRight className="size-4" aria-hidden />
            </button>
            <ul
              id="docs-chapters"
              className="docs-subnav"
              hidden={!chaptersExpanded}
            >
              {headings.map((heading) => (
                <li key={heading.id} data-depth={heading.depth}>
                  <a
                    href={`#${heading.id}`}
                    className="docs-outline-item"
                    aria-current={
                      active === heading.id ? "location" : undefined
                    }
                    onClick={() => {
                      if (mobileOpen) closeMobileOutline()
                    }}
                  >
                    {heading.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </aside>
      <div className="docs-pane" inert={mobileOpen}>
        <div className="docs-toolbar">
          <button
            ref={toggle}
            type="button"
            className="site-icon-button"
            aria-controls="docs-outline"
            aria-expanded={expanded}
            aria-label={expanded ? "收起文档目录" : "展开文档目录"}
            onClick={() => setOverride({ wide, open: !expanded })}
          >
            {expanded ? (
              <PanelLeftClose aria-hidden />
            ) : (
              <PanelLeftOpen aria-hidden />
            )}
          </button>
          <div className="min-w-0 truncate">
            <Link href={docPages.index.href} className="text-muted-foreground">
              {siteName} 手册
            </Link>{" "}
            <span aria-hidden>/</span> {title}
          </div>
          <button
            type="button"
            aria-pressed={focus}
            className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-sm aria-pressed:bg-accent"
            onClick={() => setFocus(!focus)}
          >
            <Focus className="size-4" aria-hidden /> 专注
          </button>
        </div>
        <div
          ref={reading}
          tabIndex={0}
          aria-label="文档正文"
          className="docs-scroll"
        >
          <article className="markdown docs-article">
            <section data-reading-section="intro">
              <h1>{title}</h1>
            </section>
            {children}
          </article>
        </div>
      </div>
    </div>
  )
}
