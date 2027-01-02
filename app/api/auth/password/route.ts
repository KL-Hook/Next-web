import { NextResponse } from "next/server"
import { allowed } from "@/lib/auth/rate-limit"
import { validatePassword } from "@/lib/auth/password"
import { AuthFailure } from "@/lib/auth/store"
import { authStore, currentUser } from "@/lib/auth/session"

export const runtime = "nodejs"

const headers = {
  "Cache-Control": "private, no-store, no-transform",
  "X-Content-Type-Options": "nosniff",
}

// 已登录用户设置/修改密码；首次设置无需原密码，修改时必须验证原密码。
export async function POST(request: Request) {
  if (!allowed("password"))
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers }
    )

  const user = await currentUser()
  if (!user)
    return NextResponse.json(
      { error: "unauthorized" },
      { status: 401, headers }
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
  const fields = body as { currentPassword?: unknown; newPassword?: unknown }
  const newPassword =
    typeof fields?.newPassword === "string" ? fields.newPassword : ""
  const strengthError = validatePassword(newPassword)
  if (strengthError)
    return NextResponse.json(
      { error: "weak_password", message: strengthError },
      { status: 400, headers }
    )

  const db = authStore()
  if (!db)
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers })

  try {
    db.setPassword(
      user.id,
      newPassword,
      typeof fields?.currentPassword === "string"
        ? fields.currentPassword
        : undefined
    )
    return NextResponse.json({ ok: true }, { headers })
  } catch (error) {
    if (error instanceof AuthFailure && error.reason === "invalid_password")
      return NextResponse.json(
        { error: "invalid_password" },
        { status: 401, headers }
      )
    throw error
  }
}
