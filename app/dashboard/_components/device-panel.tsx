"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import KeyReveal from "@/components/react-bits/key-reveal"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  type Entry,
  localEntry,
  mergeDevices,
  readMessages,
  stateOf,
} from "./devices"
import {
  DeviceGrid,
  DeviceDetail,
  deviceName,
  sourceLabel,
} from "./device-view"

function useLocalDevice(enabled: boolean, detail: boolean) {
  const [entry, setEntry] = useState<Entry>()
  useEffect(() => {
    if (!enabled) return
    const minutes = detail ? 30 : 1
    let stop = () => {}
    function connect() {
      stop()
      if (document.hidden) return
      const source = new EventSource(`/api/monitor/stream?minutes=${minutes}`)
      function unavailable() {
        setEntry((old) =>
          localEntry(
            old,
            { running: false, disconnected: true },
            false,
            0,
            minutes * 60000
          )
        )
      }
      const timeout = window.setTimeout(unavailable, 5000)
      source.onerror = unavailable
      for (const type of ["snapshot", "samples", "status"]) {
        source.addEventListener(type, (event) => {
          window.clearTimeout(timeout)
          const payload = JSON.parse((event as MessageEvent).data)
          const time = Date.now()
          setEntry((old) =>
            localEntry(old, payload, type === "snapshot", time, minutes * 60000)
          )
        })
      }
      stop = () => {
        window.clearTimeout(timeout)
        source.close()
      }
    }
    connect()
    document.addEventListener("visibilitychange", connect)
    return () => {
      stop()
      document.removeEventListener("visibilitychange", connect)
    }
  }, [enabled, detail])
  return entry
}

