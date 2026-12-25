import { createConnection } from "node:net"
import { homedir } from "node:os"
import { join } from "node:path"

const windows = process.platform === "win32"
export const monitorSocketPath = windows
  ? String.raw`\\.\pipe\qt-hook-dev-monitor-window-v1`
  : join(homedir(), ".qt-hook-dev", "monitor-window.sock")

export function isLocalMonitorRequest(request: Request) {
  return (
    process.env.NODE_ENV === "development" &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(
      request.headers.get("host") ?? ""
    ) &&
    request.headers.get("sec-fetch-site") === "same-origin"
  )
}

export function exchangeMonitorRequest(
  query: Buffer,
  limit: number,
  signal: AbortSignal,
  path = monitorSocketPath,
  framed = windows
) {
  return new Promise<Buffer>((resolve, reject) => {
    const socket = createConnection({ path, signal })
    const chunks: Buffer[] = []
    let size = 0
    const header = Buffer.alloc(4)
    let headerSize = 0
    let expected = 0
    socket.once("connect", () => socket.write(query))
    socket.setTimeout(1500, () => socket.destroy(new Error("读取超时")))
    socket.on("data", (chunk: Buffer) => {
      if (framed && headerSize < header.length) {
        const copied = chunk.copy(header, headerSize)
        headerSize += copied
        if (headerSize < header.length) return
        expected = header.readUInt32LE()
        chunk = chunk.subarray(copied)
      }
      size += chunk.length
      if (size > limit || (framed && (expected > limit || size > expected))) {
        socket.destroy(new Error("监控响应长度无效"))
        return
      }
      if (chunk.length) chunks.push(chunk)
      if (framed && size === expected) {
        resolve(Buffer.concat(chunks, size))
        socket.destroy()
      }
    })
    socket.on("error", reject)
    socket.on("end", () => {
      if (!framed) resolve(Buffer.concat(chunks, size))
    })
    socket.on("close", () => reject(new Error("监控连接提前关闭")))
  })
}

export async function readMonitorSnapshot(
  windowMs: number,
  after: number | string,
  signal: AbortSignal
) {
  const query = Buffer.alloc(16)
  query.writeBigUInt64LE(BigInt(windowMs))
  // 桌面端返回字符串游标时，才在请求窗口的最高位标记序号模式。
  if (typeof after === "string") query[7] |= 0x80
  query.writeBigUInt64LE(BigInt(after), 8)
  const data = await exchangeMonitorRequest(query, 1024 * 1024, signal)
  if (!data.length) throw new Error("未收到监控快照")
  return data.toString("utf8")
}

export function readMonitorIcon(icon: string, signal: AbortSignal) {
  // 保留全 1 的时间窗口作为图标请求标记，游标为零，随后是 ASCII 摘要。
  const query = Buffer.alloc(80)
  query.fill(0xff, 0, 8)
  query.write(icon, 16, "ascii")
  return exchangeMonitorRequest(query, 24 * 1024, signal)
}
