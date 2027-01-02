"use client"

import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { useState, type FormEvent } from "react"

const passwordPattern = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/

export function ResetPasswordForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get("token") ?? ""
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!passwordPattern.test(password)) {
      setNotice("密码需 8–128 位，且同时包含字母和数字。")
      return
    }
    if (password !== confirm) {
      setNotice("两次输入的密码不一致。")
      return
    }
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch("/api/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      })
      if (response.ok) {
        setDone(true)
        window.dispatchEvent(new Event("qt-auth-change"))
        router.refresh()
      } else {
        const data = await response.json().catch(() => ({}))
        setNotice(
          data.error === "weak_password"
            ? (data.message as string) || "密码不符合要求。"
            : "重置链接无效或已过期，请重新申请。"
        )
      }
    } catch {
      setNotice("网络异常，请稍后重试。")
    } finally {
      setBusy(false)
    }
  }

  if (!token) {
    return (
      <div className="site-reset-card" role="alert">
        <header className="site-account-heading">
          <p className="site-account-eyebrow">Hook Box ACCOUNT</p>
          <h2>链接无效</h2>
        </header>
        <p className="site-reset-text">
          重置链接缺少令牌，请回到登录弹窗重新申请密码重置邮件。
        </p>
        <Link className="site-primary-button site-reset-button" href="/">
          返回首页
        </Link>
      </div>
    )
  }

  if (done) {
    return (
      <div className="site-reset-card" role="status">
        <header className="site-account-heading">
          <p className="site-account-eyebrow">Hook Box ACCOUNT</p>
          <h2>密码已重置</h2>
        </header>
        <p className="site-reset-text">
          新密码已生效，其他设备上的登录状态已退出。你现在可以使用新密码登录。
        </p>
        <Link className="site-primary-button site-reset-button" href="/">
          返回首页
        </Link>
      </div>
    )
  }

  return (
    <div className="site-reset-card">
      <header className="site-account-heading">
        <p className="site-account-eyebrow">Hook Box ACCOUNT</p>
        <h2>设置新密码</h2>
        <p className="site-account-heading-desc">
          重置链接 30 分钟内有效，提交后立即失效。
        </p>
      </header>
      <form className="site-account-form" onSubmit={submit}>
        <div className="site-account-field">
          <label htmlFor="reset-password">新密码</label>
          <div className="site-account-input">
            <input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              placeholder="8–128 位，含字母和数字"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
        </div>
        <div className="site-account-field">
          <label htmlFor="reset-password-confirm">确认新密码</label>
          <div className="site-account-input">
            <input
              id="reset-password-confirm"
              type="password"
              autoComplete="new-password"
              placeholder="再次输入新密码"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </div>
        </div>
        <button
          type="submit"
          className="site-primary-button site-account-submit"
          disabled={busy}
        >
          {busy ? "提交中…" : "重置密码并登录"}
        </button>
        <p className="site-account-status" role="status">
          {notice || "重置成功后将自动登录当前浏览器。"}
        </p>
      </form>
    </div>
  )
}
