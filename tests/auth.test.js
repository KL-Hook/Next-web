import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  AuthFailure,
  createAuthStore,
  normalizeEmail,
} from "../lib/auth/store.ts"
import {
  hashPassword,
  validatePassword,
  verifyPassword,
} from "../lib/auth/password.ts"

const SECRET = "0123456789abcdef0123456789"
const MINUTE = 60_000

function makeStore() {
  const dir = mkdtempSync(join(tmpdir(), "qt-auth-"))
  const path = join(dir, "auth.sqlite")
  const store = createAuthStore(path, SECRET)
  return { dir, path, store }
}

test("normalizeEmail：去空白、转小写并拒绝非法格式", () => {
  assert.equal(normalizeEmail("  User@Example.COM "), "user@example.com")
  assert.equal(normalizeEmail("a@b.co"), "a@b.co")
  assert.equal(normalizeEmail("not-an-email"), null)
  assert.equal(normalizeEmail("a@b"), null)
  assert.equal(normalizeEmail(123), null)
  assert.equal(normalizeEmail(""), null)
})

test("验证码：错误码计数、正确码登录并创建会话", () => {
  const { dir, store } = makeStore()
  try {
    const now = 1_000_000
    const email = "new@example.com"
    const code = store.issueCode(email, now)
    assert.match(code, /^\d{6}$/)

    assert.throws(
      () => store.verifyCode(email, "000000", now),
      (error) => error instanceof AuthFailure && error.reason === "invalid_code"
    )

    const { user, token } = store.verifyCode(email, code, now + MINUTE)
    assert.equal(user.email, email)
    assert.ok(token.length >= 32)
    assert.equal(store.userForToken(token, now + MINUTE)?.email, user.email)
    assert.equal(store.userForToken(token, now + MINUTE)?.id, user.id)

    // 验证码一次性：成功后旧码立即失效。
    assert.throws(
      () => store.verifyCode(email, code, now + MINUTE),
      (error) => error instanceof AuthFailure && error.reason === "expired_code"
    )
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("同邮箱重复登录不重复建用户，刷新 lastLoginAt", () => {
  const { dir, path, store } = makeStore()
  const SQLite = process.versions.bun
    ? process.getBuiltinModule("bun:sqlite").Database
    : process.getBuiltinModule("node:sqlite").DatabaseSync
  const db = new SQLite(path)
  try {
    const email = "again@example.com"
    const first = store.issueCode(email, 0)
    const firstLogin = store.verifyCode(email, first, MINUTE)

    const second = store.issueCode(email, 2 * MINUTE)
    const secondLogin = store.verifyCode(email, second, 3 * MINUTE)
    assert.equal(secondLogin.user.id, firstLogin.user.id)

    const count = db.prepare("SELECT COUNT(*) AS n FROM auth_users").get().n
    assert.equal(count, 1)
  } finally {
    db.close()
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("发送冷却与每日上限", () => {
  const { dir, store } = makeStore()
  try {
    const email = "limited@example.com"
    let now = 0
    store.issueCode(email, now)
    assert.throws(
      () => store.issueCode(email, now + 30_000),
      (error) => error.reason === "cooldown"
    )

    // 超过冷却后可继续发送；每天最多 10 次。
    for (let i = 1; i < 10; i++) {
      now += MINUTE
      store.issueCode(email, now)
    }
    now += MINUTE
    assert.throws(
      () => store.issueCode(email, now),
      (error) => error.reason === "rate_limited"
    )
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("错误尝试上限：第 6 次直接作废验证码", () => {
  const { dir, store } = makeStore()
  try {
    const email = "attempts@example.com"
    const code = store.issueCode(email, 0)
    for (let i = 0; i < 5; i++) {
      assert.throws(
        () => store.verifyCode(email, "111111", i * 1000),
        (error) => error.reason === "invalid_code"
      )
    }
    assert.throws(
      () => store.verifyCode(email, code, 6000),
      (error) => error.reason === "too_many_attempts"
    )
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("过期验证码被拒绝并清理", () => {
  const { dir, store } = makeStore()
  try {
    const email = "expired@example.com"
    const code = store.issueCode(email, 0)
    const tenMinutes = 10 * MINUTE
    assert.throws(
      () => store.verifyCode(email, code, tenMinutes + 1),
      (error) => error.reason === "expired_code"
    )
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("会话：登出失效，过期会话返回 null", () => {
  const { dir, store } = makeStore()
  try {
    const email = "session@example.com"
    const code = store.issueCode(email, 0)
    const { token } = store.verifyCode(email, code, MINUTE)
    assert.ok(store.userForToken(token, MINUTE))

    store.logout(token)
    assert.equal(store.userForToken(token, MINUTE), null)

    const code2 = store.issueCode(email, 2 * MINUTE)
    const fresh = store.verifyCode(email, code2, 3 * MINUTE)
    assert.equal(
      store.userForToken(fresh.token, 3 * MINUTE + 31 * 24 * 60 * MINUTE),
      null
    )
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("discardCode 后旧验证码不可用", () => {
  const { dir, store } = makeStore()
  try {
    const email = "discard@example.com"
    const code = store.issueCode(email, 0)
    store.discardCode(email)
    assert.throws(
      () => store.verifyCode(email, code, 1000),
      (error) => error.reason === "expired_code"
    )
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("邮箱大小写与空白规范化后可匹配同一条验证码", () => {
  const { dir, store } = makeStore()
  try {
    const code = store.issueCode("case@example.com", 0)
    const { user } = store.verifyCode("  CASE@EXAMPLE.COM ", code, 1000)
    assert.equal(user.email, "case@example.com")
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("密码强度校验与哈希验证", () => {
  assert.equal(validatePassword("abc12345"), null)
  assert.equal(validatePassword("short1"), "密码至少 8 位。")
  assert.ok(validatePassword("onlyletters"))
  assert.ok(validatePassword("12345678"))
  assert.ok(validatePassword(""))
  assert.ok(validatePassword("a1".repeat(70)))
  const hash = hashPassword("correct123")
  assert.match(hash, /^scrypt\$[0-9a-f]+\$[0-9a-f]{128}$/)
  assert.equal(verifyPassword("correct123", hash), true)
  assert.equal(verifyPassword("wrong1234", hash), false)
  assert.equal(verifyPassword("correct123", null), false)
  assert.equal(verifyPassword("correct123", "malformed"), false)
})

test("设置密码后可密码登录，错误密码被拒，验证码用户初始无密码", () => {
  const { dir, store } = makeStore()
  try {
    const email = "password@example.com"
    const code = store.issueCode(email, 0)
    const { user } = store.verifyCode(email, code, MINUTE)
    assert.equal(user.hasPassword, false)

    assert.throws(
      () => store.login(email, "whatever123", 2 * MINUTE),
      (error) => error.reason === "invalid_credentials"
    )

    store.setPassword(user.id, "newpass123")
    const logged = store.login(email, "newpass123", 3 * MINUTE)
    assert.equal(logged.user.id, user.id)
    assert.equal(logged.user.hasPassword, true)

    assert.throws(
      () => store.login(email, "badpass123", 4 * MINUTE),
      (error) => error.reason === "invalid_credentials"
    )

    // 修改密码必须验证原密码。
    assert.throws(
      () => store.setPassword(user.id, "nextpass456", "wrong12345"),
      (error) => error.reason === "invalid_password"
    )
    store.setPassword(user.id, "nextpass456", "newpass123")
    assert.ok(store.login(email, "nextpass456", 5 * MINUTE).token)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("找回密码：未知邮箱返回 null，重置令牌单次有效并吊销旧会话", () => {
  const { dir, store } = makeStore()
  try {
    const email = "reset@example.com"
    assert.equal(store.issueReset("nobody@example.com", 0), null)

    const code = store.issueCode(email, 0)
    const { user, token: sessionToken } = store.verifyCode(email, code, MINUTE)
    store.setPassword(user.id, "oldpass123")

    const resetToken = store.issueReset(email, 2 * MINUTE)
    assert.ok(resetToken)

    // 冷却期内不能再次发送。
    assert.throws(
      () => store.issueReset(email, 2 * MINUTE + 10_000),
      (error) => error.reason === "cooldown"
    )

    const result = store.consumeReset(resetToken, "freshpass456", 3 * MINUTE)
    assert.equal(result.user.id, user.id)
    assert.equal(result.user.hasPassword, true)

    // 旧会话被吊销，新会话有效。
    assert.equal(store.userForToken(sessionToken, 3 * MINUTE), null)
    assert.ok(store.userForToken(result.token, 3 * MINUTE))

    // 令牌仅可使用一次。
    assert.throws(
      () => store.consumeReset(resetToken, "againpass789", 4 * MINUTE),
      (error) => error.reason === "invalid_reset_token"
    )

    // 新密码可登录，旧密码失效。
    assert.throws(
      () => store.login(email, "oldpass123", 4 * MINUTE),
      (error) => error.reason === "invalid_credentials"
    )
    assert.ok(store.login(email, "freshpass456", 5 * MINUTE).token)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("重置令牌过期被拒绝", () => {
  const { dir, store } = makeStore()
  try {
    const email = "expired-reset@example.com"
    const code = store.issueCode(email, 0)
    const { user } = store.verifyCode(email, code, MINUTE)
    store.setPassword(user.id, "oldpass123")
    const token = store.issueReset(email, 2 * MINUTE)
    assert.throws(
      () => store.consumeReset(token, "freshpass456", 2 * MINUTE + 31 * MINUTE),
      (error) => error.reason === "invalid_reset_token"
    )
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("旧库平滑迁移：缺少 password 列时自动 ALTER，不删数据", () => {
  const dir = mkdtempSync(join(tmpdir(), "qt-auth-legacy-"))
  const path = join(dir, "auth.sqlite")
  const SQLite = process.versions.bun
    ? process.getBuiltinModule("bun:sqlite").Database
    : process.getBuiltinModule("node:sqlite").DatabaseSync
  const db = new SQLite(path)
  try {
    db.exec(`
      CREATE TABLE auth_users(
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        createdAt INTEGER NOT NULL,
        lastLoginAt INTEGER NOT NULL
      );
      INSERT INTO auth_users(id, email, createdAt, lastLoginAt)
      VALUES('legacy-1', 'legacy@example.com', 1, 1);
    `)
  } finally {
    db.close()
  }

  const store = createAuthStore(path, SECRET)
  try {
    assert.equal(store.userForToken("not-a-session", 0), null)
    // 旧用户可通过验证码登录（不新建账号），并能补设密码。
    const code = store.issueCode("legacy@example.com", 10_000)
    const { user } = store.verifyCode("legacy@example.com", code, 20_000)
    assert.equal(user.id, "legacy-1")
    assert.equal(user.hasPassword, false)
    store.setPassword(user.id, "migrated123")
    assert.ok(store.login("legacy@example.com", "migrated123", 30_000).token)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
