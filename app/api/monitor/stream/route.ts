import {
  isLocalMonitorRequest,
  readMonitorSnapshot,
} from "@/lib/monitor/socket"

export const dynamic = "force-dynamic"

/// SSE 推送：服务端每 500ms 向桌面端取增量并即时推给浏览器，网页无需轮询。
export async function GET(request: Request) {
  if (!isLocalMonitorRequest(request)) {
    return new Response(null, { status: 404 })
  }
  const minutes = Number(
    new URL(request.url).searchParams.get("minutes") ?? "5"
  )
  if (![1, 5, 15, 30].includes(minutes)) {
    return new Response(null, { status: 400 })
  }
  const windowMs = minutes * 60_000
  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    async start(controller) {
      let cursor: number | string = 0
      let closed = false
      let busy = false
      const handle: { timer?: ReturnType<typeof setInterval> } = {}

      const send = (event: string, data: unknown) => {
        if (closed) return
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          )
        } catch {
          cleanup()
        }
      }
      const cleanup = () => {
        if (closed) return
        closed = true
        if (handle.timer) clearInterval(handle.timer)
        request.signal.removeEventListener("abort", cleanup)
        try {
          controller.close()
        } catch {
          // 流可能已被对端关闭。
        }
      }
      request.signal.addEventListener("abort", cleanup)

      try {
        const snapshot = JSON.parse(
          await readMonitorSnapshot(windowMs, cursor, request.signal)
        )
        if (closed) return
        cursor = snapshot.cursor ?? snapshot.samples.at(-1)?.time ?? 0
        send("snapshot", snapshot)
      } catch {
        send("snapshot", { running: false, reset: true, samples: [] })
      }

      handle.timer = setInterval(async () => {
        if (closed || request.signal.aborted) return cleanup()
        if (busy) return
        busy = true
        try {
          const snapshot = JSON.parse(
            await readMonitorSnapshot(windowMs, cursor, request.signal)
          )
          if (closed) return
          cursor =
            snapshot.cursor ??
            snapshot.samples.at(-1)?.time ??
            (snapshot.reset ? 0 : cursor)
          if (snapshot.reset) {
            send("snapshot", snapshot)
          } else if (snapshot.samples.length) {
            send("samples", {
              running: snapshot.running,
              intervalMs: snapshot.intervalMs,
              samples: snapshot.samples,
              apps: snapshot.apps,
            })
          } else {
            send("status", {
              running: snapshot.running,
              intervalMs: snapshot.intervalMs,
              apps: snapshot.apps,
            })
          }
        } catch {
          if (!closed) send("status", { running: false, disconnected: true })
        } finally {
          busy = false
        }
      }, 500)
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
