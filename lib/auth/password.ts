import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto"

// 使用 Node 内置 scrypt（无需第三方依赖）；格式：scrypt$<saltHex>$<hashHex>。
const KEY_LENGTH = 64
const MIN_LENGTH = 8
const MAX_LENGTH = 128

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const derived = scryptSync(password, salt, KEY_LENGTH)
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`
}

export function verifyPassword(
  password: string,
  stored: string | null
): boolean {
  if (!stored) return false
  const parts = stored.split("$")
  if (parts.length !== 3 || parts[0] !== "scrypt") return false
  const salt = Buffer.from(parts[1], "hex")
  const expected = Buffer.from(parts[2], "hex")
  if (salt.length === 0 || expected.length !== KEY_LENGTH) return false
  const actual = scryptSync(password, salt, KEY_LENGTH)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

// 返回错误文案；null 表示通过。至少 8 位且同时包含字母与数字。
export function validatePassword(password: unknown): string | null {
  if (typeof password !== "string") return "请输入密码。"
  if (password.length < MIN_LENGTH) return "密码至少 8 位。"
  if (password.length > MAX_LENGTH) return "密码不能超过 128 位。"
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password))
    return "密码需同时包含字母和数字。"
  return null
}
