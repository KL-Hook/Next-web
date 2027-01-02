import { cookies } from "next/headers"
import { authConfig } from "@/lib/auth/config"
import {
  createAuthStore,
  type AuthStore,
  type AuthUser,
} from "@/lib/auth/store"

export const SESSION_COOKIE = "qt_session"
const SESSION_MAX_AGE = 30 * 24 * 60 * 60

type GlobalAuth = { store?: AuthStore; key?: string }
const globalAuth = globalThis as unknown as { __qtAuth?: GlobalAuth }

function store(): AuthStore | null {
  const config = authConfig()
  if (!config) return null
  const key = `${config.dbPath}:${config.secret.slice(0, 8)}`
  const current = globalAuth.__qtAuth
  if (current?.store && current.key === key) return current.store
  const next = createAuthStore(config.dbPath, config.secret)
  globalAuth.__qtAuth = { store: next, key }
  return next
}

export function authStore(): AuthStore | null {
  return store()
}

export async function setSessionCookie(token: string) {
  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  })
}

export async function clearSessionCookie() {
  const jar = await cookies()
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  })
}

export async function currentUser(): Promise<AuthUser | null> {
  const db = store()
  if (!db) return null
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return null
  return db.userForToken(token)
}

// 供非 next/headers 上下文（如路由工厂与单元测试）直接从请求头校验会话。
export function sessionUserFromRequest(request: Request): AuthUser | null {
  const db = store()
  if (!db) return null
  const header = request.headers.get("cookie")
  if (!header) return null
  for (const part of header.split(";")) {
    const index = part.indexOf("=")
    if (index < 0) continue
    if (part.slice(0, index).trim() !== SESSION_COOKIE) continue
    const token = part.slice(index + 1).trim()
    return token ? db.userForToken(token) : null
  }
  return null
}

export async function logout() {
  const db = store()
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  db?.logout(token ?? "")
  await clearSessionCookie()
}
