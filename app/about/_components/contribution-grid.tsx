"use client"

import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { useEffect, useRef, useState } from "react"

import type { ContributionDay } from "@/lib/github/types"

const months = new Intl.DateTimeFormat("zh-CN", {
  month: "short",
  timeZone: "UTC",
})

export function ContributionGrid({ days }: { days: ContributionDay[] }) {
  const first = new Date(`${days[0].date}T00:00:00Z`).getUTCDay()
  const columns = Math.ceil((first + days.length) / 7)
  const scroller = useRef<HTMLDivElement>(null)
  const cells = useRef<(HTMLButtonElement | null)[]>([])
  const [active, setActive] = useState(days.length - 1)
  const monthTicks = days
    .flatMap((day, index) => {
      const column = Math.floor((first + index) / 7)
      const previous = days[index - 1]
      return index === 0 || day.date.slice(0, 7) !== previous?.date.slice(0, 7)
        ? [{ label: months.format(new Date(`${day.date}T00:00:00Z`)), column }]
        : []
    })
    .filter((entry, index, ticks) => ticks[index + 1]?.column !== entry.column)

  useEffect(() => {
    const node = scroller.current
    if (node) node.scrollLeft = node.scrollWidth
  }, [])

  return (
    <div ref={scroller} className="overflow-x-auto pb-2" aria-label="贡献日历">
      <div
        className="contribution-grid"
        style={{
          gridTemplateColumns: `2.5rem repeat(${columns}, minmax(.68rem, 1fr))`,
        }}
      >
        {monthTicks.map(({ label, column }) => (
          <span
            aria-hidden
            key={column}
            className="contribution-month"
            style={{ gridColumn: column + 2, gridRow: 1 }}
          >
            {label}
          </span>
        ))}
        {[
          { label: "周一", row: 3 },
          { label: "周三", row: 5 },
          { label: "周五", row: 7 },
        ].map(({ label, row }) => (
          <span
            aria-hidden
            key={label}
            className="contribution-month"
            style={{ gridColumn: 1, gridRow: row }}
          >
            {label}
          </span>
        ))}
        {days.map((day, index) => {
          const label = `${day.count} 次贡献 · ${day.date}`
          const offset = first + index
          return (
            <Tooltip key={day.date} delay={0}>
              <TooltipTrigger
                ref={(node) => {
                  cells.current[index] = node
                }}
                aria-label={label}
                tabIndex={index === active ? 0 : -1}
                data-level={day.level}
                className="contribution-cell"
                style={{
                  gridColumn: Math.floor(offset / 7) + 2,
                  gridRow: (offset % 7) + 2,
                }}
                onFocus={() => setActive(index)}
                onKeyDown={(event) => {
                  const delta: Record<string, number> = {
                    ArrowLeft: -7,
                    ArrowRight: 7,
                    ArrowUp: -1,
                    ArrowDown: 1,
                  }
                  if (
                    !Object.hasOwn(delta, event.key) &&
                    event.key !== "Home" &&
                    event.key !== "End"
                  )
                    return
                  event.preventDefault()
                  const next =
                    event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? days.length - 1
                        : Math.max(
                            0,
                            Math.min(days.length - 1, index + delta[event.key])
                          )
                  cells.current[next]?.focus()
                }}
              />
              <TooltipContent className="rounded-lg border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md">
                {label}
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
    </div>
  )
}
