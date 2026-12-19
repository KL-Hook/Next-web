"use client"

import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import {
  BookOpen,
  ChevronRight,
  CornerDownLeft,
  FileText,
  Menu,
  Navigation,
  Search,
  X,
} from "lucide-react"
import Link from "next/link"
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { Button } from "@/components/ui/button"
import { matchesSearch } from "@/lib/site/search"
import { docLinks, searchLinks } from "@/lib/site/navigation"

const searchIndexTtlMs = 60_000
const scopes = ["全部", "博客", "文档", "页面"] as const
const icons = { 博客: FileText, 文档: BookOpen, 页面: Navigation }

type SearchEntry = { href: string; label: string; keywords?: string }

export function SearchDialog({ blocked }: { blocked: boolean }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [articles, setArticles] = useState<SearchEntry[] | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading"
  )
  const freshUntil = useRef(0)
  const [attempt, setAttempt] = useState(0)
  const inputId = useId()
  const [scope, setScope] = useState<(typeof scopes)[number]>("全部")
  const [selected, setSelected] = useState(0)
  const results = [
    ...(articles ?? []).map((entry) => ({ ...entry, kind: "博客" as const })),
    ...docLinks.map((entry) => ({ ...entry, kind: "文档" as const })),
    ...searchLinks.map((entry) => ({ ...entry, kind: "页面" as const })),
  ].filter(
    (entry) =>
      (scope === "全部" || entry.kind === scope) &&
      matchesSearch({ ...entry, label: `${entry.kind} ${entry.label}` }, query)
  )
  const active = results[selected] ? selected : 0
  const showStatus =
    (scope === "全部" || scope === "博客") && status !== "ready"

  useEffect(() => {
    if (open)
      document
        .getElementById(`${inputId}-${active}`)
        ?.scrollIntoView({ block: active ? "nearest" : "start" })
  }, [open, active, query, scope, inputId])

  const openSearch = useCallback(() => {
    if (open) return
    setStatus(articles === null ? "loading" : "ready")
    setOpen(true)
  }, [articles, open])

  function closeSearch() {
    setOpen(false)
    setQuery("")
    setScope("全部")
    setSelected(0)
  }

  useEffect(() => {
    if (!open || Date.now() < freshUntil.current) return
    const controller = new AbortController()
    fetch("/api/blog-search", { cache: "no-store", signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("文章索引请求失败")
        return response.json() as Promise<SearchEntry[]>
      })
      .then((entries) => {
        if (controller.signal.aborted) return
        freshUntil.current = Date.now() + searchIndexTtlMs
        setArticles(entries)
        setStatus("ready")
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("failed")
      })
    return () => controller.abort()
  }, [open, attempt])

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (
        blocked ||
        open ||
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "k"
      )
        return

      event.preventDefault()
      openSearch()
    }

    window.addEventListener("keydown", handleShortcut)
    return () => window.removeEventListener("keydown", handleShortcut)
  }, [blocked, open, openSearch])

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) openSearch()
        else closeSearch()
      }}
    >
      <DialogTrigger
        className="site-icon-button site-search-trigger"
        aria-label="站内搜索"
        aria-keyshortcuts="Control+K Meta+K"
      >
        <Search aria-hidden />
        <span className="site-search-label">
          搜索 <kbd>Ctrl / ⌘ K</kbd>
        </span>
      </DialogTrigger>
      <DialogBackdrop className="site-overlay" />
      <DialogContent
        className="site-search-dialog"
        initialFocus={() => document.getElementById(inputId)}
      >
        <DialogTitle className="sr-only">站内搜索</DialogTitle>
        <div className="flex shrink-0 items-center gap-3 px-4 py-3">
          <Search className="size-5 text-muted-foreground" aria-hidden />
          <input
            id={inputId}
            role="combobox"
            aria-label="站内搜索"
            aria-expanded="true"
            aria-controls={`${inputId}-list`}
            aria-activedescendant={
              results.length ? `${inputId}-${active}` : undefined
            }
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-base placeholder:text-muted-foreground"
            placeholder="搜索博客、文档、页面或标签…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setSelected(0)
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || !results.length) return
              if (event.key === "Enter") {
                event.preventDefault()
                document.getElementById(`${inputId}-${active}`)?.click()
              } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault()
                const step = event.key === "ArrowDown" ? 1 : -1
                setSelected((active + step + results.length) % results.length)
              }
            }}
          />
          <DialogClose className="site-icon-button" aria-label="关闭搜索">
            <X aria-hidden />
          </DialogClose>
        </div>
        <div
          className="flex shrink-0 gap-5 border-b px-5"
          role="group"
          aria-label="搜索范围"
        >
          {scopes.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={scope === item}
              className="cursor-pointer border-b-2 border-transparent pb-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground aria-pressed:border-current aria-pressed:font-medium aria-pressed:text-foreground"
              onClick={() => {
                setScope(item)
                setSelected(0)
                document.getElementById(inputId)?.focus()
              }}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-2">
          <p
            role="status"
            className={
              showStatus ? "px-3 py-2 text-sm text-muted-foreground" : "sr-only"
            }
          >
            {showStatus
              ? status === "loading"
                ? "正在加载博客…"
                : articles
                  ? "刷新失败，显示上次加载的博客。"
                  : "博客暂时无法加载。"
              : `${results.length} 项结果`}
          </p>
          {showStatus && status === "failed" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mb-2"
              onClick={() => {
                document.getElementById(inputId)?.focus()
                setStatus("loading")
                setAttempt((value) => value + 1)
              }}
            >
              重试
            </Button>
          )}
          <div role="listbox" id={`${inputId}-list`} aria-label="搜索结果">
            {results.map(({ href, label, kind }, index) => {
              const Icon = icons[kind]
              return (
                <Link
                  key={href}
                  id={`${inputId}-${index}`}
                  role="option"
                  aria-selected={active === index}
                  tabIndex={-1}
                  href={href}
                  prefetch={false}
                  onNavigate={closeSearch}
                  className="flex min-h-12 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-muted aria-selected:bg-accent aria-selected:text-accent-foreground"
                >
                  <Icon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                    {label}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {kind}
                  </span>
                  {active === index ? (
                    <CornerDownLeft aria-hidden className="size-4 shrink-0" />
                  ) : (
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  )}
                </Link>
              )
            })}
          </div>
          {!results.length && !showStatus && (
            <p className="py-10 text-center text-sm text-muted-foreground">
              没有匹配的结果，试试其他关键词或范围。
            </p>
          )}
        </div>
        <div
          className="flex shrink-0 items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground"
          aria-hidden
        >
          <span>{results.length} 项结果</span>
          <span className="hidden sm:block">↑ ↓ 选择　↵ 打开　Esc 关闭</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function MobileNavigation({
  open,
  onOpenChange,
  children,
  actions,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
  actions: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        data-menu-trigger
        className="site-icon-button"
        aria-label="打开导航"
      >
        <Menu aria-hidden />
      </DialogTrigger>
      <DialogBackdrop className="site-overlay" />
      <DialogContent
        className="site-drawer"
        finalFocus={() =>
          document.querySelector<HTMLElement>(
            "[data-menu-trigger]:not([hidden])"
          ) ??
          document.querySelector<HTMLElement>("[data-brand-link]") ??
          undefined
        }
      >
        <div className="site-drawer-inner">
          <div className="flex items-center justify-between border-b border-sidebar-border pb-4">
            <DialogTitle className="font-semibold">站点导航</DialogTitle>
            <DialogClose className="site-icon-button" aria-label="关闭导航">
              <X aria-hidden />
            </DialogClose>
          </div>
          {children}
          <div className="mt-auto flex flex-col gap-2 border-t border-sidebar-border pt-4">
            {actions}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function DrawerLink({
  href,
  label,
  current,
  onNavigate,
}: {
  href: string
  label: string
  current?: "page" | "location"
  onNavigate: () => void
}) {
  return (
    <Link
      href={href}
      aria-current={current}
      onNavigate={onNavigate}
      className="site-drawer-link"
    >
      {label}
      <ChevronRight aria-hidden className="size-4" />
    </Link>
  )
}
