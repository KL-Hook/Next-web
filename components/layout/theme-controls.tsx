"use client"

import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useSyncExternalStore } from "react"

const subscribe = () => () => {}

function useMounted() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const ready = useMounted() && Boolean(resolvedTheme)
  const dark = resolvedTheme === "dark"
  const label = !ready ? "切换主题" : dark ? "切换到浅色" : "切换到深色"

  return (
    <button
      type="button"
      className="site-icon-button"
      aria-label={label}
      title={label}
      disabled={!ready}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {ready && (dark ? <Sun aria-hidden /> : <Moon aria-hidden />)}
    </button>
  )
}
