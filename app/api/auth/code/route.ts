import { NextResponse } from "next/server"
import { authConfig, resendApiKey } from "@/lib/auth/config"
import { sendCodeEmail, MailNotConfigured } from "@/lib/auth/mailer"
import { allowed } from "@/lib/auth/rate-limit"
import { AuthFailure, normalizeEmail } from "@/lib/auth/store"
import { authStore } from "@/lib/auth/session"

export const runtime = "nodejs"

const headers = {
  "Cache-Control": "private, no-store, no-transform",
  "X-Content-Type-Options": "nosniff",
}

export async function POST(request: Request) {
  if (!allowed("code"))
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
  const email = normalizeEmail((body as { email?: unknown } | null)?.email)
  if (!email)
    return NextResponse.json(
      { error: "invalid_email" },
      { status: 400, headers }
    )

  if (!authConfig() || !resendApiKey())
    return NextResponse.json(
      { error: "mail_not_configured" },
      { status: 503, headers }
    )

  const db = authStore()
  if (!db)
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers })

  let code: string
  try {
    code = db.issueCode(email)
  } catch (error) {
    if (error instanceof AuthFailure)
      return NextResponse.json(
        { error: error.reason },
        { status: 429, headers }
      )
    throw error
  }

  try {
    await sendCodeEmail(email, code)
  } catch (error) {
    if (error instanceof MailNotConfigured)
      return NextResponse.json(
        { error: "mail_not_configured" },
        { status: 503, headers }
      )
    // 邮件发送失败时作废本次验证码，避免用户在未收到邮件时反复尝试。
    db.discardCode(email)
    return NextResponse.json({ error: "mail_failed" }, { status: 502, headers })
  }

  return NextResponse.json({ ok: true }, { headers })
}
