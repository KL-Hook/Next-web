import { ArrowUpRight } from "lucide-react"
import Link from "next/link"

import { siteName } from "@/lib/site/navigation"

import { HomeCarousel } from "./_components/home-carousel"

export default function Page() {
  return (
    <div className="site-page">
      <section className="flex min-h-[min(30rem,65dvh)] flex-col items-start justify-center gap-6 pb-10">
        <h1 className="text-[clamp(3.25rem,11vw,8.5rem)] leading-none font-semibold tracking-[-.075em]">
          {siteName}
        </h1>
        <p className="max-w-xl text-lg text-muted-foreground">
          个人站点、技术文档与工作台。
        </p>
        <Link href="/docs" className="site-primary-button min-h-11">
          查看文档 <ArrowUpRight aria-hidden className="size-4" />
        </Link>
      </section>
      <HomeCarousel />
    </div>
  )
}
