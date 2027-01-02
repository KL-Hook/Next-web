import { mailFrom, resendApiKey } from "@/lib/auth/config"

export class MailNotConfigured extends Error {}

// 通过 Resend 发送登录验证码。验证码本身只出现在邮件正文，不写日志。
export async function sendCodeEmail(email: string, code: string) {
  const apiKey = resendApiKey()
  if (!apiKey) throw new MailNotConfigured()

  const html = `<!doctype html>
<html lang="zh-CN">
  <body style="margin:0;background:#f4f4f5;font-family:-apple-system,'Segoe UI',sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
      <tr><td align="center" style="padding:40px 16px;">
        <table width="480" cellpadding="0" cellspacing="0" role="presentation" style="background:#ffffff;border-radius:16px;overflow:hidden;">
          <tr><td style="padding:32px 32px 8px;">
            <p style="margin:0 0 4px;font-size:14px;color:#71717a;letter-spacing:.12em;">QT-HOOK</p>
            <h1 style="margin:0;font-size:22px;color:#18181b;">登录验证码</h1>
          </td></tr>
          <tr><td style="padding:8px 32px 24px;">
            <p style="margin:0 0 20px;font-size:14px;line-height:1.7;color:#3f3f46;">
              你正在登录 QT-Hook 站点，验证码 10 分钟内有效。请在页面中输入以下 6 位数字：
            </p>
            <p style="margin:0 0 20px;font-size:34px;font-weight:700;letter-spacing:.35em;color:#18181b;">
              ${code}
            </p>
            <p style="margin:0;font-size:12px;line-height:1.7;color:#a1a1aa;">
              如果这不是你本人的操作，请忽略这封邮件，你的账号不会受到影响。
            </p>
          </td></tr>
          <tr><td style="padding:16px 32px;background:#fafafa;font-size:12px;color:#a1a1aa;">
            QT-Hook · 此邮件由系统自动发送，请勿回复。
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: mailFrom(),
        to: [email],
        subject: "QT-Hook 登录验证码",
        html,
      }),
      signal: controller.signal,
    })
    if (!response.ok) {
      // 只记录状态码，避免回显邮箱之外的账号细节。
      console.error(`[auth] Resend 发送失败：HTTP ${response.status}`)
      throw new Error("mail_failed")
    }
  } finally {
    clearTimeout(timer)
  }
}

function layout(body: string): string {
  return `<!doctype html>
<html lang="zh-CN">
  <body style="margin:0;background:#f4f4f5;font-family:-apple-system,'Segoe UI',sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
      <tr><td align="center" style="padding:40px 16px;">
        <table width="480" cellpadding="0" cellspacing="0" role="presentation" style="background:#ffffff;border-radius:16px;overflow:hidden;">
          ${body}
        </table>
      </td></tr>
    </table>
  </body>
</html>`
}

// 发送密码重置链接；令牌为短期单次有效，链接本身不携带密码等敏感信息。
export async function sendResetEmail(email: string, resetLink: string) {
  const apiKey = resendApiKey()
  if (!apiKey) throw new MailNotConfigured()

  const html = layout(`
    <tr><td style="padding:32px 32px 8px;">
      <p style="margin:0 0 4px;font-size:14px;color:#71717a;letter-spacing:.12em;">QT-HOOK</p>
      <h1 style="margin:0;font-size:22px;color:#18181b;">重置登录密码</h1>
    </td></tr>
    <tr><td style="padding:8px 32px 24px;">
      <p style="margin:0 0 20px;font-size:14px;line-height:1.7;color:#3f3f46;">
        你正在重置 QT-Hook 账号密码。请在 30 分钟内点击下方按钮设置新密码，链接仅可使用一次：
      </p>
      <p style="margin:0 0 20px;">
        <a href="${resetLink}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#18181b;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">重置密码</a>
      </p>
      <p style="margin:0 0 8px;font-size:12px;line-height:1.7;color:#a1a1aa;">
        如果按钮无法点击，请复制以下链接到浏览器：
      </p>
      <p style="margin:0 0 20px;font-size:12px;line-height:1.7;color:#71717a;word-break:break-all;">
        ${resetLink}
      </p>
      <p style="margin:0;font-size:12px;line-height:1.7;color:#a1a1aa;">
        如果这不是你本人的操作，请忽略这封邮件，你的密码不会被更改。
      </p>
    </td></tr>
    <tr><td style="padding:16px 32px;background:#fafafa;font-size:12px;color:#a1a1aa;">
      QT-Hook · 此邮件由系统自动发送，请勿回复。
    </td></tr>`)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: mailFrom(),
        to: [email],
        subject: "QT-Hook 重置密码",
        html,
      }),
      signal: controller.signal,
    })
    if (!response.ok) {
      console.error(`[auth] Resend 重置邮件发送失败：HTTP ${response.status}`)
      throw new Error("mail_failed")
    }
  } finally {
    clearTimeout(timer)
  }
}
