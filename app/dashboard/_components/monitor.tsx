"use client"

import type { ApexOptions } from "apexcharts"
import dynamic from "next/dynamic"
import { useTheme } from "next-themes"
import { Fragment, memo, useMemo, useState, useSyncExternalStore } from "react"

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false })

export type Sample = {
  time: number
  cpuPercent: number
  memoryUsed: number
  memoryTotal: number
  diskUsed: number
  diskTotal: number
  diskReadBytesPerSecond: number
  diskWriteBytesPerSecond: number
  networkReceivedBytesPerSecond: number
  networkTransmittedBytesPerSecond: number
}

const clock = new Intl.DateTimeFormat("zh-CN", {
  timeStyle: "medium",
  hour12: false,
})
const percent = (n: number) => `${n.toFixed(1)}%`
export function bytes(n: number) {
  const power = Math.min(4, Math.floor(Math.log2(Math.max(1, n)) / 10))
  return `${(n / 1024 ** power).toFixed(power ? 1 : 0)} ${["B", "KiB", "MiB", "GiB", "TiB"][power]}`
}
const speed = (n: number) => `${bytes(n)}/s`
export const gapAfter = (intervalMs: number) => Math.max(6_000, intervalMs * 2)
export const memory = (s: Sample) =>
  s.memoryTotal ? (s.memoryUsed / s.memoryTotal) * 100 : null
const MiB = 1024 * 1024
type Severity = "warn" | "danger"
/// 阈值单位：百分比指标用 %，速率指标用 MiB/s。
type Unit = "percent" | "speed"
type Line = {
  id: string
  name: string
  unit: Unit
  value: (sample: Sample) => number | null
  /// 读数达到 warn 显示提醒色，达到 danger 显示危险色。
  warn: number
  danger: number
}
type Group = {
  title: string
  format: (n: number) => string
  lines: Line[]
}
/// 百分比指标按占用率设阈值；速率指标按日常负载的大致量级设阈值。
const groups: Group[] = [
  {
    title: "资源使用率",
    format: percent,
    lines: [
      {
        id: "cpu",
        name: "CPU",
        unit: "percent",
        value: (s: Sample) => s.cpuPercent,
        warn: 75,
        danger: 90,
      },
      {
        id: "memory",
        name: "内存",
        unit: "percent",
        value: memory,
        warn: 80,
        danger: 92,
      },
    ],
  },
  {
    title: "磁盘 I/O",
    format: speed,
    lines: [
      {
        id: "diskRead",
        name: "读取",
        unit: "speed",
        value: (s: Sample) => s.diskReadBytesPerSecond,
        warn: 20,
        danger: 100,
      },
      {
        id: "diskWrite",
        name: "写入",
        unit: "speed",
        value: (s: Sample) => s.diskWriteBytesPerSecond,
        warn: 20,
        danger: 100,
      },
    ],
  },
  {
    title: "网络速率",
    format: speed,
    lines: [
      {
        id: "netDown",
        name: "下载",
        unit: "speed",
        value: (s: Sample) => s.networkReceivedBytesPerSecond,
        warn: 8,
        danger: 20,
      },
      {
        id: "netUp",
        name: "上传",
        unit: "speed",
        value: (s: Sample) => s.networkTransmittedBytesPerSecond,
        warn: 3,
        danger: 10,
      },
    ],
  },
]
/// 用户改过的阈值，缺省时使用指标自带的默认值。
type Thresholds = Partial<Record<string, Record<Severity, number>>>
function limitOf(line: Line, level: Severity, thresholds: Thresholds) {
  const value = thresholds[line.id]?.[level] ?? line[level]
  return line.unit === "speed" ? value * MiB : value
}
function severity(
  n: number | null,
  line: Line,
  thresholds: Thresholds
): Severity | null {
  if (n === null) return null
  if (n >= limitOf(line, "danger", thresholds)) return "danger"
  if (n >= limitOf(line, "warn", thresholds)) return "warn"
  return null
}
const severityText: Record<Severity, string> = {
  warn: "text-amber-600 dark:text-amber-400",
  danger: "text-red-600 dark:text-red-400",
}
const severityLabel: Record<Severity, string> = {
  warn: "提醒色",
  danger: "危险色",
}
/// 自定义颜色的默认选中值，与上面的主题色保持一致。
const severityHex: Record<Severity, string> = {
  warn: "#d97706",
  danger: "#dc2626",
}
/// null 表示沿用主题色，用户设置后改用自定义颜色。
type SeverityColors = Record<Severity, string | null>
type AlertSettings = {
  colors: SeverityColors
  thresholds: Thresholds
}
const defaultAlertSettings: AlertSettings = {
  colors: { warn: null, danger: null },
  thresholds: {},
}
const SETTINGS_KEY = "dashboard.alert-settings.v1"
const SETTINGS_EVENT = "dashboard:alert-settings"
/// 告警设置属于浏览器外部状态，用快照缓存保证 getSnapshot 引用稳定。
let settingsCache: AlertSettings | null = null
function parseSettings(raw: string): AlertSettings {
  const saved = JSON.parse(raw) as Partial<AlertSettings>
  const thresholds: Thresholds = {}
  for (const [id, value] of Object.entries(saved.thresholds ?? {})) {
    const warn = Number(value?.warn)
    const danger = Number(value?.danger)
    if (Number.isFinite(warn) && Number.isFinite(danger))
      thresholds[id] = { warn, danger }
  }
  return {
    colors: {
      warn: typeof saved.colors?.warn === "string" ? saved.colors.warn : null,
      danger:
        typeof saved.colors?.danger === "string" ? saved.colors.danger : null,
    },
    thresholds,
  }
}
function readSettings(): AlertSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    return raw ? parseSettings(raw) : defaultAlertSettings
  } catch {
    // 存储不可用或数据损坏时回落到默认设置。
    return defaultAlertSettings
  }
}
function settingsSnapshot() {
  settingsCache ??= readSettings()
  return settingsCache
}
const serverSettings = () => defaultAlertSettings
function subscribeSettings(onChange: () => void) {
  // 其他标签页改动 localStorage 时，作废缓存后重新读取。
  const onStorage = () => {
    settingsCache = null
    onChange()
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener(SETTINGS_EVENT, onChange)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(SETTINGS_EVENT, onChange)
  }
}
function writeSettings(next: AlertSettings) {
  settingsCache = next
  try {
    const pristine =
      !next.colors.warn &&
      !next.colors.danger &&
      Object.keys(next.thresholds).length === 0
    if (pristine) localStorage.removeItem(SETTINGS_KEY)
    else localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
  } catch {
    // 隐私模式等场景下写入失败时，仅本次会话生效。
  }
  window.dispatchEvent(new Event(SETTINGS_EVENT))
}

