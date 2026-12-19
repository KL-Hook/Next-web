import { Document } from "./_components/document"
import { docPages } from "@/lib/site/navigation"

export const metadata = { title: docPages.index.label }

export default function Page() {
  return <Document id="index" />
}
