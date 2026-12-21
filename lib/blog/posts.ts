import "server-only"

import { lstat, readdir, readFile, realpath, stat } from "node:fs/promises"
import { isAbsolute, join, relative, resolve, sep } from "node:path"
import { cache } from "react"
import { parse } from "yaml"

import { blogHref, type BlogMeta } from "@/lib/blog/types"
import { isIsoDate } from "@/lib/iso-date"
import { boundedCache, describeMarkdown } from "@/lib/markdown/source"

const root = resolve("content/blog")
const slugPattern = /^[\p{L}\p{N}][\p{L}\p{N}-]*$/u
const imageTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
}

type Source = {
  slug: string
  path: string
  bundled: boolean
  version: string
  mtime: Date
}
type ParsedPost = { body: string; data: Record<string, unknown> }
export type BlogPost = { meta: BlogMeta; body: string; bundled: boolean }
type IndexEntry = { source: Source; meta: BlogMeta }
let metadataCache = new Map<string, IndexEntry>()

function string(value: unknown) {
  return typeof value === "string" ? value.trim() : ""
}

async function inside(base: string, path: string) {
  const actual = await realpath(path)
  const diff = relative(base, actual)
  if (!diff || diff === ".." || diff.startsWith(`..${sep}`) || isAbsolute(diff))
    return null
  return actual
}

async function optional<T>(read: () => Promise<T>) {
  try {
    return await read()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
    throw error
  }
}

function entry(path: string) {
  return optional(() => lstat(/* turbopackIgnore: true */ path))
}

async function bundleSource(base: string, slug: string) {
  const directory = join(base, slug)
  if (!(await entry(directory))?.isDirectory()) return null
  for (const name of ["index.md", "index.mdx"]) {
    const source = join(/* turbopackIgnore: true */ directory, name)
    if ((await entry(source))?.isFile()) return source
  }
  return null
}

async function blogSources() {
  const base = await optional(() => realpath(root))
  if (!base) return []
  const entries = await optional(() =>
    readdir(/* turbopackIgnore: true */ base, { withFileTypes: true })
  )
  if (!entries) return []
  const candidates = new Map<string, { source: string; bundled: boolean }>()
  for (const item of entries) {
    if (!item.isFile()) continue
    const match = /^(.+)\.(md|mdx)$/.exec(item.name)
    if (!match || !slugPattern.test(match[1])) continue
    if (!candidates.has(match[1]) || match[2] === "md")
      candidates.set(match[1], {
        source: join(/* turbopackIgnore: true */ base, item.name),
        bundled: false,
      })
  }
  for (const item of entries) {
    if (
      !item.isDirectory() ||
      !slugPattern.test(item.name) ||
      candidates.has(item.name)
    )
      continue
    const source = await bundleSource(base, item.name)
    if (source) candidates.set(item.name, { source, bundled: true })
  }
  return Array.from(candidates, ([slug, candidate]) => ({
    slug,
    base,
    ...candidate,
  }))
}

async function inspectSource(base: string, source: string) {
  const path = await inside(base, source)
  if (!path) return null
  const file = await stat(/* turbopackIgnore: true */ path, { bigint: true })
  return file.isFile() ? { path, file } : null
}

async function inspectSources(): Promise<Source[]> {
  const sources = await Promise.all(
    (await blogSources()).map(async (source): Promise<Source | null> =>
      optional(async () => {
        const resolved = await inspectSource(source.base, source.source)
        if (!resolved) return null
        const { path, file } = resolved
        return {
          slug: source.slug,
          bundled: source.bundled,
          path,
          version: [
            path,
            file.dev,
            file.ino,
            file.size,
            file.mtimeNs,
            file.ctimeNs,
          ].join("\0"),
          mtime: file.mtime,
        }
      })
    )
  )
  return sources.filter((source): source is Source => source !== null)
}

async function parsePost(path: string): Promise<ParsedPost> {
  const raw = (
    await readFile(/* turbopackIgnore: true */ path, "utf8")
  ).replace(/\r\n/g, "\n")
  const front = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(raw)
  const body = front ? raw.slice(front[0].length) : raw
  let data: Record<string, unknown> = {}
  if (front) {
    try {
      const parsed: unknown = parse(front[1], { maxAliasCount: 0 })
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        data = parsed as Record<string, unknown>
    } catch {
      /* A malformed header does not unpublish the article. */
    }
  }
  return { body, data }
}

const parsedPosts = boundedCache<Promise<ParsedPost>>(64)
const readPost = cache((source: Source) =>
  parsedPosts(source.version, () => parsePost(source.path))
)

