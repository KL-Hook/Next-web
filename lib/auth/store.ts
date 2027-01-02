import { closeSync, openSync } from "node:fs"
import {
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto"
import { isAbsolute } from "node:path"

import { hashPassword, verifyPassword } from "@/lib/auth/password"

// 与看板库共用同一个 SQLite 文件，表名统一 auth_ 前缀；
// 两个连接各自设置 busy_timeout，低并发注册场景不会互相阻塞。
type Value = string | number | Uint8Array | null
type Row = Record<string, Value>
type Statement = {
  run(...values: Value[]): { changes: number }
  get(...values: Value[]): Row | undefined | null
  all(...values: Value[]): Row[]
}
type Database = {
  exec(sql: string): void
  prepare(sql: string): Statement
  close(): void
}

const CODE_TTL_MS = 10 * 60_000
const SESSION_TTL_MS = 30 * 24 * 60 * 60_000
const RESET_TOKEN_TTL_MS = 30 * 60_000
const RESEND_COOLDOWN_MS = 60_000
const MAX_SENDS_PER_DAY = 10
const MAX_RESET_SENDS_PER_DAY = 5
const MAX_ATTEMPTS = 5

export type AuthUser = {
  id: string
  email: string
  hasPassword: boolean
}
export type AuthError =
  | "cooldown"
  | "rate_limited"
  | "invalid_code"
  | "expired_code"
  | "too_many_attempts"
  | "invalid_credentials"
  | "no_password"
  | "invalid_password"
  | "invalid_reset_token"

export class AuthFailure extends Error {
  constructor(readonly reason: AuthError) {
    super(reason)
  }
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null
  const email = value.trim().toLowerCase()
  if (
    email.length < 3 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    return null
  return email
}

function openDatabase(path: string): Database {
  type Constructor = new (path: string) => Database
  const SQLite = process.versions.bun
    ? (process.getBuiltinModule("bun:sqlite") as { Database: Constructor })
        .Database
    : (process.getBuiltinModule("node:sqlite") as { DatabaseSync: Constructor })
        .DatabaseSync
  closeSync(openSync(path, "a", 0o600))
  const db = new SQLite(path)
  db.exec(`
    PRAGMA busy_timeout=2000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS auth_users(
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      createdAt INTEGER NOT NULL,
      lastLoginAt INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS auth_codes(
      email TEXT PRIMARY KEY,
      hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires INTEGER NOT NULL,
      createdAt INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS auth_code_sends(
      email TEXT NOT NULL,
      time INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_code_sends_time ON auth_code_sends(email, time);
    CREATE TABLE IF NOT EXISTS auth_sessions(
      hash TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL,
      createdAt INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS auth_reset_tokens(
      hash TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL,
      createdAt INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS auth_reset_sends(
      email TEXT NOT NULL,
      time INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_reset_sends_time
      ON auth_reset_sends(email, time);
  `)
  // 旧库平滑迁移：auth_users 早期版本没有 password 列，幂等补列，无需删库。
  const columns = db.prepare("PRAGMA table_info(auth_users)").all()
  if (!columns.some((column) => column.name === "password"))
    db.exec("ALTER TABLE auth_users ADD COLUMN password TEXT")
  return db
}

export type AuthStore = ReturnType<typeof createAuthStore>

export function createAuthStore(path: string, secret: string) {
  if (!isAbsolute(path)) throw new Error("AUTH_DB_PATH_MUST_BE_ABSOLUTE")
  const db = openDatabase(path)
  const statements = new Map<string, Statement>()
  function sql(text: string) {
    let statement = statements.get(text)
    if (!statement) {
      statement = db.prepare(text)
      statements.set(text, statement)
    }
    return statement
  }
  const codeHash = (email: string, code: string) =>
    createHmac("sha256", secret)
      .update(`auth-code:v1:${email}:${code}`)
      .digest("hex")
  const tokenHash = (token: string) =>
    createHmac("sha256", secret)
      .update(`auth-session:v1:${token}`)
      .digest("hex")
  const resetTokenHash = (token: string) =>
    createHmac("sha256", secret).update(`auth-reset:v1:${token}`).digest("hex")

  const userFromRow = (row: Row): AuthUser => ({
    id: String(row.id),
    email: String(row.email),
    hasPassword: row.password != null,
  })

  function createSession(userId: string, now: number): string {
    const token = randomBytes(32).toString("base64url")
    sql(
      "INSERT INTO auth_sessions(hash, userId, expires, createdAt) VALUES(?,?,?,?)"
    ).run(tokenHash(token), userId, now + SESSION_TTL_MS, now)
    return token
  }

  let nextCleanup = 0
  function cleanup(now: number) {
    if (now < nextCleanup) return
    sql("DELETE FROM auth_codes WHERE expires < ?").run(now)
    sql("DELETE FROM auth_sessions WHERE expires < ?").run(now)
    sql("DELETE FROM auth_reset_tokens WHERE expires < ?").run(now)
    sql("DELETE FROM auth_code_sends WHERE time < ?").run(now - 24 * 3_600_000)
    sql("DELETE FROM auth_reset_sends WHERE time < ?").run(now - 24 * 3_600_000)
    nextCleanup = now + 60_000
  }

  return {
    path,
    close: () => db.close(),

    // 返回新验证码；cooldown/限额时抛 AuthFailure，不泄露邮箱是否存在。
    issueCode(rawEmail: string, now = Date.now()): string {
      const email = normalizeEmail(rawEmail)
      if (!email) throw new Error("INVALID_EMAIL")
      cleanup(now)
      const previous = sql(
        "SELECT createdAt FROM auth_codes WHERE email=?"
      ).get(email)
      if (previous && now - Number(previous.createdAt) < RESEND_COOLDOWN_MS)
        throw new AuthFailure("cooldown")
      const dayAgo = now - 24 * 3_600_000
      const sentToday =
        Number(
          sql(
            "SELECT COUNT(*) AS n FROM auth_code_sends WHERE email=? AND time>?"
          ).get(email, dayAgo)?.n ?? 0
        ) + 1
      if (sentToday > MAX_SENDS_PER_DAY) throw new AuthFailure("rate_limited")
      const code = String(randomInt(100_000, 1_000_000))
      const hash = codeHash(email, code)
      sql(
        `INSERT INTO auth_codes(email, hash, attempts, expires, createdAt)
         VALUES(?,?,0,?,?)
         ON CONFLICT(email) DO UPDATE SET
           hash=excluded.hash, attempts=0, expires=excluded.expires,
           createdAt=excluded.createdAt`
      ).run(email, hash, now + CODE_TTL_MS, now)
      sql("INSERT INTO auth_code_sends(email, time) VALUES(?,?)").run(
        email,
        now
      )
      return code
    },

    // 校验验证码；成功后创建/更新用户并返回会话 token（仅一次明文）。
    verifyCode(
      rawEmail: string,
      code: string,
      now = Date.now()
    ): { user: AuthUser; token: string } {
      const email = normalizeEmail(rawEmail)
      if (!email) throw new Error("INVALID_EMAIL")
      cleanup(now)
      const row = sql(
        "SELECT hash, attempts, expires FROM auth_codes WHERE email=?"
      ).get(email)
      if (!row) throw new AuthFailure("expired_code")
      if (now > Number(row.expires)) {
        sql("DELETE FROM auth_codes WHERE email=?").run(email)
        throw new AuthFailure("expired_code")
      }
      if (Number(row.attempts) >= MAX_ATTEMPTS) {
        sql("DELETE FROM auth_codes WHERE email=?").run(email)
        throw new AuthFailure("too_many_attempts")
      }
      const expected = Buffer.from(String(row.hash))
      const provided = Buffer.from(codeHash(email, code))
      if (
        expected.length !== provided.length ||
        !timingSafeEqual(expected, provided)
      ) {
        sql("UPDATE auth_codes SET attempts=attempts+1 WHERE email=?").run(
          email
        )
        throw new AuthFailure("invalid_code")
      }

      sql("DELETE FROM auth_codes WHERE email=?").run(email)
      const existing = sql("SELECT id FROM auth_users WHERE email=?").get(email)
      let userId: string
      if (existing) {
        userId = String(existing.id)
        sql("UPDATE auth_users SET lastLoginAt=? WHERE id=?").run(now, userId)
      } else {
        userId = randomUUID()
        sql(
          "INSERT INTO auth_users(id, email, createdAt, lastLoginAt) VALUES(?,?,?,?)"
        ).run(userId, email, now, now)
      }
      const token = createSession(userId, now)
      const userRow = sql(
        "SELECT id, email, password FROM auth_users WHERE id=?"
      ).get(userId)
      return { user: userFromRow(userRow!), token }
    },

    userForToken(token: string, now = Date.now()): AuthUser | null {
      if (!token) return null
      const row = sql(
        `SELECT u.id, u.email, u.password, s.expires
         FROM auth_sessions s JOIN auth_users u ON u.id=s.userId
         WHERE s.hash=?`
      ).get(tokenHash(token))
      if (!row) return null
      if (now > Number(row.expires)) {
        sql("DELETE FROM auth_sessions WHERE hash=?").run(tokenHash(token))
        return null
      }
      return userFromRow(row)
    },

    // 邮箱 + 密码登录；用户不存在与密码错误统一返回 invalid_credentials。
    login(
      rawEmail: string,
      password: string,
      now = Date.now()
    ): { user: AuthUser; token: string } {
      const email = normalizeEmail(rawEmail)
      if (!email) throw new Error("INVALID_EMAIL")
      cleanup(now)
      const row = sql(
        "SELECT id, email, password FROM auth_users WHERE email=?"
      ).get(email)
      if (!row || !row.password) throw new AuthFailure("invalid_credentials")
      if (!verifyPassword(password, String(row.password)))
        throw new AuthFailure("invalid_credentials")
      const userId = String(row.id)
      sql("UPDATE auth_users SET lastLoginAt=? WHERE id=?").run(now, userId)
      const token = createSession(userId, now)
      return { user: userFromRow(row), token }
    },

    // 已登录用户设置/修改密码；已有密码时必须提供原密码。
    setPassword(
      userId: string,
      newPassword: string,
      currentPassword?: string
    ): void {
      const row = sql("SELECT password FROM auth_users WHERE id=?").get(userId)
      if (!row) throw new AuthFailure("invalid_credentials")
      if (
        row.password &&
        !verifyPassword(currentPassword ?? "", String(row.password))
      )
        throw new AuthFailure("invalid_password")
      sql("UPDATE auth_users SET password=? WHERE id=?").run(
        hashPassword(newPassword),
        userId
      )
    },

    // 发起密码重置：限流同验证码；用户不存在时返回 null（路由仍统一响应）。
    issueReset(rawEmail: string, now = Date.now()): string | null {
      const email = normalizeEmail(rawEmail)
      if (!email) throw new Error("INVALID_EMAIL")
      cleanup(now)
      const previous = sql(
        "SELECT time FROM auth_reset_sends WHERE email=? ORDER BY time DESC LIMIT 1"
      ).get(email)
      if (previous && now - Number(previous.time) < RESEND_COOLDOWN_MS)
        throw new AuthFailure("cooldown")
      const dayAgo = now - 24 * 3_600_000
      const sentToday =
        Number(
          sql(
            "SELECT COUNT(*) AS n FROM auth_reset_sends WHERE email=? AND time>?"
          ).get(email, dayAgo)?.n ?? 0
        ) + 1
      if (sentToday > MAX_RESET_SENDS_PER_DAY)
        throw new AuthFailure("rate_limited")
      const user = sql("SELECT id FROM auth_users WHERE email=?").get(email)
      sql("INSERT INTO auth_reset_sends(email, time) VALUES(?,?)").run(
        email,
        now
      )
      if (!user) return null
      const userId = String(user.id)
      // 同一用户只保留最新一封重置邮件，旧链接立即失效。
      sql("DELETE FROM auth_reset_tokens WHERE userId=?").run(userId)
      const token = randomBytes(32).toString("base64url")
      sql(
        "INSERT INTO auth_reset_tokens(hash, userId, expires, createdAt) VALUES(?,?,?,?)"
      ).run(resetTokenHash(token), userId, now + RESET_TOKEN_TTL_MS, now)
      return token
    },

    // 消费重置令牌：改密、作废旧会话、签发新会话（令牌仅一次有效）。
    consumeReset(
      token: string,
      newPassword: string,
      now = Date.now()
    ): { user: AuthUser; token: string } {
      if (!token) throw new AuthFailure("invalid_reset_token")
      cleanup(now)
      const row = sql(
        `SELECT u.id, u.email, r.expires
         FROM auth_reset_tokens r JOIN auth_users u ON u.id=r.userId
         WHERE r.hash=?`
      ).get(resetTokenHash(token))
      if (!row || now > Number(row.expires))
        throw new AuthFailure("invalid_reset_token")
      const userId = String(row.id)
      sql("DELETE FROM auth_reset_tokens WHERE hash=?").run(
        resetTokenHash(token)
      )
      sql("UPDATE auth_users SET password=?, lastLoginAt=? WHERE id=?").run(
        hashPassword(newPassword),
        now,
        userId
      )
      // 重置密码后吊销该用户全部既有会话，再为当前浏览器签发新会话。
      sql("DELETE FROM auth_sessions WHERE userId=?").run(userId)
      const newToken = createSession(userId, now)
      const userRow = sql(
        "SELECT id, email, password FROM auth_users WHERE id=?"
      ).get(userId)
      return { user: userFromRow(userRow!), token: newToken }
    },

    discardResetToken(token: string) {
      if (!token) return
      sql("DELETE FROM auth_reset_tokens WHERE hash=?").run(
        resetTokenHash(token)
      )
    },

    logout(token: string) {
      if (!token) return
      sql("DELETE FROM auth_sessions WHERE hash=?").run(tokenHash(token))
    },

    discardCode(email: string) {
      sql("DELETE FROM auth_codes WHERE email=?").run(email)
    },
  }
}
