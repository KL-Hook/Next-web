import { createConnection } from "node:net"
import { homedir } from "node:os"
import { join } from "node:path"

export const monitorSocketPath = join(
  homedir(),
  ".qt-hook-dev",
  "monitor-window.sock"
)

export function isLocalMonitorRequest(request: Request) {
  return (
    process.env.NODE_ENV === "development" &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(
      request.headers.get("host") ?? ""
    ) &&
    request.headers.get("sec-fetch-site") === "same-origin"
  )
}

function exchange(query: Buffer, limit: number, signal: AbortSignal) {
  return new Promise<Buffer>((resolve, reject) => {
    const socket = createConnection({ path: monitorSocketPath, signal })
    const chunks: Buffer[] = []
    let size = 0
    socket.once("connect", () => socket.write(query))
    socket.setTimeout(1500, () => socket.destroy(new Error("读取超时")))
    socket.on("data", (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) socket.destroy(new Error("监控响应过大"))
      else chunks.push(chunk)
    })
    socket.on("error", reject)
    socket.on("end", () => resolve(Buffer.concat(chunks)))
  })
}

export async function readMonitorSnapshot(
  windowMs: number,
  after: number,
  signal: AbortSignal
) {
  const query = Buffer.alloc(16)
  query.writeBigUInt64LE(BigInt(windowMs))
  query.writeBigUInt64LE(BigInt(after), 8)
  const data = await exchange(query, 1024 * 1024, signal)
  if (!data.length) throw new Error("未收到监控快照")
  return data.toString("utf8")
}

export function readMonitorIcon(icon: string, signal: AbortSignal) {
  // 保留全 1 的时间窗口作为图标请求标记，游标为零，随后是 ASCII 摘要。
  const query = Buffer.alloc(80)
  query.fill(0xff, 0, 8)
  query.write(icon, 16, "ascii")
  return exchange(query, 24 * 1024, signal)
}
