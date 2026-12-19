"use client"

import {
  AppWindow,
  Calculator,
  CircleHelp,
  Clock,
  Code2,
  FolderOpen,
  Globe,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Mail,
  MessageSquare,
  Music,
  Settings,
  Terminal,
  Type,
  Video,
} from "lucide-react"
import Image from "next/image"
import { type ReactNode, useEffect, useState } from "react"
import {
  Bilibili_Icon,
  Chrome_Icon,
  Docker_Icon,
  GitHub_Icon,
  LocalSend_Icon,
  Obsidian_cion,
  QTHook_Icon,
  Steam_Icon,
  WeChat_Icon,
  YouTube_Icon,
} from "@/components/icons"
import type { AppUsage } from "./devices"

type Range = "today" | "week" | "month"
const fields: Record<
  Range,
  keyof Pick<AppUsage, "todaySeconds" | "weekSeconds" | "monthSeconds">
> = {
  today: "todaySeconds",
  week: "weekSeconds",
  month: "monthSeconds",
}
const labels: Record<Range, string> = {
  today: "今天",
  week: "七天",
  month: "月",
}

const deviceUuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

function iconSource(deviceId: string, icon?: string) {
  if (typeof icon !== "string" || !/^[a-f0-9]{64}$/.test(icon)) return
  if (deviceId === "local") return `/api/monitor/icon?icon=${icon}`
  if (deviceUuid.test(deviceId))
    return `/api/dashboard/icon?id=${deviceId}&icon=${icon}`
}

// 应用列表可能先于图标上传到达；重试期间显示内置图标。
const retryDelays = [1000, 3000, 9000]

function DeviceIcon({ src, app }: { src: string; app: AppUsage }) {
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!failed || attempt >= retryDelays.length) return
    const timer = window.setTimeout(() => {
      setAttempt((value) => value + 1)
      setFailed(false)
    }, retryDelays[attempt])
    return () => window.clearTimeout(timer)
  }, [attempt, failed])

  if (failed) return <FallbackIcon app={app} />
  return (
    <Image
      src={src}
      alt=""
      width={36}
      height={36}
      unoptimized
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-9 shrink-0 object-contain"
    />
  )
}

function AppIcon({ app, deviceId }: { app: AppUsage; deviceId: string }) {
  const src = iconSource(deviceId, app.icon)
  return src ? (
    <DeviceIcon key={src} src={src} app={app} />
  ) : (
    <FallbackIcon app={app} />
  )
}

