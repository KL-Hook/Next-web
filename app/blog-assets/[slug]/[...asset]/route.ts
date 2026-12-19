import { blogAsset } from "@/lib/blog/posts"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; asset: string[] }> }
) {
  const { slug, asset } = await params
  const result = await blogAsset(slug, asset)
  if (!result) return new Response(null, { status: 404 })
  return new Response(result.body, {
    headers: {
      "Content-Type": result.type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    },
  })
}
