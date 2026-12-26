"use client"

import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import {
  BookOpen,
  ChevronRight,
  CornerDownLeft,
  Eye,
  EyeOff,
  FileText,
  LockKeyhole,
  LogIn,
  Mail,
  Menu,
  Navigation,
  Search,
  UserRoundPlus,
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
import {
  activeSearchIndex,
  searchEntry,
  type SearchEntry,
} from "@/lib/site/search"
import { docLinks, searchLinks } from "@/lib/site/navigation"

const searchIndexTtlMs = 60_000
const scopes = ["全部", "博客", "文档", "页面"] as const
const icons = { 博客: FileText, 文档: BookOpen, 页面: Navigation }

function Highlight({ text, query }: { text: string; query: string }) {
  const terms = [
    ...new Set(
      query
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    ),
  ].sort((a, b) => b.length - a.length)
  if (!terms.length) return text
  const pattern = new RegExp(`(${terms.join("|")})`, "gi")
  return (
    <>
      {text.split(pattern).map((part, index) =>
        index % 2 === 1 ? (
          <mark
            key={index}
            className="rounded-sm bg-amber-200/70 px-0.5 text-inherit dark:bg-amber-400/30"
          >
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  )
}

export function SearchDialog({ blocked }: { blocked: boolean }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [articles, setArticles] = useState<SearchEntry[] | null>(null)
  const [docs, setDocs] = useState<SearchEntry[] | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading"
  )
  const freshUntil = useRef(0)
  const [attempt, setAttempt] = useState(0)
  const inputId = useId()
  const [scope, setScope] = useState<(typeof scopes)[number]>("全部")
  const [selectedHref, setSelectedHref] = useState<string | null>(null)
  const results = [
    ...(articles ?? []).map((entry) => ({ entry, kind: "博客" as const })),
    ...(docs ?? docLinks).map((entry) => ({ entry, kind: "文档" as const })),
    ...searchLinks.map((entry) => ({ entry, kind: "页面" as const })),
  ]
    .filter(({ kind }) => scope === "全部" || kind === scope)
    .flatMap(({ entry, kind }) => {
      const keywords = "keywords" in entry ? (entry.keywords ?? "") : ""
      const match = searchEntry(
        { ...entry, keywords: `${kind} ${keywords}` },
        query
      )
      return match
        ? [
            {
              pageHref: entry.href,
              href: match.href,
              label: entry.label,
              kind,
              snippet: match.snippet,
              sectionLabel: match.sectionLabel,
              score: match.score,
            },
          ]
        : []
    })
    .sort((a, b) => (query.trim() ? b.score - a.score : 0))
  const active = activeSearchIndex(results, selectedHref)
  const showStatus = scope !== "页面" && status !== "ready"

  useEffect(() => {
    if (open)
      document
        .getElementById(`${inputId}-${active}`)
        ?.scrollIntoView({ block: active ? "nearest" : "start" })
  }, [open, active, query, scope, inputId, articles, docs])

  const openSearch = useCallback(() => {
    if (open) return
    setStatus(articles === null || docs === null ? "loading" : "ready")
    setOpen(true)
  }, [articles, docs, open])

  function closeSearch() {
    setOpen(false)
    setQuery("")
    setScope("全部")
    setSelectedHref(null)
  }

  useEffect(() => {
    if (!open || Date.now() < freshUntil.current) return
    const controller = new AbortController()
    const load = async (url: string) => {
      const response = await fetch(url, {
        cache: "no-store",
        signal: controller.signal,
      })
      if (!response.ok) throw new Error("搜索索引请求失败")
      return response.json() as Promise<SearchEntry[]>
    }
    Promise.allSettled([
      load("/api/blog-search"),
      load("/api/docs-search"),
    ]).then(([blog, docIndex]) => {
      if (controller.signal.aborted) return
      let failed = false
      if (blog.status === "fulfilled") setArticles(blog.value)
      else failed = true
      if (docIndex.status === "fulfilled") setDocs(docIndex.value)
      else failed = true
      if (!failed) freshUntil.current = Date.now() + searchIndexTtlMs
      setStatus(failed ? "failed" : "ready")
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
            placeholder="搜索博客、文档全文或页面…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setSelectedHref(null)
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || !results.length) return
              if (event.key === "Enter") {
                event.preventDefault()
                document.getElementById(`${inputId}-${active}`)?.click()
              } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault()
                const step = event.key === "ArrowDown" ? 1 : -1
                const next = (active + step + results.length) % results.length
                setSelectedHref(results[next].pageHref)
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
                setSelectedHref(null)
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
                ? "正在加载搜索索引…"
                : articles || docs
                  ? "刷新失败，显示上次加载的内容。"
                  : "搜索索引暂时无法加载，仍可搜索文档目录和页面。"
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
            {results.map(
              (
                { pageHref, href, label, kind, snippet, sectionLabel },
                index
              ) => {
                const Icon = icons[kind]
                return (
                  <Link
                    key={pageHref}
                    id={`${inputId}-${index}`}
                    role="option"
                    aria-selected={active === index}
                    tabIndex={-1}
                    href={href}
                    prefetch={false}
                    onNavigate={closeSearch}
                    className="flex min-h-12 items-start gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-muted aria-selected:bg-accent aria-selected:text-accent-foreground"
                  >
                    <Icon
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium wrap-anywhere">
                        <Highlight text={label} query={query} />
                      </span>
                      {snippet && (
                        <span className="mt-0.5 block text-xs leading-5 wrap-anywhere text-muted-foreground">
                          {sectionLabel && (
                            <span className="text-foreground/70">
                              {sectionLabel} ·{" "}
                            </span>
                          )}
                          <Highlight text={snippet} query={query} />
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 shrink-0 text-xs text-muted-foreground">
                      {kind}
                    </span>
                    {active === index ? (
                      <CornerDownLeft
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0"
                      />
                    ) : (
                      <ChevronRight
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      />
                    )}
                  </Link>
                )
              }
            )}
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

function AccountPassword({ confirm = false, registering = false }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  const label = confirm ? "确认密码" : "密码"

  return (
    <div className="site-account-field">
      <label htmlFor={id}>{label}</label>
      <div className="site-account-input">
        <LockKeyhole aria-hidden className="size-[1.125rem] shrink-0" />
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={registering ? "new-password" : "current-password"}
          placeholder={`请输入${label}`}
        />
        <button
          type="button"
          className="site-account-reveal"
          aria-label={`${visible ? "隐藏" : "显示"}${label}`}
          onClick={() => setVisible(!visible)}
        >
          {visible ? (
            <EyeOff aria-hidden className="size-4" />
          ) : (
            <Eye aria-hidden className="size-4" />
          )}
        </button>
      </div>
    </div>
  )
}

export function AccountDialog({ drawer = false }: { drawer?: boolean }) {
  const [registering, setRegistering] = useState(false)
  const [code, setCode] = useState("")
  const [notice, setNotice] = useState("")
  const emailId = useId()
  const codeId = useId()
  const email = useRef<HTMLInputElement>(null)
  const SubmitIcon = registering ? UserRoundPlus : LogIn

  function switchMode(next: boolean) {
    setRegistering(next)
    setNotice("")
    setCode("")
  }

  return (
    <Dialog onOpenChange={(open) => open && switchMode(false)}>
      <DialogTrigger
        className={
          drawer ? "site-primary-button w-full" : "site-primary-button"
        }
      >
        登录
      </DialogTrigger>
      <DialogBackdrop className="site-overlay site-account-overlay" />
      <DialogContent
        className="site-account-dialog"
        initialFocus={() => email.current}
      >
        <DialogClose className="site-account-close" aria-label="关闭账号弹窗">
          <X aria-hidden className="size-4" />
        </DialogClose>
        <header className="site-account-heading">
          <p className="site-account-eyebrow">Hook Box ACCOUNT</p>
          <DialogTitle>{registering ? "创建账号" : "欢迎回来"}</DialogTitle>
          <DialogDescription>
            {registering
              ? "创建您的账户，开始使用 Hook Box。"
              : "登录您的账户以继续"}
          </DialogDescription>
        </header>
        <form
          className="site-account-form"
          onSubmit={(event) => {
            event.preventDefault()
            setNotice(registering ? "账号注册尚未开放。" : "账号登录尚未开放。")
          }}
        >
          <div className="site-account-field">
            <label htmlFor={emailId}>邮箱</label>
            <div className="site-account-input">
              <Mail aria-hidden className="size-[1.125rem] shrink-0" />
              <input
                ref={email}
                id={emailId}
                type="email"
                autoComplete="email"
                placeholder="请输入邮箱"
              />
            </div>
          </div>
          <AccountPassword
            key={String(registering)}
            registering={registering}
          />
          {registering ? (
            <>
              <AccountPassword confirm registering />
              <div className="site-account-verification">
                <div className="site-account-code-label">
                  <label htmlFor={codeId}>验证码</label>
                  <button
                    type="button"
                    className="site-account-link"
                    onClick={() => setNotice("验证码发送尚未开放。")}
                  >
                    发送验证码
                  </button>
                </div>
                <div className="site-account-code">
                  <input
                    id={codeId}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                  />
                  {Array.from({ length: 6 }, (_, index) => (
                    <span
                      key={index}
                      aria-hidden
                      data-caret={index === code.length || undefined}
                    >
                      {code[index]}
                    </span>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <button
              type="button"
              className="site-account-link site-account-forgot"
              onClick={() => setNotice("密码找回尚未开放。")}
            >
              忘记密码？
            </button>
          )}
          <button
            type="submit"
            className="site-primary-button site-account-submit"
          >
            <SubmitIcon aria-hidden className="size-4" />
            {registering ? "创建账号" : "登录"}
          </button>
        </form>
        <p className="site-account-status" role="status">
          {notice || "界面预览 · 账号服务尚未接入"}
        </p>
        <footer className="site-account-footer">
          {registering ? "已有账号？" : "还没有账号？"}
          <button
            type="button"
            className="site-account-link"
            onClick={() => {
              switchMode(!registering)
              email.current?.focus()
            }}
          >
            {registering ? "登录" : "注册"}
          </button>
        </footer>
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
            <AccountDialog drawer />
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
      prefetch={href === "/blog" || href === "/docs" ? true : undefined}
      aria-current={current}
      onNavigate={onNavigate}
      className="site-drawer-link"
    >
      {label}
      <ChevronRight aria-hidden className="size-4" />
    </Link>
  )
}
