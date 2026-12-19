"use client"

import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { useEffect, useRef, useState } from "react"

import { useReducedMotion } from "@/hooks/use-reduced-motion"

const Particles = dynamic(() => import("@/components/react-bits/particles"), {
  ssr: false,
})
const GhostFibers = dynamic(
  () => import("@/components/react-bits/ghost-fibers"),
  { ssr: false }
)
const colors = ["#ffffff", "#a1a1aa", "#71717a"]

function BackgroundCanvas({ theme }: { theme: "light" | "dark" }) {
  const layer = useRef<HTMLDivElement>(null)
  const [lost, setLost] = useState(false)

  useEffect(() => {
    const target = layer.current
    const stop = () => setLost(true)
    target?.addEventListener("webglcontextlost", stop, true)
    return () => target?.removeEventListener("webglcontextlost", stop, true)
  }, [])

  if (lost) return null

  return (
    <div className="site-canvas" data-theme={theme} ref={layer}>
      {theme === "dark" ? (
        <Particles
          particleColors={colors}
          particleCount={300}
          particleSpread={12}
          glow={0.4}
          twinkle={0.2}
          moveParticlesOnHover={false}
          connections
          clickBurst={false}
        />
      ) : (
        <GhostFibers
          glowColor="#000000"
          mouseInteraction={false}
          lineColor="#000000"
          secondaryColor="#000000"
          speed={0.1}
          pulseOnClick={false}
          lightMode
        />
      )}
    </div>
  )
}

export function ThemeBackground() {
  const pathname = usePathname()
  const { resolvedTheme } = useTheme()
  const reduce = useReducedMotion()
  const theme =
    resolvedTheme === "light" || resolvedTheme === "dark" ? resolvedTheme : null

  return (
    <div
      className="site-background"
      data-reading={/^\/blog\/[^/]+\/?$/.test(pathname) || undefined}
      aria-hidden="true"
    >
      {!reduce && theme && <BackgroundCanvas key={theme} theme={theme} />}
    </div>
  )
}
