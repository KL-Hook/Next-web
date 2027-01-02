import type { Sample } from "./monitor"

export type Device = {
  name: string
  hostname: string
  os: string
  osId: string
  kernel: string
  arch: string
  cpu: string
  appVersion: string
  cores: number
  threads: number
  memoryBytes: number
  diskBytes: number
  bootTimeMs: number
}
export type AppUsage = {
  id: string
  name: string
  icon?: string
  todaySeconds: number
  weekSeconds: number
  monthSeconds: number
  running: boolean
}
export type Entry = {
  id: string
  device?: Device
  lastSeenMs: number
  intervalSeconds: number
  paused: boolean
  samples: Sample[]
  apps?: AppUsage[]
}
export function stateOf(entry: Entry, now: number, disconnected: boolean) {
  const interval = entry.intervalSeconds * 1000
  if (
    disconnected ||
    !entry.lastSeenMs ||
    now - entry.lastSeenMs > Math.max(30000, interval * 6)
  )
    return "离线"
  if (entry.paused) return "暂停"
  const latest = entry.samples.at(-1)
  if (
    !latest ||
    now - Math.min(latest.time, entry.lastSeenMs) > Math.max(6000, interval * 3)
  )
    return "过期"
  return "在线"
}

export function mergeDevices(
  previous: Entry[],
  incoming: Entry[],
  windowMs: number
) {
  const next = new Map(incoming.map((entry) => [entry.id, entry]))
  const ordered: Entry[] = []
  for (const old of previous) {
    const entry = next.get(old.id)
    if (!entry) continue
    next.delete(old.id)
    const first = entry.samples[0]?.time ?? Infinity
    const end = entry.samples.at(-1)?.time ?? entry.lastSeenMs
    const history = old.samples.filter(
      (s) => s.time < first && s.time >= end - windowMs
    )
    ordered.push({ ...entry, samples: history.concat(entry.samples) })
  }
  return ordered.concat([...next.values()])
}

type LocalEvent = {
  device?: Device
  running: boolean
  disconnected?: boolean
  samples?: Sample[]
  intervalMs?: number
  apps?: AppUsage[]
}
export function localEntry(
  old: Entry | undefined,
  event: LocalEvent,
  snapshot: boolean,
  now: number,
  windowMs: number
): Entry {
  const incoming = event.samples ?? []
  const samples = snapshot
    ? incoming
    : incoming.length
      ? [...(old?.samples ?? []), ...incoming].filter(
          (s) => s.time >= incoming.at(-1)!.time - windowMs
        )
      : (old?.samples ?? [])
  return {
    id: "local",
    device: event.device ?? old?.device,
    lastSeenMs:
      event.disconnected ||
      (snapshot && !event.device && !event.running && !samples.length)
        ? 0
        : now,
    paused: !event.running,
    intervalSeconds: event.intervalMs
      ? event.intervalMs / 1000
      : (old?.intervalSeconds ?? 2),
    samples,
    apps: event.apps ?? old?.apps,
  }
}

// EventSource 不暴露 HTTP 状态，远程流用 fetch 识别会话失效。
export async function readMessages(
  body: ReadableStream<Uint8Array>,
  receive: (devices: Entry[]) => void
) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let pending = ""
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return
      const frames = (pending + decoder.decode(value, { stream: true })).split(
        /\r?\n\r?\n/
      )
      pending = frames.pop()!
      for (const frame of frames) {
        const data = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5))
          .join("\n")
        if (data) {
          try {
            receive(JSON.parse(data).devices)
          } catch {
            // 单帧损坏不应中断整条 SSE，下一帧到达后会自动恢复。
          }
        }
      }
    }
  } finally {
    await reader.cancel()
  }
}
