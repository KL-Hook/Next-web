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
  if (!allowed("login"))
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
  const fields = body as { email?: unknown; password?: unknown } | null
  const email = normalizeEmail(fields?.email)
  const password = typeof fields?.password === "string" ? fields.password : ""
  if (!email || !password)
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
    const { user, token } = db.login(email, password)
    await setSessionCookie(token)
    return NextResponse.json({ user }, { headers })
  } catch (error) {
    if (error instanceof AuthFailure) {
      const status = error.reason === "no_password" ? 409 : 401
      return NextResponse.json({ error: error.reason }, { status, headers })
    }
    throw error
  }
}