export default function Monitor({
  samples: live,
  intervalMs,
  status,
}: {
  samples: Sample[]
  intervalMs: number
  status: string
}) {
  const { resolvedTheme } = useTheme()
  const [minutes, setMinutes] = useState(5)
  const [frozen, setFrozen] = useState<Sample[] | null>(null)
  const paused = frozen !== null
  const pauseStart = frozen?.at(-1)?.time ?? 0
  const [gaps, setGaps] = useState<{ start: number; end: number }[]>([])
  const view = { status, samples: frozen ?? live, intervalMs }
  // 阈值输入过程中的草稿，提交合法数字后回落到存储值。
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const settings = useSyncExternalStore(
    subscribeSettings,
    settingsSnapshot,
    serverSettings
  )
  const { colors, thresholds } = settings

  const { samples, breaks } = useMemo(() => {
    const latest = view.samples.at(-1)
    if (!latest) return { samples: [], breaks: [] }
    const anchor = paused && pauseStart ? pauseStart : latest.time
    const windowStart = anchor - minutes * 60_000
    const samples = view.samples.filter(
      (sample) =>
        sample.time >= windowStart &&
        sample.time <= anchor &&
        !gaps.some((gap) => sample.time > gap.start && sample.time < gap.end)
    )
    // 用采样时间缺失自动判断空档，暂停和桌面端停采都不需要单独记录。
    const breaks: number[] = []
    const gap = gapAfter(view.intervalMs)
    for (let i = 1; i < samples.length; i += 1) {
      const previous = samples[i - 1].time
      const next = samples[i].time
      if (next - previous > gap) breaks.push((previous + next) / 2)
    }
    return { samples, breaks }
  }, [view.samples, view.intervalMs, minutes, paused, pauseStart, gaps])
  function togglePause() {
    if (paused) {
      // 记录暂停区间，恢复后这段会显示为空档。
      if (pauseStart) {
        setGaps((previous) => [
          ...previous.slice(-19),
          { start: pauseStart, end: Date.now() },
        ])
      }
      setFrozen(null)
    } else {
      setFrozen(live)
    }
  }
  function updateColor(level: Severity, value: string) {
    writeSettings({ ...settings, colors: { ...colors, [level]: value } })
  }
  function updateThreshold(line: Line, level: Severity, raw: string) {
    const key = `${line.id}:${level}`
    setDrafts((previous) => ({ ...previous, [key]: raw }))
    const value = Number.parseFloat(raw)
    if (!Number.isFinite(value) || value < 0) return
    const current = thresholds[line.id] ?? {
      warn: line.warn,
      danger: line.danger,
    }
    writeSettings({
      ...settings,
      thresholds: { ...thresholds, [line.id]: { ...current, [level]: value } },
    })
  }
  function clearDraft(key: string) {
    setDrafts((previous) => {
      const next = { ...previous }
      delete next[key]
      return next
    })
  }
  function resetSettings() {
    writeSettings(defaultAlertSettings)
    setDrafts({})
  }
  const dark = resolvedTheme === "dark"
  const shown = samples.at(-1)
  // 当前读数超过阈值的指标，状态栏只提示第一条，其余以数量带过。
  const alerts = useMemo(() => {
    const latest = samples.at(-1)
    if (!latest) return []
    const list: { name: string; level: Severity }[] = []
    for (const group of groups) {
      for (const line of group.lines) {
        const value = line.value(latest)
        if (value === null) continue
        const level = severity(value, line, thresholds)
        if (level)
          list.push({ name: `${line.name} ${group.format(value)}`, level })
      }
    }
    return list
  }, [samples, thresholds])
  const alertLevel: Severity = alerts.some((alert) => alert.level === "danger")
    ? "danger"
    : "warn"
  return (
    <div className="space-y-4 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span
            className={`size-2 shrink-0 rounded-full ${!paused && view.status === "实时更新" ? "bg-emerald-500" : "bg-muted-foreground"}`}
          />
          <span role="status">{paused ? "画面已暂停" : view.status}</span>
          {shown && clock.format(shown.time)}
          {alerts.length ? (
            <span
              className={`font-medium ${colors[alertLevel] ? "" : severityText[alertLevel]}`}
              style={
                colors[alertLevel] ? { color: colors[alertLevel] } : undefined
              }
            >
              {alerts[0].name} 超过阈值
              {alerts.length > 1 ? `，另有 ${alerts.length - 1} 项` : ""}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex rounded-lg bg-muted p-1"
            role="group"
            aria-label="时间范围"
          >
            {[1, 5, 15, 30].map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={minutes === m}
                onClick={() => setMinutes(m)}
                className="cursor-pointer rounded-md px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
              >
                {m} 分钟
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!shown && !paused}
            onClick={togglePause}
            className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {paused ? "恢复实时" : "暂停画面"}
          </button>
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-lg border border-border px-3 py-1.5 text-xs font-medium marker:content-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              告警设置
            </summary>
            <div className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-3 shadow-lg">
              <p className="text-xs font-medium text-foreground/60">告警颜色</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["warn", "danger"] as const).map((level) => (
                  <label
                    key={level}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-border px-2 py-1.5 text-xs"
                  >
                    {severityLabel[level]}
                    <input
                      type="color"
                      name={`alert-color-${level}`}
                      aria-label={severityLabel[level]}
                      value={colors[level] ?? severityHex[level]}
                      onChange={(event) =>
                        updateColor(level, event.target.value)
                      }
                      className="h-6 w-9 cursor-pointer rounded border border-border bg-transparent"
                    />
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs font-medium text-foreground/60">
                触发阈值
              </p>
              <div className="mt-2 grid grid-cols-[1fr_3.75rem_3.75rem] items-center gap-x-2 gap-y-1.5 text-xs">
                <span className="text-muted-foreground">指标</span>
                <span className="text-center text-muted-foreground">提醒</span>
                <span className="text-center text-muted-foreground">危险</span>
                {groups.flatMap((group) =>
                  group.lines.map((line) => (
                    <Fragment key={line.id}>
                      <span className="truncate">
                        {line.name}
                        <span className="text-muted-foreground">
                          {line.unit === "speed" ? " MiB/s" : " %"}
                        </span>
                      </span>
                      {(["warn", "danger"] as const).map((level) => {
                        const key = `${line.id}:${level}`
                        const value =
                          thresholds[line.id]?.[level] ?? line[level]
                        return (
                          <input
                            key={level}
                            type="number"
                            name={`alert-threshold-${line.id}-${level}`}
                            min={0}
                            step="any"
                            inputMode="decimal"
                            aria-label={`${line.name}${severityLabel[level]}阈值`}
                            value={drafts[key] ?? String(value)}
                            onChange={(event) =>
                              updateThreshold(line, level, event.target.value)
                            }
                            onBlur={() => clearDraft(key)}
                            className="w-full rounded-md border border-border bg-background px-1.5 py-1 text-right text-xs tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          />
                        )
                      })}
                    </Fragment>
                  ))
                )}
              </div>
              <button
                type="button"
                onClick={resetSettings}
                className="mt-3 w-full cursor-pointer rounded-md border border-border px-2 py-1.5 text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                恢复默认
              </button>
            </div>
          </details>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((group, index) => (
          <AreaCard
            key={group.title}
            group={group}
            index={index}
            dark={dark}
            samples={samples}
            breaks={breaks}
            severityColors={colors}
            thresholds={thresholds}
          />
        ))}
      </div>
    </div>
  )
}

const AreaCard = memo(function AreaCard({
  group,
  index,
  dark,
  samples,
  breaks,
  severityColors,
  thresholds,
}: {
  group: (typeof groups)[number]
  index: number
  dark: boolean
  samples: Sample[]
  breaks: number[]
  severityColors: SeverityColors
  thresholds: Thresholds
}) {
  const { title, lines, format } = group
  const last = samples.at(-1)
  const series = lines.map(({ name, value }) => ({
    name,
    data: [
      ...samples.map((sample) => ({ x: sample.time, y: value(sample) })),
      ...breaks.map((time) => ({ x: time, y: null })),
    ].sort((a, b) => a.x - b.x),
  }))
  const content = dark ? "#fafafa" : "#0a0a0a"
  const colors = [content, dark ? "#888888" : "#828282"]
  // 适配 daisyUI Charts 的 Area Chart Three，按采样时间绘制双序列。
  const options: ApexOptions = {
    chart: {
      type: "area",
      fontFamily: "Outfit, sans-serif",
      foreColor: content,
      toolbar: { show: false },
      zoom: { enabled: false },
      animations: { enabled: false },
      dropShadow: { enabled: false },
    },
    colors,
    dataLabels: { enabled: false },
    markers: { size: 0 },
    stroke: { curve: "smooth", width: 2 },
    fill: {
      type: "gradient",
      gradient: {
        opacityFrom: 0.45,
        opacityTo: 0,
        shade: dark ? "dark" : "light",
        gradientToColors: [content, content],
      },
    },
    legend: { show: false, position: "top", horizontalAlign: "right" },
    tooltip: {
      shared: true,
      intersect: false,
      theme: dark ? "dark" : "light",
      custom({ series, dataPointIndex, w }) {
        const time = w.globals.seriesX[0][dataPointIndex]
        if (time == null) return ""
        const rows = lines
          .map(({ name }, i) => {
            const val = series[i][dataPointIndex]
            return `
                    <div class="flex items-center justify-between gap-4 py-1">
                      <div class="flex items-center gap-2">
                        <span class="size-2 rounded-sm" style="background-color: ${colors[i]}"></span>
                        <span class="text-foreground/60 text-xs">${name}</span>
                      </div>
                      <span class="text-foreground font-semibold text-xs">${val == null ? "—" : format(val)}</span>
                    </div>`
          })
          .join("")
        return `<div class="bg-popover p-3 text-xs text-muted-foreground">${clock.format(time)}${rows}</div>`
      },
    },
    grid: {
      show: true,
      borderColor: `color-mix(in srgb, ${content}, transparent 95%)`,
    },
    xaxis: {
      // datetime 轴不限制刻度数量；数值轴仍使用原始毫秒时间戳。
      type: "numeric",
      min: samples[0]?.time,
      max: last?.time,
      tickAmount: 3,
      tooltip: { enabled: false },
      labels: {
        show: true,
        style: { fontSize: "12px", fontWeight: 400, colors: content },
        formatter: (value) => clock.format(Number(value)),
        hideOverlappingLabels: true,
        showDuplicates: false,
      },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      show: false,
      min: 0,
      max: index === 0 ? 100 : undefined,
      tickAmount: 4,
      labels: { formatter: format },
    },
  }
  const height = 300
  return (
    <section
      className={`min-w-0 rounded-xl border border-foreground/10 bg-muted/80 p-4 sm:p-5 ${index === 0 ? "lg:col-span-2" : ""}`}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h2 className="text-sm leading-6 font-medium text-foreground/60">
          {title}
        </h2>
        <div className="ml-auto flex flex-wrap justify-end gap-x-8 gap-y-3">
          {lines.map((line, i) => {
            const n = last ? line.value(last) : null
            const level = last ? severity(n, line, thresholds) : null
            return (
              <div key={line.name} className="text-right">
                <div className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
                  <span
                    className={
                      i === 0
                        ? "size-2 rounded-sm bg-[#0a0a0a] dark:bg-[#fafafa]"
                        : "size-2 rounded-sm bg-[#828282] dark:bg-[#888888]"
                    }
                  />
                  {line.name}
                </div>
                <p
                  className={`mt-1 text-2xl font-semibold tracking-tight ${level && !severityColors[level] ? severityText[level] : ""}`}
                  style={
                    level && severityColors[level]
                      ? { color: severityColors[level] }
                      : undefined
                  }
                >
                  {n === null ? "—" : format(n)}
                </p>
              </div>
            )
          })}
        </div>
      </div>
      {samples.length > 1 ? (
        <Chart type="area" height={height} options={options} series={series} />
      ) : (
        <div
          className="grid place-items-center text-sm text-muted-foreground"
          style={{ height }}
        >
          等待采样数据
        </div>
      )}
    </section>
  )
})
