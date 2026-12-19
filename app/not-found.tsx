import Link from "next/link"

export default function NotFound() {
  return (
    <section className="site-page flex min-h-[60dvh] flex-col items-center justify-center gap-4 text-center">
      <p className="font-mono text-muted-foreground">404</p>
      <h1 className="text-3xl font-semibold">找不到这个页面</h1>
      <p className="text-muted-foreground">链接可能有误，或内容已被移动。</p>
      <div className="flex gap-6 underline underline-offset-4">
        <Link href="/">返回首页</Link>
        <Link href="/blog">浏览博客</Link>
      </div>
    </section>
  )
}
