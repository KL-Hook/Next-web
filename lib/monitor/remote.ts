import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto"
import { isAbsolute } from "node:path"
import { remoteStore } from "@/lib/monitor/remote-store"

const headers = {
  "Cache-Control": "private, no-store, no-transform",
  "X-Content-Type-Options": "nosniff",
}
const ok = (data: unknown = { ok: true }) => Response.json(data, { headers })
const fail = (status: number) => new Response(null, { status, headers })
const hash = (text: string | Uint8Array) =>
  createHash("sha256").update(text).digest("hex")
const iconHash = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value)

async function decodeIcon(icon: string, data: unknown) {
  if (typeof data !== "string") throw fail(400)
  if (data.length > 32768) throw fail(413)
  const bytes = Buffer.from(data, "base64")
  if (
    bytes.length < 20 ||
    bytes.toString("base64") !== data ||
    hash(bytes) !== icon ||
    bytes.toString("latin1", 0, 4) !== "RIFF" ||
    bytes.readUInt32LE(4) !== bytes.length - 8 ||
    bytes.toString("latin1", 8, 12) !== "WEBP"
  )
    throw fail(400)
  const { default: sharp } = await import("sharp")
  try {
    const image = sharp(bytes, { limitInputPixels: 72 * 72, animated: true })
    const { format, width, height, pages } = await image.metadata()
    if (
      format === "webp" &&
      width === 72 &&
      height === 72 &&
      (pages ?? 1) === 1
    ) {
      await image.raw().toBuffer()
      return bytes
    }
  } catch {
    // 仅有合法文件头不足以证明图像可解码。
  }
  throw fail(400)
}
const random = () => randomBytes(32).toString("base64url")
const sessionSeconds = 12 * 3600
const uuid = (id: unknown): id is string =>
  typeof id === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
    id
  )

function config() {
  const secret = process.env.QT_DASHBOARD_SECRET
  const path = process.env.QT_DASHBOARD_DB
  if (
    !path ||
    !isAbsolute(path) ||
    !secret ||
    secret.trim().length < 24 ||
    secret.length > 512 ||
    new Set(secret.trim()).size < 10
  )
    return
  return { secret, path }
}

type Fields = Record<string, unknown>
function object(value: unknown): value is Fields {
  return !!value && typeof value === "object" && !Array.isArray(value)
}
function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}
const labels = [
  "name",
  "hostname",
  "os",
  "osId",
  "kernel",
  "arch",
  "cpu",
  "appVersion",
]
const counts = ["cores", "threads", "memoryBytes", "diskBytes", "bootTimeMs"]
function device(value: unknown) {
  return (
    object(value) &&
    Object.keys(value).length === labels.length + counts.length &&
    labels.every((key) => {
      const text = value[key]
      return (
        typeof text === "string" && text.length <= 256 && !/\p{Cc}/u.test(text)
      )
    }) &&
    counts.every((key) => integer(value[key]))
  )
}
const sizes = ["memoryUsed", "memoryTotal", "diskUsed", "diskTotal"]
const speeds = [
  "diskReadBytesPerSecond",
  "diskWriteBytesPerSecond",
  "networkReceivedBytesPerSecond",
  "networkTransmittedBytesPerSecond",
]
function sample(value: unknown): value is Record<string, number> {
  return (
    object(value) &&
    Object.keys(value).length === 10 &&
    integer(value.time) &&
    value.time <= Date.now() + 60_000 &&
    typeof value.cpuPercent === "number" &&
    value.cpuPercent >= 0 &&
    value.cpuPercent <= 100 &&
    sizes.every((key) => integer(value[key])) &&
    speeds.every((key) => {
      const rate = value[key]
      return (
        typeof rate === "number" && rate >= 0 && rate <= Number.MAX_SAFE_INTEGER
      )
    })
  )
}
const appText = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 128 &&
  !/\p{Cc}/u.test(value)
function apps(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length <= 50 &&
    value.every(
      (item) =>
        object(item) &&
        Object.keys(item).length === (item.icon === undefined ? 6 : 7) &&
        (item.icon === undefined || iconHash(item.icon)) &&
        appText(item.id) &&
        appText(item.name) &&
        integer(item.todaySeconds) &&
        integer(item.weekSeconds) &&
        integer(item.monthSeconds) &&
        typeof item.running === "boolean"
    )
  )
}

