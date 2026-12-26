"use client"

import Link from "next/link"
import { ArrowRight, Monitor as Computer } from "lucide-react"
import { useState } from "react"
import { Omarchy_Icon, Ubuntu_Icon } from "@/components/icons"
import AppUsagePanel from "./app-view"
import Monitor, { bytes } from "./monitor"
import { type Entry, stateOf } from "./devices"

function Logo({ id }: { id?: string }) {
  let symbol
  switch (id?.toLowerCase()) {
    case "omarchy":
      return <Omarchy_Icon className="size-9 shrink-0" />
    case "ubuntu":
      return <Ubuntu_Icon className="size-9 shrink-0" />
    case "arch":
    case "archlinux":
      symbol = (
        <path
          fill="#1793d1"
          d="M16 1 Q14 6 12 10 L16 14 L11 11 L1 30 Q7 26 12 25 C12 16 20 16 20 25 L31 30 L27 23 L22 19 L26 21 Z"
        />
      )
      break
    case "debian":
      symbol = (
        <path
          fill="#d70a53"
          d="M21 31C-2 24 1 1 18 1C34 1 32 23 19 22C9 21 12 9 19 11C13 12 13 20 20 19C28 18 29 4 18 4C5 4 4 22 21 31Z"
        />
      )
      break
    case "fedora":
      symbol = (
        <>
          <path fill="#294172" d="M1 16a15 15 0 1 1 15 15H1Z" />
          <path
            d="M24 8c-3-4-8-1-8 3v10a5 5 0 1 1-5-5h11"
            stroke="white"
            strokeWidth="3"
            fill="none"
          />
        </>
      )
      break
    case "manjaro":
      symbol = (
        <path
          fill="#35bf5c"
          d="M2 2h18v8H10v20H2zm10 10h8v18h-8zM22 2h8v28h-8z"
        />
      )
      break
    default:
      return (
        <Computer
          aria-hidden
          className="size-9 shrink-0 text-muted-foreground"
        />
      )
  }
  return (
    <svg aria-hidden viewBox="0 0 32 32" className="size-9 shrink-0">
      {symbol}
    </svg>
  )
}
export function deviceName(entry: Entry) {
  return (
    entry.device?.name ||
    entry.device?.hostname ||
    (entry.id === "local" ? "本机" : entry.id)
  )
}
export function sourceLabel(entry: Entry) {
  return entry.id === "local" ? "本机直连" : "远程共享"
}
type Status = ReturnType<typeof stateOf>
function Identity({
  entry,
  status,
  detail = false,
}: {
  entry: Entry
  status: Status
  detail?: boolean
}) {
  const Heading = detail ? "h1" : "h2"
  const os = entry.device?.os || "系统未知"
  const system = detail
    ? os
    : [os.replace(/^Linux \((.+)\)$/, "$1"), entry.device?.arch]
        .filter(Boolean)
        .join(" · ")
  return (
    <div
      className={
        detail
          ? "flex items-center gap-3"
          : "flex items-center gap-3 [&>svg]:size-10"
      }
    >
      <Logo id={/^Omarchy\b/i.test(os) ? "omarchy" : entry.device?.osId} />
      <div className="min-w-0 flex-1">
        <Heading className="truncate font-semibold">
          {deviceName(entry)}
        </Heading>
        <p title={system} className="truncate text-sm text-muted-foreground">
          {system}
        </p>
      </div>
      {detail && (
        <span className="shrink-0 rounded-full border px-2 py-1 text-xs">
          {sourceLabel(entry)}
        </span>
      )}
      <span
        className={`flex shrink-0 items-center gap-1.5 text-xs ${status === "在线" ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}`}
      >
        {!detail && (
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
        )}
        {status}
      </span>
    </div>
  )
}
function uptime(boot: number | undefined, now: number) {
  if (!boot || boot > now) return "—"
  const minutes = Math.floor((now - boot) / 60000)
  return `${minutes >= 1440 ? `${Math.floor(minutes / 1440)} 天 ` : ""}${Math.floor(minutes / 60) % 24} 小时 ${minutes % 60} 分钟`
}
function UsageBar({
  label,
  description,
  value,
}: {
  label: string
  description?: string
  value?: number
}) {
  const percent = value == null ? null : Math.min(100, Math.max(0, value))
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline gap-2 text-sm font-medium">
        {label}
        <span
          className="min-w-0 flex-1 truncate text-xs font-normal text-muted-foreground"
          title={description}
        >
          {description}
        </span>
        <span>{percent == null ? "—" : `${percent.toFixed(1)}%`}</span>
      </div>
      <div
        aria-hidden
        className="h-1.5 overflow-hidden rounded-full bg-foreground/10"
      >
        <div
          className="h-full rounded-full bg-foreground/75 motion-safe:transition-[width] motion-safe:duration-300"
          style={{ width: `${percent ?? 0}%` }}
        />
      </div>
    </div>
  )
}

