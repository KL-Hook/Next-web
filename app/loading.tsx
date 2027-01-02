// 路由切换的全局即时反馈：导航 RSC 返回前显示骨架，避免点击后长时间无响应。
// 各路由可在自己的 loading.tsx 中覆盖为更贴合内容的骨架。
export default function Loading() {
  return (
    <div
      className="site-page content-page animate-pulse space-y-8 motion-reduce:animate-none"
      role="status"
      aria-busy="true"
      aria-label="页面加载中"
    >
      <div className="space-y-4">
        <div className="h-9 w-48 rounded-lg bg-muted" />
        <div className="h-4 w-72 max-w-full rounded bg-muted" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-32 rounded-xl border border-border/60 bg-card p-5"
          >
            <div className="h-4 w-24 rounded bg-muted" />
            <div className="mt-4 h-3 w-full rounded bg-muted" />
            <div className="mt-2 h-3 w-2/3 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="space-y-3">
        <div className="h-4 w-full rounded bg-muted" />
        <div className="h-4 w-11/12 rounded bg-muted" />
        <div className="h-4 w-4/5 rounded bg-muted" />
      </div>
      <span className="sr-only">页面加载中…</span>
    </div>
  )
}
