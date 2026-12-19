export interface BlogMeta {
  slug: string
  title: string
  summary: string
  publishedAt: string
  category: string
  tags: string[]
  icon?: string
  cover?: string
  featured: boolean
  readingMinutes: number
}

export function blogHref(slug: string) {
  return `/blog/${encodeURIComponent(slug)}`
}