function FallbackIcon({ app }: { app: AppUsage }) {
  const key = `${app.id} ${app.name}`.toLowerCase()
  const slot = (icon: ReactNode) => (
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-background">
      {icon}
    </span>
  )
  if (key.includes("chrome") || key.includes("chromium"))
    return slot(<Chrome_Icon className="size-5 text-[#4285F4]" />)
  if (key.includes("localsend"))
    return slot(<LocalSend_Icon className="size-5 text-[#E0553D]" />)
  if (key.includes("steam")) return slot(<Steam_Icon className="size-5" />)
  if (key.includes("bilibili"))
    return slot(<Bilibili_Icon className="size-5" />)
  if (key.includes("youtube")) return slot(<YouTube_Icon className="size-5" />)
  if (key.includes("qt-hook") || key.includes("tauri-hook"))
    return slot(<QTHook_Icon className="size-5" />)
  if (key.includes("wechat") || key.includes("微信"))
    return slot(<WeChat_Icon className="size-5 text-[#07C160]" />)
  if (key.includes("firefox"))
    return slot(<Globe className="size-5 text-[#FF7139]" />)
  if (key.includes("edge"))
    return slot(<Globe className="size-5 text-[#0A84FF]" />)
  if (
    key.includes("vscode") ||
    key.includes("visual studio code") ||
    key.includes("code")
  )
    return slot(<Code2 className="size-5 text-[#007ACC]" />)
  if (
    key.includes("terminal") ||
    key.includes("alacritty") ||
    key.includes("kitty") ||
    key.includes("konsole") ||
    key.includes("kgx") ||
    key.includes("wezterm")
  )
    return slot(<Terminal className="size-5 text-emerald-600" />)
  if (
    key.includes("nautilus") ||
    key.includes("files") ||
    key.includes("dolphin") ||
    key.includes("thunar")
  )
    return slot(<FolderOpen className="size-5 text-amber-600" />)
  if (key.includes("calculator"))
    return slot(<Calculator className="size-5 text-sky-600" />)
  if (key.includes("clock"))
    return slot(<Clock className="size-5 text-indigo-600" />)
  if (key.includes("disk"))
    return slot(<HardDrive className="size-5 text-slate-600" />)
  if (key.includes("password") || key.includes("seahorse"))
    return slot(<KeyRound className="size-5 text-rose-600" />)
  if (key.includes("character"))
    return slot(<Type className="size-5 text-violet-600" />)
  if (key.includes("help") || key.includes("yelp"))
    return slot(<CircleHelp className="size-5 text-blue-600" />)
  if (
    key.includes("celluloid") ||
    key.includes("vlc") ||
    key.includes("mpv") ||
    key.includes("video") ||
    key.includes("obs")
  )
    return slot(<Video className="size-5 text-orange-600" />)
  if (
    key.includes("music") ||
    key.includes("spotify") ||
    key.includes("netease")
  )
    return slot(<Music className="size-5 text-pink-600" />)
  if (
    key.includes("discord") ||
    key.includes("slack") ||
    key.includes("telegram") ||
    key.includes("qq")
  )
    return slot(<MessageSquare className="size-5 text-indigo-600" />)
  if (key.includes("thunderbird") || key.includes("mail"))
    return slot(<Mail className="size-5 text-sky-600" />)
  if (
    key.includes("gimp") ||
    key.includes("krita") ||
    key.includes("inkscape") ||
    key.includes("image")
  )
    return slot(<ImageIcon className="size-5 text-emerald-600" />)
  if (key.includes("obsidian"))
    return slot(<Obsidian_cion className="size-5 text-[#7C3AED]" />)
  if (key.includes("github")) return slot(<GitHub_Icon className="size-5" />)
  if (key.includes("docker"))
    return slot(<Docker_Icon className="size-5 text-[#2496ED]" />)
  if (key.includes("settings") || key.includes("control"))
    return slot(<Settings className="size-5 text-muted-foreground" />)
  return slot(<AppWindow className="size-5 text-muted-foreground" />)
}

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  if (minutes < 1) return `${Math.max(0, Math.floor(seconds))} 秒`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours ? `${hours} 小时` : "", rest ? `${rest} 分钟` : ""]
    .filter(Boolean)
    .join(" ")
}

export default function AppUsagePanel({
  apps,
  deviceId,
}: {
  apps: AppUsage[]
  deviceId: string
}) {
  const [range, setRange] = useState<Range>("today")
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const field = fields[range]
  const list = [...apps].sort((a, b) => b[field] - a[field])
  async function copyName(app: AppUsage) {
    try {
      await navigator.clipboard.writeText(app.name)
    } catch {
      const textarea = document.createElement("textarea")
      textarea.value = app.name
      textarea.style.position = "fixed"
      textarea.style.opacity = "0"
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand("copy")
      textarea.remove()
    }
    setCopiedId(app.id)
    window.setTimeout(
      () => setCopiedId((id) => (id === app.id ? null : id)),
      1500
    )
  }
  if (!list.length)
    return (
      <p className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">
        暂无应用使用数据。请在 QT-Hook
        的「应用设置」或「资源设置」中开启「应用使用统计」。
      </p>
    )
  return (
    <div className="space-y-4 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex rounded-lg bg-muted p-1"
          role="group"
          aria-label="应用统计范围"
        >
          {(Object.keys(labels) as Range[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={range === value}
              onClick={() => setRange(value)}
              className="cursor-pointer rounded-md px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
            >
              {labels[value]}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">
          {list.filter((app) => app.running).length} 个运行中
        </span>
      </div>
      <ul className="divide-y overflow-hidden rounded-xl border bg-muted/40">
        {list.map((app) => (
          <li key={app.id} className="flex items-center gap-3 px-4 py-3">
            <AppIcon deviceId={deviceId} app={app} />
            <div className="min-w-0 flex-1">
              <p className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  title="点击复制名称"
                  aria-label={`点击复制名称：${app.name}`}
                  onClick={() => void copyName(app)}
                  className="min-w-0 cursor-pointer truncate text-left text-sm font-medium hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {app.name}
                </button>
                {copiedId === app.id && (
                  <span
                    role="status"
                    className="shrink-0 text-xs text-muted-foreground"
                  >
                    已复制
                  </span>
                )}
                {app.running && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                    <span
                      aria-hidden
                      className="size-1.5 rounded-full bg-emerald-500"
                    />
                    运行中
                  </span>
                )}
              </p>
            </div>
            <span className="shrink-0 text-sm text-muted-foreground">
              {duration(app[field])}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
