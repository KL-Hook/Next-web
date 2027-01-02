import { NextResponse } from "next/server"
import { currentUser } from "@/lib/auth/session"

export const runtime = "nodejs"

export async function GET() {
  const user = await currentUser()
  if (!user)
    return NextResponse.json(
      { error: "unauthorized" },
      {
        status: 401,
        headers: {
          "Cache-Control": "private, no-store, no-transform",
          "X-Content-Type-Options": "nosniff",
        },
      }
    )
  return NextResponse.json(
    { user },
    {
      headers: {
        "Cache-Control": "private, no-store, no-transform",
        "X-Content-Type-Options": "nosniff",
      },
    }
  )
}
