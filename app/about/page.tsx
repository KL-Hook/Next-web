import { ArrowUpRight } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import type { ContributionCalendar } from "@/lib/github/types"

import { AboutSignature, TechStack } from "./_components/about-effects"
import { ContributionGrid } from "./_components/contribution-grid"
import avatar from "@/components/icons/avatar.png"
import { getContributions, githubUsername } from "@/lib/github/contributions"

export const metadata = { title: "关于" }

async function Contributions() {
  await connection()
  return <ContributionCard calendar={await getContributions()} />
}

export default function AboutPage() {
  return (
    <div className="site-page content-page space-y-10">
      <section className="flex flex-col items-center justify-between gap-8 md:flex-row">
        <div className="w-full max-w-[38rem] min-w-0 space-y-4">
          <p className="font-mono text-xs tracking-[.18em] text-muted-foreground">
            ABOUT / {githubUsername.toUpperCase()}
          </p>
          <h1 className="sr-only">关于 {githubUsername}</h1>
          <AboutSignature name={githubUsername} />
          <p className="text-lg text-muted-foreground">
            专注现代 Web 与底层工具链。
          </p>
          <ul className="flex flex-wrap gap-2">
            {["Ubuntu / Omarchy", "Rust", "Bun + Next.js", "shadcn"].map(
              (tag) => (
                <li key={tag} className="content-chip">
                  {tag}
                </li>
              )
            )}
          </ul>
        </div>
        <Image
          src={avatar}
          alt={`${githubUsername} 头像`}
          preload
          sizes="(min-width:640px) 220px, 168px"
          className="size-42 shrink-0 rounded-full border object-cover sm:size-55"
        />
      </section>
      <section aria-labelledby="contributions-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="contributions-heading" className="text-2xl font-semibold">
            GitHub 贡献
          </h2>
          <p className="font-mono text-xs tracking-widest text-muted-foreground">
            GITHUB CONTRIBUTIONS
          </p>
        </div>
        <Suspense fallback={<ContributionCard />}>
          <Contributions />
        </Suspense>
      </section>
      <section
        aria-labelledby="tech-stack-heading"
        className="min-w-0 space-y-5"
      >
        <h2
          id="tech-stack-heading"
          className="font-mono text-sm tracking-widest text-muted-foreground"
        >
          TECH STACK / 常用技术与生态
        </h2>
        <TechStack />
      </section>
      <footer className="flex flex-wrap justify-between gap-3 border-t pt-5 font-mono text-xs text-muted-foreground">
        <span>{githubUsername} / ALWAYS BUILDING</span>
        <Link href="/" className="hover:text-foreground">
          返回首页 ↗
        </Link>
      </footer>
    </div>
  )
}

function ContributionCard({
  calendar,
}: {
  calendar?: ContributionCalendar | null
}) {
  const profile = `https://github.com/${encodeURIComponent(githubUsername)}`
  return (
    <div className="site-card min-w-0 space-y-4 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {calendar === undefined ? (
            <span role="status">正在加载贡献图…</span>
          ) : calendar ? (
            <>
              <strong className="text-foreground">
                {calendar.total.toLocaleString("zh-CN")}
              </strong>{" "}
              次贡献 · 过去一年
              {calendar.source === "snapshot" &&
                ` · 快照${calendar.updatedAt ? ` ${calendar.updatedAt}` : ""}`}
            </>
          ) : (
            "暂无可显示的贡献数据"
          )}
        </p>
        <a
          href={profile}
          target="_blank"
          rel="noopener noreferrer"
          className="content-chip"
          aria-label="在新标签页打开 GitHub 主页"
        >
          GitHub <ArrowUpRight className="size-4" aria-hidden />
        </a>
      </div>
      {calendar === undefined && (
        <>
          <div className="pb-2" aria-hidden>
            <div className="contribution-grid rounded-md bg-muted" />
          </div>
          <div aria-hidden className="h-4 w-40 rounded bg-muted" />
        </>
      )}
      {calendar && (
        <>
          <ContributionGrid days={calendar.days} />
          <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
            <p>每一次提交，都是一点进展。</p>
            <p
              aria-label="贡献次数从少到多"
              className="flex items-center gap-1"
            >
              少{" "}
              {[0, 1, 2, 3, 4].map((level) => (
                <span
                  key={level}
                  aria-hidden
                  data-level={level}
                  className="contribution-cell size-3"
                />
              ))}{" "}
              多
            </p>
          </div>
        </>
      )}
    </div>
  )
}