function publishedDate(value: unknown, mtime: Date) {
  const date = string(value)
  return isIsoDate(date) ? date : mtime.toISOString().slice(0, 10)
}

function toMeta(source: Source, post: ParsedPost): BlogMeta {
  const { title, text: plain } = describeMarkdown(
    post.body,
    string(post.data.title)
  )
  const cjk =
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu
  const count = plain.match(cjk)?.length ?? 0
  const words = plain.replace(cjk, " ").match(/[\p{L}\p{N}]+/gu)?.length ?? 0
  const cover = string(post.data.cover)
  return {
    slug: source.slug,
    title: title || source.slug,
    summary:
      string(post.data.summary) || Array.from(plain).slice(0, 90).join(""),
    publishedAt: publishedDate(post.data.publishedAt, source.mtime),
    category: string(post.data.category) || "未分类",
    tags: Array.isArray(post.data.tags)
      ? [...new Set(post.data.tags.map(string).filter(Boolean))]
      : [],
    icon: string(post.data.icon) || undefined,
    cover:
      /^\/blog\/(?:[\w-]+\/)*[\w.-]+\.(?:png|jpe?g|webp|avif|gif|svg)$/i.test(
        cover
      )
        ? cover
        : undefined,
    featured: post.data.featured === true,
    readingMinutes: Math.max(1, Math.ceil(count / 400 + words / 220)),
  }
}

async function scanBlogIndex() {
  const previous = metadataCache
  const entries = await Promise.all(
    (await inspectSources()).map((source) =>
      optional(async () => {
        const cached = previous.get(source.slug)
        if (
          cached?.source.version === source.version &&
          cached.source.bundled === source.bundled
        )
          return cached
        const post = await readPost(source)
        return { source, meta: toMeta(source, post) }
      })
    )
  )
  const available = entries.filter((item) => item !== null)
  metadataCache = new Map(available.map((item) => [item.meta.slug, item]))
  return available.sort(
    (a, b) =>
      b.meta.publishedAt.localeCompare(a.meta.publishedAt) ||
      a.meta.slug.localeCompare(b.meta.slug)
  )
}

// Share only overlapping scans. The next request must see filesystem changes.
let scanning: Promise<IndexEntry[]> | undefined
const getBlogIndex = cache(() => {
  scanning ??= scanBlogIndex().finally(() => {
    scanning = undefined
  })
  return scanning
})

export async function getBlogMetadata() {
  return (await getBlogIndex()).map(({ meta }) => meta)
}

export const getBlogPost = cache(
  async (slug: string): Promise<BlogPost | null> => {
    if (!slugPattern.test(slug)) return null
    const item = (await getBlogIndex()).find(({ meta }) => meta.slug === slug)
    if (!item) return null
    return optional(async () => {
      const { body } = await readPost(item.source)
      return { meta: item.meta, body, bundled: item.source.bundled }
    })
  }
)

export async function getBlogSearchEntries() {
  return Promise.all(
    (await getBlogIndex()).map(async ({ source, meta }) => {
      const post = await readPost(source)
      const { text } = describeMarkdown(post.body, meta.title)
      return {
        href: blogHref(meta.slug),
        label: meta.title,
        keywords: [meta.category, ...meta.tags].join(" "),
        body: text,
      }
    })
  )
}

export async function blogAsset(slug: string, parts: string[]) {
  if (
    !slugPattern.test(slug) ||
    !parts.length ||
    parts.some(
      (part) =>
        !part || part === "." || part === ".." || /[/\\\x00-\x1f]/.test(part)
    )
  )
    return null
  const extension =
    /\.([a-z]+)$/i.exec(parts.at(-1) ?? "")?.[1].toLowerCase() ?? ""
  if (!Object.hasOwn(imageTypes, extension)) return null
  try {
    const base = await realpath(root)
    if ((await entry(join(base, `${slug}.md`)))?.isFile()) return null
    if ((await entry(join(base, `${slug}.mdx`)))?.isFile()) return null
    const source = await bundleSource(base, slug)
    if (!source) return null
    const directory = await inside(base, join(base, slug))
    if (!directory || !(await inside(directory, source))) return null
    const path = await inside(
      directory,
      join(/* turbopackIgnore: true */ directory, ...parts)
    )
    if (!path || !(await stat(/* turbopackIgnore: true */ path)).isFile())
      return null
    return {
      body: new Uint8Array(await readFile(/* turbopackIgnore: true */ path)),
      type: imageTypes[extension],
    }
  } catch {
    return null
  }
}
