"use client"

import { BookOpen, ChevronLeft, ChevronRight, X } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"

import * as icons from "@/components/icons"
import { blogHref, type BlogMeta } from "@/lib/blog/types"

const normalize = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/icon$/, "")
const logoMap = new Map(
  Object.entries(icons).map(([name, Icon]) => [
    normalize(name),
    <Icon key={name} className="size-14 text-foreground/80" />,
  ])
)

function Cover({ post }: { post: BlogMeta }) {
  const [failed, setFailed] = useState(false)
  const icon = [post.icon, post.category, ...post.tags]
    .map((label) => label && logoMap.get(normalize(label)))
    .find(Boolean)
  return (
    <div className="relative grid aspect-16/10 place-items-center overflow-hidden rounded-xl border bg-muted/60">
      {post.cover && !failed ? (
        <Image
          src={post.cover}
          alt=""
          fill
          unoptimized
          sizes="(min-width:1280px) 280px, (min-width:640px) 50vw, 100vw"
          className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105"
          onError={() => setFailed(true)}
        />
      ) : icon ? (
        icon
      ) : (
        <span
          className="font-mono text-4xl font-semibold tracking-tight"
          aria-hidden
        >
          {Array.from(post.title).slice(0, 2).join("") || "QT"}
        </span>
      )}
      <span className="absolute top-2 left-2 rounded-full border bg-background/90 px-2 py-0.5 text-xs">
        {post.featured ? "★ 精选" : post.category}
      </span>
      <span className="absolute right-2 bottom-2 rounded-full border bg-background/90 px-2 py-0.5 text-xs">
        {post.readingMinutes} 分钟阅读
      </span>
    </div>
  )
}

export function BlogList({ posts }: { posts: BlogMeta[] }) {
  const [category, setCategory] = useState<string | null>(null)
  const [tags, setTags] = useState<string[]>([])
  const [oldest, setOldest] = useState(false)
  const [scroll, setScroll] = useState({ left: false, right: false })
  const rail = useRef<HTMLDivElement>(null)
  const categories = new Map<string, number>()
  const popular = new Map<string, number>()
  for (const post of posts) {
    categories.set(post.category, (categories.get(post.category) ?? 0) + 1)
    for (const tag of post.tags) popular.set(tag, (popular.get(tag) ?? 0) + 1)
  }
  const visible = posts
    .filter(
      (p) =>
        (!category || p.category === category) &&
        tags.every((tag) => p.tags.includes(tag))
    )
    .sort(
      (a, b) =>
        Number(b.featured) - Number(a.featured) ||
        (oldest
          ? a.publishedAt.localeCompare(b.publishedAt)
          : b.publishedAt.localeCompare(a.publishedAt))
    )

  useEffect(() => {
    const node = rail.current
    if (!node) return
    const update = () =>
      setScroll({
        left: node.scrollLeft > 1,
        right: node.scrollWidth - node.clientWidth - node.scrollLeft > 1,
      })
    const observer = new ResizeObserver(update)
    observer.observe(node)
    if (node.firstElementChild) observer.observe(node.firstElementChild)
    node.addEventListener("scroll", update, { passive: true })
    return () => {
      observer.disconnect()
      node.removeEventListener("scroll", update)
    }
  }, [])

  function reset() {
    setCategory(null)
    setTags([])
    setOldest(false)
  }

  return (
    <section className="site-page content-page space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-2 font-mono text-xs tracking-widest text-muted-foreground">
            QT-HOOK / BLOG
          </p>
          <h1 className="text-5xl font-semibold tracking-tight">博客</h1>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          共 {visible.length} 篇文章
        </p>
      </header>
      <div className="flex min-w-0 items-center gap-2" aria-label="文章分类">
        {scroll.left && (
          <button
            type="button"
            className="site-icon-button"
            aria-label="向左滚动分类"
            onClick={() => rail.current?.scrollBy(-200, 0)}
          >
            <ChevronLeft aria-hidden />
          </button>
        )}
        <div
          ref={rail}
          className="min-w-0 [scrollbar-width:none] overflow-x-auto"
        >
          <div className="flex w-max gap-2 p-1">
            <button
              type="button"
              className="content-chip"
              aria-pressed={!category}
              onClick={() => setCategory(null)}
            >
              全部 <span>{posts.length}</span>
            </button>
            {[...categories].map(([label, count]) => (
              <button
                type="button"
                className="content-chip"
                key={label}
                aria-pressed={category === label}
                onClick={() => setCategory(label)}
              >
                {label} <span>{count}</span>
              </button>
            ))}
          </div>
        </div>
        {scroll.right && (
          <button
            type="button"
            className="site-icon-button"
            aria-label="向右滚动分类"
            onClick={() => rail.current?.scrollBy(200, 0)}
          >
            <ChevronRight aria-hidden />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b pb-5">
        <select
          name="blog-sort"
          aria-label="文章排序"
          className="content-chip"
          value={oldest ? "old" : "new"}
          onChange={(event) => setOldest(event.target.value === "old")}
        >
          <option value="new">最新发布</option>
          <option value="old">最早发布</option>
        </select>
        {[...popular]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([tag]) => (
            <button
              type="button"
              key={tag}
              className="content-chip"
              aria-pressed={tags.includes(tag)}
              onClick={() =>
                setTags((current) =>
                  current.includes(tag)
                    ? current.filter((value) => value !== tag)
                    : [...current, tag]
                )
              }
            >
              #{tag}
            </button>
          ))}
        {(category || tags.length > 0 || oldest) && (
          <button type="button" className="content-chip" onClick={reset}>
            <X className="size-4" aria-hidden />
            清除筛选
          </button>
        )}
      </div>
      {visible.length ? (
        <ul
          className="grid gap-4"
          style={{
            gridTemplateColumns:
              "repeat(auto-fit, minmax(min(100%, 16rem), 22rem))",
            justifyContent: "start",
          }}
        >
          {visible.map((post) => (
            <li key={post.slug}>
              <Link
                href={blogHref(post.slug)}
                className="site-card group flex h-full min-w-0 flex-col gap-3 p-3 hover:border-foreground/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-safe:transition-transform motion-safe:hover:-translate-y-0.5"
              >
                <Cover post={post} />
                <div className="space-y-1.5 px-1 pb-1">
                  <h2 className="line-clamp-2 font-semibold">{post.title}</h2>
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {post.summary}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    <time dateTime={post.publishedAt}>{post.publishedAt}</time>
                    {post.tags[0] && ` · #${post.tags[0]}`}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="site-card grid justify-items-center gap-3 p-10 text-center">
          <BookOpen className="size-6" aria-hidden />
          <h2 className="font-semibold">
            {posts.length ? "没有匹配的文章" : "暂未发布文章"}
          </h2>
          {posts.length > 0 && (
            <button type="button" className="content-chip" onClick={reset}>
              重置筛选
            </button>
          )}
        </div>
      )}
    </section>
  )
}
