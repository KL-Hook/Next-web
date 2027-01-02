import { isAbsolute } from "node:path"

// 认证体系复用看板的密钥与数据库路径；密钥校验规则与 remote.ts 保持一致。
export function authConfig() {
  const secret = process.env.QT_DASHBOARD_SECRET?.trim()
  const dbPath = process.env.QT_DASHBOARD_DB
  if (
    !dbPath ||
    !isAbsolute(dbPath) ||
    !secret ||
    secret.length < 24 ||
    secret.length > 512 ||
    new Set(secret).size < 10
  )
    return null
  return { secret, dbPath }
}

export function resendApiKey(): string | null {
  const key = process.env.RESEND_API_KEY?.trim()
  return key && key.startsWith("re_") ? key : null
}

export function mailFrom(): string {
  return process.env.RESEND_FROM?.trim() || "QT-Hook <noreply@hook.top>"
}

// 邮件链接必须是用户可访问的站点地址；优先 SITE_URL，其次按 CDN/反代头推导。
export function siteOrigin(request: Request): string {
  const explicit = process.env.SITE_URL?.trim()
  if (explicit) return explicit.replace(/\/+$/, "")
  const forwarded = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    .trim()
  const proto = forwarded || "https"
  const host = request.headers.get("host")?.trim()
  if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) return `${proto}://${host}`
  return "https://hook.top"
}