export function DeviceGrid({
  devices,
  now,
  disconnected,
}: {
  devices: Entry[]
  now: number
  disconnected: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-4 tabular-nums md:grid-cols-2 lg:grid-cols-3">
      {devices.map((entry) => {
        const status = stateOf(entry, now, entry.id !== "local" && disconnected)
        const online = status === "在线"
        // 暂停或离线时不把历史采样显示为当前负载。
        const sample = online ? entry.samples.at(-1) : undefined
        const memory = sample?.memoryTotal || entry.device?.memoryBytes
        const cpu = entry.device?.cpu
          ?.replace(/^\d+(?:st|nd|rd|th) Gen /i, "")
          .replace(/\((?:R|TM)\)/gi, "")
        return (
          <Link
            href={`/dashboard/${encodeURIComponent(entry.id)}`}
            key={entry.id}
            className="group flex min-w-0 flex-col gap-5 rounded-xl border bg-muted/85 p-4 transition-colors hover:border-foreground/30 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
          >
            <Identity entry={entry} status={status} />
            <div className="space-y-3.5">
              <UsageBar
                label="CPU"
                description={cpu}
                value={sample?.cpuPercent}
              />
              <UsageBar
                label="内存"
                description={
                  sample?.memoryTotal
                    ? `${bytes(sample.memoryUsed)} / ${bytes(sample.memoryTotal)}`
                    : memory
                      ? bytes(memory)
                      : undefined
                }
                value={
                  sample?.memoryTotal
                    ? (sample.memoryUsed / sample.memoryTotal) * 100
                    : undefined
                }
              />
            </div>
            <div className="mt-auto flex items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
              <div className="flex flex-1 flex-wrap gap-x-3 gap-y-1">
                <span>{sourceLabel(entry)}</span>
                <span>
                  {online
                    ? `运行时间 ${uptime(entry.device?.bootTimeMs, now)}`
                    : entry.lastSeenMs
                      ? `最后联系 ${new Date(entry.lastSeenMs).toLocaleString("zh-CN")}`
                      : "暂无连接"}
                </span>
              </div>
              <ArrowRight
                aria-hidden
                className="size-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
              />
            </div>
          </Link>
        )
      })}
    </div>
  )
}
export function DeviceDetail({
  entry,
  status,
}: {
  entry: Entry
  status: Status
}) {
  const d = entry.device
  const [tab, setTab] = useState<"resource" | "apps">("resource")
  return (
    <>
      <Identity entry={entry} status={status} detail />
      <div className="flex items-center justify-between gap-1 border-b text-sm">
        <div className="flex gap-1" role="tablist" aria-label="设备详情">
          {(
            [
              ["resource", "资源"],
              ["apps", "应用"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className="-mb-px cursor-pointer border-b-2 border-transparent px-3 py-2 text-muted-foreground transition-colors hover:text-foreground aria-selected:border-foreground aria-selected:font-medium aria-selected:text-foreground"
            >
              {label}
            </button>
          ))}
        </div>
        {d && (
          <>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-controls="device-info"
              onClick={() => {
                const dialog = document.getElementById("device-info")
                if (dialog instanceof HTMLDialogElement) dialog.showModal()
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Computer aria-hidden className="size-4" />
              设备信息
            </button>
            <dialog
              id="device-info"
              aria-labelledby="device-info-title"
              className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl border bg-background p-5 text-foreground shadow-xl backdrop:bg-black/50 sm:p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 id="device-info-title" className="text-base font-semibold">
                  硬件与系统信息
                </h2>
                <form method="dialog">
                  <button
                    type="submit"
                    aria-label="关闭"
                    className="grid size-8 cursor-pointer place-items-center rounded-md text-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    ×
                  </button>
                </form>
              </div>
              <dl className="mt-3 divide-y text-sm">
                {Object.entries({
                  主机名: d.hostname,
                  内核: d.kernel,
                  架构: d.arch,
                  处理器: d.cpu,
                  "核心 / 线程": `${d.cores} / ${d.threads}`,
                  内存: d.memoryBytes ? bytes(d.memoryBytes) : null,
                  磁盘: d.diskBytes ? bytes(d.diskBytes) : null,
                  启动时间: d.bootTimeMs
                    ? new Date(d.bootTimeMs).toLocaleString("zh-CN")
                    : null,
                  客户端版本: d.appVersion,
                }).map(([name, value]) => (
                  <div key={name} className="flex justify-between gap-4 py-2.5">
                    <dt className="shrink-0 text-muted-foreground">{name}</dt>
                    <dd className="text-right wrap-anywhere">{value || "—"}</dd>
                  </div>
                ))}
              </dl>
            </dialog>
          </>
        )}
      </div>
      {tab === "apps" ? (
        <AppUsagePanel deviceId={entry.id} apps={entry.apps ?? []} />
      ) : (
        <>
          <Monitor
            samples={entry.samples}
            intervalMs={entry.intervalSeconds * 1000}
            status={
              status === "在线"
                ? "实时更新"
                : `${status} · ${entry.samples.length ? "最后采样" : "暂无采样"}`
            }
          />
        </>
      )}
    </>
  )
}
