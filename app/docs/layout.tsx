import type { ReactNode } from "react"

import { DirectoryProvider } from "./_components/reader"

export default function Layout({ children }: { children: ReactNode }) {
  return <DirectoryProvider>{children}</DirectoryProvider>
}
