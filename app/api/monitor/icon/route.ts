import { createHash } from "node:crypto"
import { isLocalMonitorRequest, readMonitorIcon } from "@/lib/monitor/socket"

export async function GET(request: Request) {
  if (!isLocalMonitorRequest(request))
    return new Response(null, { status: 404 })
  const icon = new URL(request.url).searchParams.get("icon") ?? ""
  if (!/^[0-9a-f]{64}$/.test(icon)) return new Response(null, { status: 400 })
  try {
    const bytes = await readMonitorIcon(icon, request.signal)
    if (
      !bytes.length ||
      createHash("sha256").update(bytes).digest("hex") !== icon
    )
      return new Response(null, { status: 404 })
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch {
    return new Response(null, { status: 503 })
  }
}
