import type { ContributionCalendar, ContributionDay } from "@/lib/github/types"
import { isIsoDate, parseIsoDate } from "@/lib/iso-date"

const dayMs = 24 * 60 * 60 * 1000

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}

function isDay(value: unknown): value is ContributionDay {
  return (
    typeof value === "object" &&
    value !== null &&
    "date" in value &&
    typeof value.date === "string" &&
    "count" in value &&
    isNonNegativeInteger(value.count) &&
    "level" in value &&
    (value.level === 0 ||
      value.level === 1 ||
      value.level === 2 ||
      value.level === 3 ||
      value.level === 4)
  )
}

export function validateCalendar(
  value: unknown,
  source: ContributionCalendar["source"]
): ContributionCalendar | null {
  if (
    typeof value !== "object" ||
    !value ||
    !("days" in value) ||
    !("total" in value)
  )
    return null

  const { days, total } = value
  if (!Array.isArray(days) || !days.length || !isNonNegativeInteger(total))
    return null
  let expected: number | undefined
  for (const day of days) {
    if (!isDay(day)) return null
    const time = parseIsoDate(day.date)
    if (time === null || (expected !== undefined && time !== expected))
      return null
    expected = time + dayMs
  }

  const updatedAt =
    source === "snapshot" &&
    "updatedAt" in value &&
    typeof value.updatedAt === "string"
      ? value.updatedAt.slice(0, 10)
      : undefined
  return {
    source,
    days,
    total,
    updatedAt: isIsoDate(updatedAt) ? updatedAt : undefined,
  }
}
