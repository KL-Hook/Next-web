import { expect, test } from "bun:test"

import { validateCalendar } from "../lib/github/data"

const day = { date: "2024-02-28", count: 1, level: 1 }
const nextDay = { date: "2024-02-29", count: 0, level: 0 }

test("accepts contiguous days across a leap day and normalizes the snapshot date", () => {
  const days = [day, nextDay, { ...day, date: "2024-03-01" }]
  expect(
    validateCalendar(
      { days, total: 2, updatedAt: "2024-03-01T12:00:00Z" },
      "snapshot"
    )
  ).toEqual({ days, total: 2, source: "snapshot", updatedAt: "2024-03-01" })
})

test("rejects impossible, missing, duplicated or out-of-order dates", () => {
  for (const days of [
    [{ ...day, date: "2024-13-01" }],
    [{ ...day, date: "2025-02-29" }],
    [day, { ...day, date: "2024-03-01" }],
    [day, day],
    [nextDay, day],
  ]) {
    expect(validateCalendar({ days, total: 1 }, "snapshot")).toBeNull()
  }
})

test("rejects malformed data from either source", () => {
  for (const value of [
    null,
    { days: [], total: 0 },
    { days: [null], total: 0 },
    { days: [day], total: -1 },
    { days: [day], total: "1" },
    { days: [{ ...day, count: -1 }], total: 1 },
    { days: [{ ...day, level: 5 }], total: 1 },
  ]) {
    expect(validateCalendar(value, "github")).toBeNull()
    expect(validateCalendar(value, "snapshot")).toBeNull()
  }
})

test("ignores a malformed optional timestamp without discarding valid days", () => {
  expect(
    validateCalendar({ days: [day], total: 1, updatedAt: 42 }, "snapshot")
  ).toEqual({
    days: [day],
    total: 1,
    source: "snapshot",
    updatedAt: undefined,
  })
})
