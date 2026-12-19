export function parseIsoDate(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return null
  const time = Date.parse(value)
  return Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === value
    ? time
    : null
}

export function isIsoDate(value: unknown): value is string {
  return parseIsoDate(value) !== null
}
