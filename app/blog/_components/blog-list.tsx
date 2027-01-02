"use client"

import { BookOpen, X } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useState } from "react"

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
          sizes="(min-width:1024px) 12.5rem, (min-width:640px) 50vw, 100vw"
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
  const activeTags = [...popular]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([tag]) => tag)

  function toggleTag(tag: string) {
    setTags((current) =>
      current.includes(tag)
        ? current.filter((value) => value !== tag)
        : [...current, tag]
    )
  }

  function reset() {
    setCategory(null)
    setTags([])
    setOldest(false)
  }

  return (
    <section className="site-page content-page blog-layout">
      <aside className="blog-side" aria-label="博客分类与标签">
        <div className="site-card blog-side-card">
          <h3>分类</h3>
          <ul className="blog-cat">
            <li>
              <button
                type="button"
                aria-current={category === null ? "true" : undefined}
                onClick={() => setCategory(null)}
              >
                全部 <span className="n">{posts.length}</span>
              </button>
            </li>
            {[...categories].map(([label, count]) => (
              <li key={label}>
                <button
                  type="button"
                  aria-current={category === label ? "true" : undefined}
                  onClick={() =>
                    setCategory((current) => (current === label ? null : label))
                  }
                >
                  {label} <span className="n">{count}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="site-card blog-side-card">
          <h3>热门标签</h3>
          <div className="blog-tags">
            {activeTags.map((tag) => (
              <button
                type="button"
                key={tag}
                className="content-chip"
                aria-pressed={tags.includes(tag)}
                onClick={() => toggleTag(tag)}
              >
                #{tag}
              </button>
            ))}
          </div>
        </div>
      </aside>

      <div className="blog-main">
        <div className="blog-toolbar">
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
          {(category || tags.length > 0 || oldest) && (
            <button type="button" className="content-chip" onClick={reset}>
              <X className="size-4" aria-hidden />
              清除筛选
            </button>
          )}
        </div>
        {visible.length ? (
          <div className="blog-rows">
            {visible.map((post) => (
              <Link
                key={post.slug}
                href={blogHref(post.slug)}
                className="site-card blog-row group"
              >
                <div className="blog-row-cover">
                  <Cover post={post} />
                </div>
                <div className="blog-row-text">
                  <h2>{post.title}</h2>
                  <p className="summary">{post.summary}</p>
                  <div className="meta">
                    <time dateTime={post.publishedAt}>{post.publishedAt}</time>
                    {post.tags[0] && <span>· #{post.tags[0]}</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="site-card blog-empty">
            <BookOpen className="size-6" aria-hidden />
            <h2>{posts.length ? "没有匹配的文章" : "暂未发布文章"}</h2>
            {posts.length > 0 && (
              <button type="button" className="content-chip" onClick={reset}>
                重置筛选
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