async function body(request: Request): Promise<Fields> {
  const max = 65536
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("content-type") ?? ""
    )
  )
    throw fail(415)
  if (Number(request.headers.get("content-length")) > max) throw fail(413)
  const reader = request.body?.getReader()
  if (!reader) throw fail(400)
  const bytes = new Uint8Array(max)
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (size + value.length > max) {
        void reader.cancel().catch(() => {})
        throw fail(413)
      }
      bytes.set(value, size)
      size += value.length
    }
    const parsed: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size))
    )
    if (object(parsed)) return parsed
  } catch (error) {
    if (error instanceof Response) throw error
  }
  throw fail(400)
}

// 固定桶，不信任客户端传来的转发 IP，也不按任意输入分配内存。
const limits = {
  login: 12,
  logout: 30,
  pair: 30,
  report: 900,
  // 6 台设备各 50 张图，读写分桶并预留重试余量。
  uploadIcon: 600,
  icon: 1200,
  unpair: 60,
  code: 30,
  revoke: 60,
  stream: 60,
}
type Action = keyof typeof limits
const buckets = new Map<Action, { until: number; count: number }>()
function allowed(action: Action) {
  const now = Date.now()
  let bucket = buckets.get(action)
  if (!bucket || bucket.until <= now) {
    bucket = { until: now + 60_000, count: 0 }
    buckets.set(action, bucket)
  }
  return ++bucket.count <= limits[action]
}

let streams = 0
function stream(
  signal: AbortSignal,
  authorized: () => boolean,
  snapshot: () => unknown
) {
  if (streams >= 12) return fail(429)
  const encoder = new TextEncoder()
  let cancel: () => void
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      streams++
      let closed = false
      let previous: string | undefined
      let lastSent = 0
      const cleanup = () => {
        if (closed) return
        closed = true
        streams--
        clearInterval(timer)
        signal.removeEventListener("abort", close)
      }
      const close = () => {
        cleanup()
        controller.close()
      }
      const send = () => {
        try {
          if (signal.aborted || !authorized()) return close()
          if ((controller.desiredSize ?? 0) <= 0) return
          const payload = JSON.stringify(snapshot())
          const now = Date.now()
          if (payload !== previous) {
            controller.enqueue(encoder.encode(`data: ${payload}\n\n`))
            previous = payload
            lastSent = now
          } else if (now - lastSent >= 15_000) {
            controller.enqueue(encoder.encode(": heartbeat\n\n"))
            lastSent = now
          }
        } catch (error) {
          cleanup()
          controller.error(error)
        }
      }
      const timer = setInterval(send, 2000)
      cancel = cleanup
      signal.addEventListener("abort", close)
      send()
    },
    cancel() {
      cancel()
    },
  })
  return new Response(source, {
    headers: {
      ...headers,
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Accel-Buffering": "no",
    },
  })
}

