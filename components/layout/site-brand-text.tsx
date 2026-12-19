"use client"

import Link from "next/link"
import { useRef } from "react"

import SignalType, { type SignalTypeHandle } from "site-signal-type"
import { siteName } from "@/lib/site/navigation"

export function SiteBrandText() {
  const signal = useRef<SignalTypeHandle>(null)

  return (
    <Link
      href="/"
      className="site-brand-text rounded-sm"
      aria-label={`${siteName} 首页`}
      onClick={(event) => {
        if (
          event.detail === 0 ||
          !event.currentTarget.querySelector("[data-signal-glyph]")
        ) {
          signal.current?.cycle()
        }
      }}
    >
      <SignalType
        ref={signal}
        text={siteName}
        color="#FFFFFF"
        glowColor="#000000"
        className="font-semibold drop-shadow-[0_0_2px_#000] dark:drop-shadow-none"
        unlit="outline"
        outlineWidth={1}
        outlineOpacity={0.28}
        glow={0.6}
        glowSize={1}
        flash={1}
        flickers={3}
        speed={1}
        stagger={0.045}
        delay={0.15}
        order="random"
        trigger="view"
        interference={1}
        interferenceRadius={90}
        instability={0.3}
        loopDelay={6}
        seed={0}
        clickCycle
        loop={false}
        paused={false}
      />
    </Link>
  )
}
