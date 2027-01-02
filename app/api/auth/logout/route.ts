import { NextResponse } from "next/server"
import { logout } from "@/lib/auth/session"

export const runtime = "nodejs"

export async function POST() {
  await logout()
  return NextResponse.json(
    { ok: true },
    {
      headers: {
        "Cache-Control": "private, no-store, no-transform",
        "X-Content-Type-Options": "nosniff",
      },
    }
  )
}
