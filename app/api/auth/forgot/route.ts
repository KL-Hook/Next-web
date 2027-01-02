import { NextResponse } from "next/server"
import { authConfig, resendApiKey, siteOrigin } from "@/lib/auth/config"
import { sendResetEmail, MailNotConfigured } from "@/lib/auth/mailer"
import { allowed } from "@/lib/auth/rate-limit"
import { AuthFailure, normalizeEmail } from "@/lib/auth/store"
import { authStore } from "@/lib/auth/session"

export const runtime = "nodejs"

const headers = {
  "Cache-Control": "private, no-store, no-transform",
  "X-Content-Type-Options": "nosniff",
}

// 无论邮箱是否存在都返回相同结果，避免账号枚举；仅对已注册邮箱发信。
export async function POST(request: Request) {
  if (!allowed("forgot"))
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

  let token: string | null
  try {
    token = db.issueReset(email)
  } catch (error) {
    if (error instanceof AuthFailure)
      return NextResponse.json(
        { error: error.reason },
        { status: 429, headers }
      )
    throw error
  }

  // 未注册邮箱：不发信，但响应与成功完全一致。
  if (!token) return NextResponse.json({ ok: true }, { headers })

  const resetLink = `${siteOrigin(request)}/reset-password?token=${encodeURIComponent(token)}`
  try {
    await sendResetEmail(email, resetLink)
  } catch (error) {
    if (error instanceof MailNotConfigured)
      return NextResponse.json(
        { error: "mail_not_configured" },
        { status: 503, headers }
      )
    db.discardResetToken(token)
    return NextResponse.json({ error: "mail_failed" }, { status: 502, headers })
  }

  return NextResponse.json({ ok: true }, { headers })
}
