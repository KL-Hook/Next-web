import { NextResponse } from "next/server"
import { allowed } from "@/lib/auth/rate-limit"
import { validatePassword } from "@/lib/auth/password"
import { AuthFailure } from "@/lib/auth/store"
import { authStore, setSessionCookie } from "@/lib/auth/session"

export const runtime = "nodejs"

const headers = {
  "Cache-Control": "private, no-store, no-transform",
  "X-Content-Type-Options": "nosniff",
}

export async function POST(request: Request) {
  if (!allowed("reset"))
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
  const fields = body as { token?: unknown; password?: unknown } | null
  const token = typeof fields?.token === "string" ? fields.token : ""
  const password = typeof fields?.password === "string" ? fields.password : ""
  if (!token)
    return NextResponse.json(
      { error: "invalid_reset_token" },
      { status: 400, headers }
    )
  const strengthError = validatePassword(password)
  if (strengthError)
    return NextResponse.json(
      { error: "weak_password", message: strengthError },
      { status: 400, headers }
    )

  const db = authStore()
  if (!db)
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers })

  try {
    const { user, token: sessionToken } = db.consumeReset(token, password)
    await setSessionCookie(sessionToken)
    return NextResponse.json({ user }, { headers })
  } catch (error) {
    if (error instanceof AuthFailure && error.reason === "invalid_reset_token")
      return NextResponse.json(
        { error: "invalid_reset_token" },
        { status: 400, headers }
      )
    throw error
  }
}
