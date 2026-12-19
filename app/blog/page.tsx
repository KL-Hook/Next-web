import { BlogList } from "./_components/blog-list"
import { getBlogMetadata } from "@/lib/blog/posts"

export const metadata = { title: "博客" }
export const dynamic = "force-dynamic"

export default async function BlogPage() {
  return <BlogList posts={await getBlogMetadata()} />
}
