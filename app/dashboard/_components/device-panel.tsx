"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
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
  const [session, setSession] = useState<
    "connecting" | "login" | "ready" | "retry"
  >("connecting")
  const [now, setNow] = useState(0)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState("")
  const [guide, setGuide] = useState<"local" | "remote" | null>(null)
  const localDevice = useLocalDevice(local, deviceId === "local")
  const remoteId = deviceId === "local" ? undefined : deviceId
  const locked = session === "login"
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!remote || locked) return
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
          if (response.status === 401) {
            stop()
            setSession("login")
            setChoices(undefined)
            setDevices([])
            setCode("")
            return
          }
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
  }, [remote, remoteId, locked])

  async function action(
    path: "login" | "logout" | "code" | "revoke",
    body: object = {}
  ) {
    if (path === "revoke" && (!remoteId || !remote)) return
    setBusy(true)
    setError("")
    setCode("")
    try {
      const response = await fetch(`/api/dashboard/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (response.status === 401 || (path === "logout" && response.ok)) {
        setChoices(undefined)
        setDevices([])
        setSession("login")
        if (path === "login") setError("密钥不正确")
        return
      }
      if (!response.ok) throw new Error()
      if (path === "login") setSession("connecting")
      if (path === "code") setCode((await response.json()).code)
      if (path === "revoke") router.replace("/dashboard")
    } catch {
      setError("操作失败，请重试。")
    } finally {
      setBusy(false)
    }
  }
  const login = locked && (
    <form
      className="mx-auto max-w-sm space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void action("login", {
          secret: new FormData(event.currentTarget).get("secret"),
        })
      }}
    >
      <p className="font-semibold">登录后查看远程设备</p>
      <label className="block text-sm">
        访问密钥
        <input
          required
          type="password"
          autoComplete="current-password"
          name="secret"
          className="mt-2 block w-full rounded-lg border bg-background p-2"
        />
      </label>
      <Button type="submit" disabled={busy}>
        登录
      </Button>
    </form>
  )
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
            <Button
              aria-expanded={!!guide}
              onClick={() => {
                setGuide(guide ? null : local ? "local" : "remote")
                setCode("")
              }}
            >
              添加设备
            </Button>
          )}
          {remote && !locked && session !== "connecting" && (
            <Button
              disabled={busy}
              variant="ghost"
              onClick={() => action("logout")}
            >
              退出登录
            </Button>
          )}
        </div>
      </div>
      {guide && (
        <section
          className="space-y-3 rounded-xl border p-4 text-sm"
          aria-label="添加设备"
        >
          <div className="flex flex-wrap gap-2">
            {(["local", "remote"] as const).map((kind) => (
              <Button
                key={kind}
                variant={guide === kind ? "default" : "outline"}
                aria-pressed={guide === kind}
                onClick={() => {
                  setGuide(kind)
                  setCode("")
                }}
              >
                {kind === "local" ? "本机直连" : "远程设备"}
              </Button>
            ))}
          </div>
          <AddGuide
            kind={guide}
            remote={remote}
            origin={window.location.origin}
          />
          {guide === "remote" && session === "ready" && (
            <Button disabled={busy} onClick={() => action("code")}>
              生成一次性配对码
            </Button>
          )}
          {guide === "remote" && code && !locked && (
            <p role="status" className="wrap-anywhere">
              一次性配对码：
              <strong className="font-mono text-lg select-all">
                {code}
              </strong>{" "}
              <Button variant="ghost" onClick={() => setCode("")}>
                隐藏
              </Button>
            </p>
          )}
        </section>
      )}
      {login}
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
        busy={busy}
        revoke={(id) => action("revoke", { id })}
      />
    </>
  )
}

// 与 remote-store.issue 的有效期保持一致，接口仅返回配对码。
const pairingCodeLifetimeMs = 300_000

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
        仅开发版支持。请在同一台电脑启动 QT-Hook
        桌面开发版和网站开发服务器，在桌面端资源页点击状态右侧的齿轮并开启「本地直连（开发版）」，
        再通过 localhost 打开看板。
      </p>
    )
  return (
    <div className="space-y-2">
      {!remote && <p>本站未启用远程看板。</p>}
      <p>
        用访问密钥登录看板，点击「添加设备 →
        远程设备」生成一次性配对码。打开桌面端资源页状态右侧的齿轮设置，填写上传共享链接、设备名称和配对码，然后开启上传共享。不要在桌面端填写访问密钥。
      </p>
      <p>
        站点地址：<code className="wrap-anywhere select-all">{origin}</code>
        （其他设备须使用可访问的 HTTPS 地址）
      </p>
      <p>
        配对码自生成起 {pairingCodeLifetimeMs / 60_000}{" "}
        分钟内有效，且只能使用一次。
      </p>
    </div>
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
  busy,
  revoke,
}: {
  local: boolean
  localDevice?: Entry
  devices: Entry[]
  deviceId?: string
  now: number
  disconnected: boolean
  ready: boolean
  busy: boolean
  revoke: (id: string) => void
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
            {selected.id === "local" ? (
              <p className="text-sm text-muted-foreground">
                本机直连无需配对，不可撤销。
              </p>
            ) : (
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      `确认移除「${deviceName(selected)}」？移除后需要重新配对。`
                    )
                  )
                    void revoke(selected.id)
                }}
              >
                移除设备
              </Button>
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
