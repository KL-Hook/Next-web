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
  FileText,
  Menu,
  Navigation,
  Search,
  X,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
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

type SessionUser = { email: string; hasPassword: boolean }

function useSessionUser() {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let alive = true
    const load = () =>
      fetch("/api/auth/me")
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (alive) setUser(data?.user ?? null)
        })
        .catch(() => {
          if (alive) setUser(null)
        })
        .finally(() => {
          if (alive) setLoaded(true)
        })
    load()
    window.addEventListener("qt-auth-change", load)
    return () => {
      alive = false
      window.removeEventListener("qt-auth-change", load)
    }
  }, [])
  return { user, loaded }
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const passwordPattern = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/

type AuthMode = "code" | "password" | "forgot"
type BusyAction = "send" | "verify" | "login" | "forgot" | "password" | "logout"

function EmailField({
  id,
  label = "邮箱",
  value,
  onChange,
  placeholder = "请输入邮箱",
  inputRef,
}: {
  id: string
  label?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  inputRef?: RefObject<HTMLInputElement | null>
}) {
  return (
    <div className="site-account-field">
      <label htmlFor={id}>{label}</label>
      <div className="site-account-input">
        <input
          ref={inputRef}
          id={id}
          type="email"
          autoComplete="email"
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </div>
  )
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  placeholder?: string
}) {
  return (
    <div className="site-account-field">
      <label htmlFor={id}>{label}</label>
      <div className="site-account-input">
        <input
          id={id}
          type="password"
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </div>
  )
}

