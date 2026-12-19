"use client"

import Link from "next/link"
import { useTransition } from "react"

export default function ErrorPage({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition()
  return (
    <section
      role="alert"
      className="site-page flex min-h-[60dvh] flex-col items-center justify-center gap-4 text-center"
    >
      <h1 className="text-3xl font-semibold">页面加载失败</h1>
      <p className="text-muted-foreground">请重试，或返回首页浏览其他内容。</p>
      <div className="flex items-center gap-6">
        <button
          className="rounded-lg bg-primary px-4 py-2 text-primary-foreground"
          disabled={pending}
          onClick={() => startTransition(retry)}
        >
          {pending ? "正在重试…" : "重试"}
        </button>
        <Link className="underline underline-offset-4" href="/">
          返回首页
        </Link>
      </div>
    </section>
  )
}
