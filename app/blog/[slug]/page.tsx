import Link from "next/link"
import { notFound } from "next/navigation"

import { ArticleOutline } from "./_components/article-outline"
import { getBlogMetadata, getBlogPost } from "@/lib/blog/posts"
import { blogHref } from "@/lib/blog/types"
import { renderMarkdown } from "@/lib/markdown/render"

export const dynamic = "force-dynamic"

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const post = (await getBlogMetadata()).find((entry) => entry.slug === slug)
  return post
    ? { title: post.title, description: post.summary }
    : { title: "文章不存在" }
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params
  const [posts, current] = await Promise.all([
    getBlogMetadata(),
    getBlogPost(slug),
  ])
  const index = posts.findIndex((entry) => entry.slug === slug)
  if (!current || index < 0) notFound()
  const { meta, body, bundled } = current
  const { headings, content } = await renderMarkdown(body, {
    articleTitle: meta.title,
    assetBase: bundled ? `/blog-assets/${encodeURIComponent(slug)}` : undefined,
  })
  return (
    <div className="site-page content-page">
      <Link
        href="/blog"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← 返回博客
      </Link>
      <header id="article-top" className="mt-6 mb-8 space-y-3">
        <p className="text-sm text-muted-foreground">
          {meta.category} ·{" "}
          <time dateTime={meta.publishedAt}>{meta.publishedAt}</time> ·{" "}
          {meta.readingMinutes} 分钟阅读
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          {meta.title}
        </h1>
      </header>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_14rem]">
        {headings.length > 0 && (
          <aside className="order-first rounded-xl border bg-card/70 p-4 lg:sticky lg:top-(--site-scroll-offset) lg:order-last">
            <ArticleOutline headings={headings} />
          </aside>
        )}
        <div className="min-w-0">
          <article className="markdown site-card p-5 sm:p-9">{content}</article>
          <nav aria-label="相邻文章" className="mt-6 grid gap-3 sm:grid-cols-2">
            {[
              { post: posts[index - 1], label: "← 较新文章" },
              { post: posts[index + 1], label: "较早文章 →" },
            ].map(
              ({ post, label }) =>
                post && (
                  <Link
                    key={post.slug}
                    href={blogHref(post.slug)}
                    className="site-card grid gap-1 p-4"
                  >
                    <span className="text-xs text-muted-foreground">
                      {label}
                    </span>
                    {post.title}
                  </Link>
                )
            )}
          </nav>
        </div>
      </div>
    </div>
  )
}