export function AccountDialog({ drawer = false }: { drawer?: boolean }) {
  const router = useRouter()
  const { user } = useSessionUser()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<AuthMode>("password")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [password, setPassword] = useState("")
  const [currentPassword, setCurrentPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState<BusyAction | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const emailId = useId()
  const codeId = useId()
  const passwordId = useId()
  const emailRef = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    timer.current = setInterval(() => setCooldown((value) => value - 1), 1000)
    return () => {
      if (timer.current) clearInterval(timer.current)
    }
  }, [cooldown])

  // 其他页面（如看板添加设备）可通过全局事件唤起登录弹窗；只由桌面头部实例响应。
  useEffect(() => {
    if (drawer) return
    const openAccount = () => setOpen(true)
    window.addEventListener("qt-account-open", openAccount)
    return () => window.removeEventListener("qt-account-open", openAccount)
  }, [drawer])

  function close() {
    setOpen(false)
    setNotice("")
    setCode("")
    setPassword("")
    setCurrentPassword("")
    setConfirmPassword("")
    setMode("password")
  }

  function switchMode(next: AuthMode) {
    setMode(next)
    setNotice("")
    setPassword("")
    setCurrentPassword("")
    setConfirmPassword("")
  }

  function startCooldown() {
    setCooldown(60)
  }

  async function sendCode() {
    if (busy) return
    const value = email.trim().toLowerCase()
    if (!emailPattern.test(value)) {
      setNotice("请输入有效的邮箱地址。")
      return
    }
    setBusy("send")
    setNotice("")
    try {
      const response = await fetch("/api/auth/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value }),
      })
      const data = await response.json().catch(() => ({}))
      if (response.ok) {
        startCooldown()
        setNotice(`验证码已发送至 ${value}，10 分钟内有效。`)
      } else if (data.error === "cooldown") {
        startCooldown()
        setNotice("发送太频繁，请稍后再试。")
      } else if (data.error === "rate_limited") {
        setNotice("今日验证码发送次数已达上限，请明天再试。")
      } else if (data.error === "mail_not_configured") {
        setNotice("邮件服务尚未配置，请联系管理员。")
      } else if (data.error === "invalid_email") {
        setNotice("请输入有效的邮箱地址。")
      } else {
        setNotice("验证码发送失败，请稍后重试。")
      }
    } catch {
      setNotice("网络异常，请稍后重试。")
    } finally {
      setBusy(null)
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!/^\d{6}$/.test(code)) {
      setNotice("请输入 6 位数字验证码。")
      return
    }
    setBusy("verify")
    setNotice("")
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code }),
      })
      if (response.ok) {
        window.dispatchEvent(new Event("qt-auth-change"))
        router.refresh()
        close()
        return
      }
      const data = await response.json().catch(() => ({}))
      if (data.error === "invalid_code") setNotice("验证码不正确，请重新输入。")
      else if (data.error === "expired_code")
        setNotice("验证码已过期，请重新获取。")
      else if (data.error === "too_many_attempts")
        setNotice("错误次数过多，请重新获取验证码。")
      else setNotice("登录失败，请稍后重试。")
    } catch {
      setNotice("网络异常，请稍后重试。")
    } finally {
      setBusy(null)
    }
  }

  async function loginWithPassword(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const value = email.trim().toLowerCase()
    if (!emailPattern.test(value)) {
      setNotice("请输入有效的邮箱地址。")
      return
    }
    if (!password) {
      setNotice("请输入密码。")
      return
    }
    setBusy("login")
    setNotice("")
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value, password }),
      })
      if (response.ok) {
        window.dispatchEvent(new Event("qt-auth-change"))
        router.refresh()
        close()
        return
      }
      const data = await response.json().catch(() => ({}))
      if (data.error === "no_password")
        setNotice("该账号尚未设置密码，请改用邮箱验证码登录。")
      else setNotice("邮箱或密码不正确，请重试。")
    } catch {
      setNotice("网络异常，请稍后重试。")
    } finally {
      setBusy(null)
    }
  }

  async function sendForgot(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const value = email.trim().toLowerCase()
    if (!emailPattern.test(value)) {
      setNotice("请输入有效的邮箱地址。")
      return
    }
    setBusy("forgot")
    setNotice("")
    try {
      const response = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value }),
      })
      const data = await response.json().catch(() => ({}))
      if (response.ok)
        setNotice("若该邮箱已注册，重置链接已发送，30 分钟内有效。")
      else if (data.error === "cooldown")
        setNotice("发送太频繁，请 60 秒后再试。")
      else if (data.error === "rate_limited")
        setNotice("今日重置邮件次数已达上限，请明天再试。")
      else if (data.error === "mail_not_configured")
        setNotice("邮件服务尚未配置，请联系管理员。")
      else setNotice("发送失败，请稍后重试。")
    } catch {
      setNotice("网络异常，请稍后重试。")
    } finally {
      setBusy(null)
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!passwordPattern.test(password)) {
      setNotice("密码需 8–128 位，且同时包含字母和数字。")
      return
    }
    if (password !== confirmPassword) {
      setNotice("两次输入的新密码不一致。")
      return
    }
    setBusy("password")
    setNotice("")
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newPassword: password,
          ...(user?.hasPassword ? { currentPassword } : {}),
        }),
      })
      if (response.ok) {
        setNotice("密码已更新。")
        setPassword("")
        setCurrentPassword("")
        setConfirmPassword("")
        window.dispatchEvent(new Event("qt-auth-change"))
        router.refresh()
      } else if (response.status === 401)
        setNotice("原密码不正确，请重新输入。")
      else setNotice("保存失败，请稍后重试。")
    } catch {
      setNotice("网络异常，请稍后重试。")
    } finally {
      setBusy(null)
    }
  }

  async function logout() {
    setBusy("logout")
    try {
      await fetch("/api/auth/logout", { method: "POST" })
      window.dispatchEvent(new Event("qt-auth-change"))
      router.refresh()
      close()
    } finally {
      setBusy(null)
    }
  }

  const triggerClass = drawer
    ? "site-primary-button w-full"
    : "site-primary-button site-account-trigger"

  const heading = user
    ? {
        title: "账号安全",
        description: user.hasPassword
          ? "可在此修改密码，或退出当前登录。"
          : "你当前使用验证码登录，建议设置一个密码。",
      }
    : mode === "password"
      ? { title: "密码登录", description: "使用邮箱和密码登录账号。" }
      : mode === "forgot"
        ? {
            title: "找回密码",
            description: "输入注册邮箱，我们会发送一次性重置链接。",
          }
        : {
            title: "验证码登录",
            description: "输入邮箱获取验证码，未注册的邮箱验证后自动创建账号。",
          }

  const loginTabs = [
    { value: "password" as const, label: "密码登录" },
    { value: "code" as const, label: "验证码登录" },
  ]

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? setOpen(true) : close())}
    >
      <DialogTrigger className={triggerClass}>
        {user ? (
          <span className="site-account-email" title={user.email}>
            {user.email}
          </span>
        ) : (
          "登录"
        )}
      </DialogTrigger>
      <DialogBackdrop className="site-overlay site-account-overlay" />
      <DialogContent
        className="site-account-dialog"
        initialFocus={() => emailRef.current}
      >
        <DialogClose className="site-account-close" aria-label="关闭账号弹窗">
          <X aria-hidden className="size-4" />
        </DialogClose>
        <header className="site-account-heading">
          <p className="site-account-eyebrow">Hook Box ACCOUNT</p>
          <DialogTitle>{heading.title}</DialogTitle>
          <DialogDescription>{heading.description}</DialogDescription>
        </header>

        {user ? (
          <div className="site-account-form">
            <div className="site-account-identity">
              <span className="site-account-identity-label">当前账号</span>
              <span className="site-account-identity-email" title={user.email}>
                {user.email}
              </span>
            </div>
            <form
              className="site-account-password-form"
              onSubmit={savePassword}
            >
              {user.hasPassword && (
                <PasswordField
                  id={`${passwordId}-current`}
                  label="当前密码"
                  value={currentPassword}
                  onChange={setCurrentPassword}
                  autoComplete="current-password"
                  placeholder="请输入当前密码"
                />
              )}
              <PasswordField
                id={`${passwordId}-new`}
                label={user.hasPassword ? "新密码" : "设置密码"}
                value={password}
                onChange={setPassword}
                autoComplete="new-password"
                placeholder="8–128 位，含字母和数字"
              />
              <PasswordField
                id={`${passwordId}-confirm`}
                label="确认新密码"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
                placeholder="再次输入新密码"
              />
              <button
                type="submit"
                className="site-primary-button site-account-submit"
                disabled={busy === "password"}
              >
                {busy === "password"
                  ? "保存中…"
                  : user.hasPassword
                    ? "修改密码"
                    : "设置密码"}
              </button>
            </form>
            <button
              type="button"
              className="site-account-logout"
              disabled={busy === "logout"}
              onClick={logout}
            >
              {busy === "logout" ? "正在退出…" : "退出登录"}
            </button>
          </div>
        ) : mode === "forgot" ? (
          <form className="site-account-form" onSubmit={sendForgot}>
            <EmailField
              id={emailId}
              label="注册邮箱"
              value={email}
              onChange={setEmail}
              placeholder="请输入注册邮箱"
              inputRef={emailRef}
            />
            <button
              type="submit"
              className="site-primary-button site-account-submit"
              disabled={busy === "forgot"}
            >
              {busy === "forgot" ? "发送中…" : "发送重置链接"}
            </button>
            <div className="site-account-switch-row">
              <button
                type="button"
                className="site-account-link"
                onClick={() => switchMode("password")}
              >
                返回密码登录
              </button>
            </div>
          </form>
        ) : (
          <>
            <div
              className="site-account-tabs"
              role="tablist"
              aria-label="登录方式"
            >
              {loginTabs.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab.value}
                  className="site-account-tab"
                  onClick={() => switchMode(tab.value)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {mode === "password" ? (
              <form className="site-account-form" onSubmit={loginWithPassword}>
                <EmailField
                  id={emailId}
                  value={email}
                  onChange={setEmail}
                  inputRef={emailRef}
                />
                <PasswordField
                  id={passwordId}
                  label="密码"
                  value={password}
                  onChange={setPassword}
                  autoComplete="current-password"
                  placeholder="请输入密码"
                />
                <button
                  type="submit"
                  className="site-primary-button site-account-submit"
                  disabled={busy === "login"}
                >
                  {busy === "login" ? "登录中…" : "登录"}
                </button>
                <div className="site-account-switch-row site-account-switch-row-end">
                  <button
                    type="button"
                    className="site-account-link"
                    onClick={() => switchMode("forgot")}
                  >
                    忘记密码？
                  </button>
                </div>
              </form>
            ) : (
              <form className="site-account-form" onSubmit={verify}>
                <EmailField
                  id={emailId}
                  value={email}
                  onChange={setEmail}
                  inputRef={emailRef}
                />
                <div className="site-account-verification">
                  <div className="site-account-code-label">
                    <label htmlFor={codeId}>验证码</label>
                    <button
                      type="button"
                      className="site-account-link"
                      disabled={busy === "send" || cooldown > 0}
                      onClick={sendCode}
                    >
                      {busy === "send"
                        ? "发送中…"
                        : cooldown > 0
                          ? `${cooldown}s 后重发`
                          : "发送验证码"}
                    </button>
                  </div>
                  <div className="site-account-code">
                    <input
                      id={codeId}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={code}
                      onChange={(event) =>
                        setCode(
                          event.target.value.replace(/\D/g, "").slice(0, 6)
                        )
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
                <button
                  type="submit"
                  className="site-primary-button site-account-submit"
                  disabled={busy === "verify"}
                >
                  {busy === "verify" ? "验证中…" : "登录 / 注册"}
                </button>
                <div className="site-account-switch-row site-account-switch-row-end">
                  <button
                    type="button"
                    className="site-account-link"
                    onClick={() => switchMode("forgot")}
                  >
                    忘记密码？
                  </button>
                </div>
              </form>
            )}
          </>
        )}
        <p className="site-account-status" role="status">
          {notice ||
            (user
              ? "会话有效期 30 天"
              : mode === "forgot"
                ? "重置链接 30 分钟内有效，且仅可使用一次"
                : mode === "password"
                  ? "未设置密码的账号可切换验证码登录"
                  : "验证码 10 分钟内有效，且仅可使用一次")}
        </p>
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
      prefetch
      aria-current={current}
      onNavigate={onNavigate}
      className="site-drawer-link"
    >
      {label}
      <ChevronRight aria-hidden className="size-4" />
    </Link>
  )
}