export function dashboard(action: Action) {
  return async function handler(request: Request) {
    const settings = config()
    if (!settings) return fail(404)
    const { path, secret } = settings
    const url = new URL(request.url)
    const host = request.headers.get("host") ?? url.host
    const secure = url.protocol === "https:"
    const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i
    if (
      !secure &&
      !(
        url.protocol === "http:" &&
        loopback.test(host) &&
        loopback.test(url.host)
      )
    )
      return fail(403)
    const origin = request.headers.get("origin")
    const site = request.headers.get("sec-fetch-site")
    if (
      (origin && origin !== `${url.protocol}//${host}`) ||
      (site && site !== "same-origin" && site !== "none")
    )
      return fail(403)
    const name = secure ? "__Host-qt-dashboard" : "qt-dashboard-local"
    const cookie = (value: string, age: number) =>
      `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? "; Secure" : ""}`
    const digest = (value: string) =>
      createHmac("sha256", secret).update(value).digest("hex")
    try {
      const client =
        action === "report" || action === "unpair" || action === "uploadIcon"
      const admin = !client && action !== "login" && action !== "pair"
      const token = request.headers
        .get("authorization")
        ?.match(/^Bearer ([\w-]{43})$/i)?.[1]
      if (client && !token) return fail(401)
      const session = request.headers
        .get("cookie")
        ?.split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith(`${name}=`))
        ?.slice(name.length + 1)
      if (admin && !session) return fail(401)
      if (!admin && !allowed(action)) return fail(429)
      const db = remoteStore(path)
      const sessionHash = digest(`session:${session}`)
      if (admin && !db.authorized(sessionHash)) return fail(401)
      if (admin && !allowed(action)) return fail(429)
      if (action === "icon") {
        const id = url.searchParams.get("id")
        const icon = url.searchParams.get("icon")
        if (!uuid(id) || !iconHash(icon)) return fail(400)
        const bytes = db.icon(id, icon)
        if (!bytes) return fail(404)
        return new Response(
          request.method === "HEAD" ? null : new Uint8Array(bytes),
          {
            headers: {
              ...headers,
              "Content-Type": "image/webp",
              "Cache-Control": "private, max-age=300, no-transform",
              Vary: "Cookie",
            },
          }
        )
      }
      if (action === "stream") {
        const id = url.searchParams.get("id")
        if (id !== null && !uuid(id)) return fail(400)
        if (request.method === "HEAD") return new Response(null, { headers })
        return stream(
          request.signal,
          () => {
            const current = config()
            return (
              current?.path === path &&
              current.secret === secret &&
              db.authorized(sessionHash)
            )
          },
          () => db.snapshot(id)
        )
      }
      if (action === "logout") {
        db.logout(sessionHash)
        const result = ok()
        result.headers.set("Set-Cookie", cookie("", 0))
        return result
      }
      if (action === "code") {
        const code = randomBytes(16).toString("hex")
        db.issue(digest(`code:${code}`))
        return ok({ code })
      }
      const data = await body(request)
      if (action === "login") {
        if (
          typeof data.secret !== "string" ||
          !timingSafeEqual(
            Buffer.from(hash(data.secret)),
            Buffer.from(hash(secret))
          )
        )
          return fail(401)
        const value = random()
        db.login(digest(`session:${value}`), Date.now() + sessionSeconds * 1000)
        const result = ok()
        result.headers.set("Set-Cookie", cookie(value, sessionSeconds))
        return result
      }
      if (action === "pair") {
        if (!device(data.device) || typeof data.code !== "string" || !data.code)
          return fail(400)
        const id = randomUUID()
        const credential = random()
        const status = db.pair(
          digest(`code:${data.code}`),
          id,
          hash(credential),
          JSON.stringify(data.device)
        )
        return status === 200 ? ok({ id, token: credential }) : fail(status)
      }
      if (!uuid(data.id)) return fail(400)
      if (action === "revoke") {
        if (!db.authorized(sessionHash)) return fail(401)
        return db.remove(data.id, null) ? ok() : fail(404)
      }
      if (!token) return fail(401)
      if (action === "unpair")
        return db.remove(data.id, hash(token)) ? ok() : fail(401)
      if (action === "uploadIcon") {
        if (!iconHash(data.icon)) return fail(400)
        const credential = hash(token)
        const access = db.iconAccess(data.id, credential, data.icon)
        if (access !== 200) return fail(access)
        const bytes = await decodeIcon(data.icon, data.data)
        const status = db.saveIcon(data.id, credential, data.icon, bytes)
        return status === 200 ? ok() : fail(status)
      }
      const { intervalSeconds } = data
      if (
        !integer(intervalSeconds) ||
        ![5, 10, 30].includes(intervalSeconds) ||
        (data.device !== undefined && !device(data.device)) ||
        (data.sample !== null && !sample(data.sample)) ||
        (data.apps !== undefined && !apps(data.apps))
      )
        return fail(400)
      const missingIcons = db.report(
        data.id,
        hash(token),
        data.device ? JSON.stringify(data.device) : null,
        intervalSeconds,
        data.sample,
        data.apps === undefined ? null : JSON.stringify(data.apps)
      )
      if (!missingIcons) return fail(401)
      return missingIcons.length ? ok({ ok: true, missingIcons }) : ok()
    } catch (error) {
      return error instanceof Response ? error : fail(503)
    }
  }
}
