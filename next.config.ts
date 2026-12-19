import { existsSync } from "node:fs"
import type { NextConfig } from "next"

const signalType = "./components/react-bits/signal-type.tsx"
const prismCarousel = "./components/react-bits/prism-carousel.tsx"

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/blog*": ["./content/blog/**/*"],
    "/api/blog-search": ["./content/blog/**/*"],
    "/about": ["./data/github-contributions.json"],
  },
  turbopack: {
    resolveAlias: {
      "site-signal-type": existsSync(signalType)
        ? signalType
        : "./components/layout/signal-type-fallback.tsx",
      "site-prism-carousel": existsSync(prismCarousel)
        ? prismCarousel
        : "./app/_components/prism-carousel-fallback.tsx",
    },
  },
}

export default nextConfig
