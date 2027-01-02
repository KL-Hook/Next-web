import { NextResponse } from "next/server"
import { authConfig } from "@/lib/auth/config"
import { allowed } from "@/lib/auth/rate-limit"
import { AuthFailure, normalizeEmail } from "@/lib/auth/store"
import { authStore, setSessionCookie } from "@/lib/auth/session"

export const runtime = "nodejs"

const headers = {
  "Cache-Control": "private, no-store, no-transform",
  "X-Content-Type-Options": "nosniff",
}

export async function POST(request: Request) {
  if (!allowed("verify"))
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers }
    )

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: "invalid_request" },
      { status: 400, headers }
    )
  }
  const fields = body as { email?: unknown; code?: unknown } | null
  const email = normalizeEmail(fields?.email)
  const code =
    typeof fields?.code === "string" && /^\d{6}$/.test(fields.code)
      ? fields.code
      : null
  if (!email || !code)
    return NextResponse.json(
      { error: "invalid_input" },
      { status: 400, headers }
    )

  if (!authConfig())
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers })

  const db = authStore()
  if (!db)
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers })

  try {
    const { user, token } = db.verifyCode(email, code)
    await setSessionCookie(token)
    return NextResponse.json({ user }, { headers })
  } catch (error) {
    if (error instanceof AuthFailure)
      return NextResponse.json(
        { error: error.reason },
        { status: 401, headers }
      )
    throw error
  }
}
