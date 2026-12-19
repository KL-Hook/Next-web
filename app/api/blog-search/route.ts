import { getBlogSearchEntries } from "@/lib/blog/posts"

export const dynamic = "force-dynamic"

export async function GET() {
  return Response.json(await getBlogSearchEntries(), {
    headers: { "Cache-Control": "no-store" },
  })
}
