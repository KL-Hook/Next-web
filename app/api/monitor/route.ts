import {
  isLocalMonitorRequest,
  readMonitorSnapshot,
} from "@/lib/monitor/socket"

export async function GET(request: Request) {
  if (!isLocalMonitorRequest(request)) {
    return new Response(null, { status: 404 })
  }
  const headers = { "Cache-Control": "no-store" }
  const params = new URL(request.url).searchParams
  const minutes = Number(params.get("minutes") ?? "30")
  const after = Number(params.get("after") ?? "0")
  if (
    ![1, 5, 15, 30].includes(minutes) ||
    !Number.isSafeInteger(after) ||
    after < 0
  ) {
    return new Response(null, { status: 400, headers })
  }
  try {
    const snapshot = await readMonitorSnapshot(
      minutes * 60_000,
      after,
      request.signal
    )
    return new Response(snapshot, {
      headers: { ...headers, "Content-Type": "application/json" },
    })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
