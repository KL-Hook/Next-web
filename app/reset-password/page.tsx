import { Suspense } from "react"

import { ResetPasswordForm } from "./_components/reset-password-form"

export const metadata = { title: "重置密码" }

// 链接带 token 查询参数，必须动态渲染；CDN 按保留参数缓存，不影响安全。
export const dynamic = "force-dynamic"

export default function ResetPasswordPage() {
  return (
    <main className="site-page content-page">
      <div className="site-reset-wrap">
        <Suspense
          fallback={
            <div className="site-reset-card" role="status">
              正在加载…
            </div>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </div>
    </main>
  )
}
