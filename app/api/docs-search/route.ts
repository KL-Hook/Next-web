import { getDocSearchEntries } from "@/lib/docs/search-index"

export const dynamic = "force-dynamic"

export async function GET() {
  return Response.json(await getDocSearchEntries(), {
    headers: { "Cache-Control": "no-store" },
  })
}
