export type SearchSection = { id: string; label: string; text: string }

export type SearchEntry = {
  href: string
  label: string
  keywords?: string
  body?: string
  sections?: SearchSection[]
}

export type SearchMatch = {
  href: string
  score: number
  snippet?: string
  sectionLabel?: string
}

export function activeSearchIndex(
  results: readonly { pageHref: string }[],
  selectedHref: string | null
) {
  if (selectedHref === null) return 0
  return Math.max(
    0,
    results.findIndex(({ pageHref }) => pageHref === selectedHref)
  )
}

export function matchesSearch(
  entry: { label: string; href: string; keywords?: string },
  query: string
) {
  const text =
    `${entry.label} ${entry.href} ${entry.keywords ?? ""}`.toLowerCase()
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}

function searchTerms(query: string) {
  return [...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean))]
}

function compact(text: string) {
  return text.replace(/\s+/g, " ").trim()
}

function excerpt(text: string, terms: string[], fallback = false) {
  const plain = compact(text)
  if (!plain) return undefined
  const lower = plain.toLowerCase()
  let hit = -1
  for (const term of terms) {
    const index = lower.indexOf(term)
    if (index >= 0 && (hit < 0 || index < hit)) hit = index
  }
  if (hit < 0) {
    if (!fallback) return undefined
    return plain.length > 110 ? `${plain.slice(0, 110)}…` : plain
  }
  const start = Math.max(0, hit - 48)
  const end = Math.min(plain.length, hit + 96)
  return `${start > 0 ? "…" : ""}${plain.slice(start, end)}${end < plain.length ? "…" : ""}`
}

export function searchEntry(
  entry: SearchEntry,
  query: string
): SearchMatch | null {
  const terms = searchTerms(query)
  if (!terms.length) return { href: entry.href, score: 1 }

  const label = entry.label.toLowerCase()
  const keywords = (entry.keywords ?? "").toLowerCase()
  const href = entry.href.toLowerCase()
  const sections = entry.sections?.length
    ? entry.sections
    : entry.body
      ? [{ id: "", label: "", text: entry.body }]
      : []

  let score = 0
  for (const term of terms) {
    let best = 0
    if (label.includes(term)) best = Math.max(best, 120)
    if (keywords.includes(term)) best = Math.max(best, 40)
    if (href.includes(term)) best = Math.max(best, 6)
    for (const section of sections) {
      if (section.label.toLowerCase().includes(term)) best = Math.max(best, 36)
      if (section.text.toLowerCase().includes(term)) best = Math.max(best, 10)
    }
    if (!best) return null
    score += best
  }

  let chosen: { section: SearchSection; hits: number; first: number } | null =
    null
  for (const section of sections) {
    const haystack = `${section.label}\n${section.text}`.toLowerCase()
    const hits = terms.filter((term) => haystack.includes(term)).length
    if (!hits) continue
    const first = Math.min(
      ...terms
        .map((term) => haystack.indexOf(term))
        .filter((index) => index >= 0)
    )
    if (
      !chosen ||
      hits > chosen.hits ||
      (hits === chosen.hits && first < chosen.first)
    )
      chosen = { section, hits, first }
  }

  if (!chosen) return { href: entry.href, score }
  const anchor = chosen.section.id
    ? `${entry.href}#${chosen.section.id}`
    : entry.href
  const labelHit = chosen.section.label
    ? terms.some((term) => chosen.section.label.toLowerCase().includes(term))
    : false
  return {
    href: anchor,
    score,
    snippet: excerpt(chosen.section.text, terms, labelHit),
    sectionLabel: chosen.section.label || undefined,
  }
}
