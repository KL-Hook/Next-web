import { notFound } from "next/navigation"

import { Document } from "@/app/docs/_components/document"
import { docFiles } from "@/lib/site/navigation"

type Props = { params: Promise<{ folder: string; slug: string }> }

export function generateStaticParams() {
  return docFiles.map(({ folder, slug }) => ({ folder, slug }))
}

async function getPage(params: Props["params"]) {
  const { folder, slug } = await params
  return (
    docFiles.find((page) => page.folder === folder && page.slug === slug) ??
    notFound()
  )
}

export async function generateMetadata({ params }: Props) {
  return { title: (await getPage(params)).label }
}

export default async function Page({ params }: Props) {
  return <Document page={await getPage(params)} />
}