export default function DevicePanel({
  local,
  remote,
  deviceId,
}: {
  local: boolean
  remote: boolean
  deviceId?: string
}) {
  const router = useRouter()
  const [devices, setDevices] = useState<Entry[]>([])
  const [choices, setChoices] = useState<Entry[]>()
  const [session, setSession] = useState<"connecting" | "ready" | "retry">(
    "connecting"
  )
  const [now, setNow] = useState(0)
  const [error, setError] = useState("")
  const [authRequired, setAuthRequired] = useState(false)
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState("")
  const [guide, setGuide] = useState<"local" | "remote" | null>(null)
  const localDevice = useLocalDevice(local, deviceId === "local")
  const remoteId = deviceId === "local" ? undefined : deviceId
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!remote) return
    const windowMs = remoteId ? 1800000 : 60000
    let stop = () => {}
    function connect() {
      stop()
      if (document.hidden) return
      const controller = new AbortController()
      const { signal } = controller
      const retries = new Map<boolean, number>()
      stop = () => {
        controller.abort()
        for (const timer of retries.values()) window.clearTimeout(timer)
      }
      // 详情保留 30 分钟历史；切换器复用列表流，每条流独立串行重连。
      async function stream(list: boolean) {
        if (signal.aborted) return
        try {
          const query =
            !list && remoteId ? `?id=${encodeURIComponent(remoteId)}` : ""
          const response = await fetch(`/api/dashboard/stream${query}`, {
            signal,
            cache: "no-store",
            headers: { Accept: "text/event-stream" },
          })
          if (signal.aborted) return
          if (!response.ok || !response.body) throw new Error()
          await readMessages(response.body, (entries) => {
            if (signal.aborted) return
            if (list) return setChoices(entries)
            if (remoteId && !entries.length)
              setChoices((old) => old?.filter((d) => d.id !== remoteId))
            setDevices((old) => mergeDevices(old, entries, windowMs))
            setNow(Date.now())
            setSession("ready")
          })
        } catch {
          /* 断流后保留历史，重新请求快照。 */
        }
        if (!signal.aborted) {
          if (!list) setSession("retry")
          retries.set(
            list,
            window.setTimeout(() => void stream(list), 3000)
          )
        }
      }
      void stream(false)
      if (remoteId) void stream(true)
    }
    connect()
    document.addEventListener("visibilitychange", connect)
    return () => {
      stop()
      document.removeEventListener("visibilitychange", connect)
    }
  }, [remote, remoteId])

  async function generateCode() {
    setBusy(true)
    setError("")
    setAuthRequired(false)
    setCode("")
    try {
      const response = await fetch("/api/dashboard/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
      if (response.status === 401) {
        setAuthRequired(true)
        return
      }
      if (!response.ok) throw new Error()
      setCode((await response.json()).code)
    } catch {
      setError("操作失败，请重试。")
    } finally {
      setBusy(false)
    }
  }
  const listed = !remoteId || !choices || choices.some((d) => d.id === remoteId)
  const visibleDevices = listed ? devices : []
  const options = deviceList(localDevice, choices ?? devices)
  const disconnected = session === "retry"
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {deviceId ? (
          <Link
            className="text-sm text-muted-foreground hover:text-foreground"
            href="/dashboard"
          >
            ← 我的设备
          </Link>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">我的设备</h1>
        )}
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {deviceId && (
            <DeviceSwitcher
              deviceId={deviceId}
              options={options}
              onSelect={(id) =>
                router.push(`/dashboard/${encodeURIComponent(id)}`)
              }
            />
          )}
          {!deviceId && (
            <div className="relative">
              <Button
                aria-expanded={!!guide}
                onClick={() => {
                  setGuide(guide ? null : local ? "local" : "remote")
                  setCode("")
                  setAuthRequired(false)
                }}
              >
                添加设备
              </Button>
              {guide && (
                <section
                  aria-label="添加设备"
                  className="absolute right-0 z-20 mt-2 w-[30rem] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-3 text-sm shadow-lg"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className="inline-flex rounded-lg bg-muted p-1"
                      role="group"
                      aria-label="连接方式"
                    >
                      {(["local", "remote"] as const).map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          aria-pressed={guide === kind}
                          onClick={() => {
                            setGuide(kind)
                            setCode("")
                            setAuthRequired(false)
                          }}
                          className="cursor-pointer rounded-md px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
                        >
                          {kind === "local" ? "本机直连" : "远程设备"}
                        </button>
                      ))}
                    </div>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setGuide(null)
                        setCode("")
                      }}
                    >
                      收起
                    </Button>
                  </div>
                  {guide === "remote" && code ? (
                    <div className="mt-2">
                      <p className="text-xs text-muted-foreground">
                        一次性配对码
                      </p>
                      <div className="mt-1.5 flex justify-center">
                        <KeyReveal
                          key={code}
                          value={code}
                          label="配对码"
                          mode="toggle"
                          hideAfter={5000}
                          prefix={4}
                          suffix={4}
                          width={424}
                          radius={14}
                          background="#19191b"
                          color="#fafafa"
                          accent="#91dfbf"
                          stagger={16}
                          showIcon
                          copyable
                          className="max-w-full"
                        />
                      </div>
                      <div className="mt-3 flex flex-col items-center gap-1.5">
                        <a
                          href={pairDeepLink(window.location.origin, code)}
                          className={cn(
                            buttonVariants({ size: "sm" }),
                            "w-full max-w-[26rem]"
                          )}
                        >
                          在 QT-Hook 中打开并配对
                        </a>
                        <p className="text-center text-[11px] leading-4 text-muted-foreground">
                          需要支持一键配对的新版桌面端；未更新时可复制配对码，在「看板连接
                          → 上传共享」中手动填写。
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1 text-xs leading-5 text-muted-foreground">
                        <AddGuide
                          kind={guide}
                          remote={remote}
                          origin={window.location.origin}
                        />
                      </div>
                      {guide === "remote" &&
                        (authRequired ? (
                          <div className="flex flex-col items-start gap-2">
                            <p className="text-xs leading-5 text-muted-foreground">
                              看板数据公开可看；生成配对码绑定设备需要先登录账号。
                            </p>
                            <Button
                              size="sm"
                              onClick={() =>
                                window.dispatchEvent(
                                  new Event("qt-account-open")
                                )
                              }
                            >
                              登录账号
                            </Button>
                          </div>
                        ) : session === "ready" ? (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={generateCode}
                          >
                            生成一次性配对码
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            正在连接看板…
                          </span>
                        ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {remote && session === "connecting" ? (
        <p role="status">正在连接远程看板…</p>
      ) : disconnected ? (
        <p role="status">远程连接已断开，正在重连…</p>
      ) : null}
      <DeviceContent
        local={local}
        localDevice={localDevice}
        devices={visibleDevices}
        deviceId={deviceId}
        now={now}
        disconnected={disconnected}
        ready={!remote || session === "ready"}
      />
    </>
  )
}

// 与 remote-store.issue 的有效期保持一致，接口仅返回配对码。
const pairingCodeLifetimeMs = 300_000

// 桌面端注册的自定义协议：qt-hook://pair?url=<站点>&code=<一次性码>。
function pairDeepLink(origin: string, code: string) {
  return `qt-hook://pair?url=${encodeURIComponent(origin)}&code=${encodeURIComponent(code)}`
}

export function AddGuide({
  kind,
  remote,
  origin,
}: {
  kind: "local" | "remote"
  remote: boolean
  origin: string
}) {
  if (kind === "local")
    return (
      <p>
        仅开发版：同机运行桌面端与网站，开启「本地直连」后通过 localhost 访问。
      </p>
    )
  if (!remote) return <p>本站未启用远程看板。</p>
  return (
    <p>
      站点根地址{" "}
      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground select-all">
        {origin}
      </code>
      ，在桌面端「看板连接 → 上传共享」填入该地址并粘贴一次性配对码；配对码{" "}
      {pairingCodeLifetimeMs / 60_000}{" "}
      分钟内有效，且只能使用一次，跨设备访问须使用 HTTPS。
    </p>
  )
}

function deviceList(local: Entry | undefined, devices: Entry[]) {
  const remote = devices.filter((d) => d.id !== "local")
  return local ? [local, ...remote] : remote
}

export function DeviceSwitcher({
  deviceId,
  options,
  onSelect,
}: {
  deviceId: string
  options: Entry[]
  onSelect: (id: string) => void
}) {
  if (!options.some((d) => d.id !== deviceId)) return null
  const current = options.some((d) => d.id === deviceId)
  return (
    <select
      name="dashboard-device"
      aria-label="切换设备"
      className="max-w-48 rounded-lg border bg-background p-1.5 text-sm"
      value={current ? deviceId : ""}
      onChange={(e) => onSelect(e.target.value)}
    >
      {!current && (
        <option value="" disabled>
          请选择设备
        </option>
      )}
      {options.map((d) => (
        <option key={d.id} value={d.id}>
          {deviceName(d)} · {sourceLabel(d)}
        </option>
      ))}
    </select>
  )
}

export function DeviceContent({
  local,
  localDevice,
  devices,
  deviceId,
  now,
  disconnected,
  ready,
}: {
  local: boolean
  localDevice?: Entry
  devices: Entry[]
  deviceId?: string
  now: number
  disconnected: boolean
  ready: boolean
}) {
  const entries = deviceList(localDevice, devices)
  const selected = entries.find((d) => d.id === deviceId)
  return (
    <>
      {(!deviceId || deviceId === "local") &&
        (local ? (
          !localDevice ? (
            <p role="status">正在连接本机桌面端…</p>
          ) : !localDevice.lastSeenMs ? (
            <p role="status">
              本机直连不可用。请通过 localhost 访问，启动 QT-Hook
              桌面开发版并开启资源监控。
            </p>
          ) : null
        ) : deviceId === "local" ? (
          <p>本机直连仅开发版可用。</p>
        ) : null)}
      {deviceId ? (
        selected ? (
          <>
            <DeviceDetail
              entry={selected}
              status={stateOf(
                selected,
                now,
                selected.id !== "local" && disconnected
              )}
            />
            {selected.id === "local" && (
              <p className="text-sm text-muted-foreground">
                本机直连无需配对。
              </p>
            )}
          </>
        ) : (
          ready && deviceId !== "local" && <p>设备不存在或已移除。</p>
        )
      ) : entries.length ? (
        <DeviceGrid devices={entries} now={now} disconnected={disconnected} />
      ) : (
        ready &&
        !local && (
          <p className="text-muted-foreground">
            暂无设备，请生成配对码并在桌面端配对。
          </p>
        )
      )}
    </>
  )
}
