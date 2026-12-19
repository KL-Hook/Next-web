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
