import { ArrowUpRight, Download } from "lucide-react"
import Link from "next/link"

import TechText from "@/components/react-bits/tech-text"
import TextType from "@/components/react-bits/text-type"
import { siteName } from "@/lib/site/navigation"

import { HomeCarousel } from "./_components/home-carousel"

export default function Page() {
  return (
    <div className="site-page">
      <section className="flex flex-col items-center justify-center gap-4 pb-10 text-center">
        <h1 className="sr-only">{siteName}</h1>
        <div
          style={{
            width: "100%",
            height: "clamp(18rem, 42vw + 7rem, 30rem)",
            position: "relative",
          }}
        >
          <TechText
            text={siteName}
            fontWeight={400}
            fontSize={150}
            reveal="letter"
            dashLength={4}
            dashGap={2}
            specks={6}
            intro="metrics"
            introDuration={2.8}
            clickKick
            guides
            fontFamily='Georgia, "Times New Roman", serif'
            letterSpacing={-0.03}
            accentColor="currentColor"
            reach={200}
            softness={0.7}
            lineStyle="solid"
            strokeWidth={1.25}
            speed={1}
            bounce={0.75}
            selection
            labels
            color="currentColor"
            align="center"
            draggable
            sweep
          />
        </div>
        <TextType
          as="p"
          text={[
            "QT-Hook 是一款用 Rust 编写的桌面工具。",
            "支持批量下载视频，自由选择清晰度。",
            "实时监测系统资源，统计各应用的使用时长。",
            "一个网页看板，随时查看多台设备的运行状态。",
          ]}
          prefix=""
          typingSpeed={75}
          pauseDuration={1500}
          deletingSpeed={50}
          deleteMode="backspace"
          typeEffect="none"
          mistakes={0}
          cursorStyle="underscore"
          cursorGlide
          showCursor
          cursorColor="currentColor"
          prefixColor="currentColor"
          cursorBlinkDuration={0.5}
          cursorCharacter="_"
          startOnVisible
          className="min-h-[4rem] max-w-2xl text-lg text-muted-foreground sm:min-h-[1.75rem]"
        />
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/docs"
            className="site-hero-button inline-flex min-h-11 items-center gap-2 border border-border bg-card px-4 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            阅读文档 <ArrowUpRight aria-hidden className="size-4" />
          </Link>
          <Link
            href="https://github.com/KL-Hook/QT-Hook/releases/latest"
            target="_blank"
            rel="noreferrer"
            className="site-primary-button site-hero-button min-h-11"
          >
            前往下载 <Download aria-hidden className="size-4" />
          </Link>
        </div>
      </section>
      <HomeCarousel />
    </div>
  )
}
