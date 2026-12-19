"use client"

import { useImperativeHandle, useRef, type Ref } from "react"

export type SignalTypeHandle = { cycle: () => void }

interface SignalTypeProps {
  ref?: Ref<SignalTypeHandle>
  text: string
  color?: string
  glowColor?: string
  className?: string
  trigger?: "view"
  unlit?: "outline"
  outlineWidth?: number
  outlineOpacity?: number
  glow?: number
  glowSize?: number
  flickers?: number
  flash?: number
  speed?: number
  stagger?: number
  delay?: number
  order?: "random"
  interference?: number
  interferenceRadius?: number
  instability?: number
  loopDelay?: number
  seed?: number
  clickCycle?: boolean
  loop?: boolean
  paused?: boolean
}

export default function SignalTypeFallback({
  ref,
  text,
  className,
  color,
}: SignalTypeProps) {
  const label = useRef<HTMLSpanElement>(null)

  useImperativeHandle(
    ref,
    () => ({
      cycle() {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
          return
        label.current?.animate([{ opacity: 0.65 }, { opacity: 1 }], {
          duration: 260,
        })
      },
    }),
    []
  )

  return (
    <span ref={label} className={className} style={{ color }}>
      {text}
    </span>
  )
}
