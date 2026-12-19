export const docPages = {
  index: { href: "/docs", label: "快速开始" },
} as const

export const docGroups = [
  { label: "功能", folder: "features", files: { overview: "功能总览" } },
  {
    label: "开发环境",
    folder: "development",
    files: { windows: "Windows", linux: "Linux" },
  },
  { label: "持续交付", folder: "delivery", files: { ci: "CI" } },
  {
    label: "依赖",
    folder: "dependencies",
    files: { "yt-dlp": "yt-dlp", ffmpeg: "FFmpeg" },
  },
  {
    label: "下载",
    folder: "download",
    files: { bilibili: "bilibili", cookie: "Cookie" },
  },
  {
    label: "资源监控",
    folder: "monitor",
    files: { desktop: "桌面端监控", dashboard: "Web 仪表盘" },
  },
  {
    label: "设置",
    folder: "settings",
    files: {
      language: "语言",
      startup: "启动与托盘",
      proxy: "网络代理",
      update: "更新",
    },
  },
  { label: "站点", folder: "web", files: { site: "站点与工作台" } },
].map(({ label, folder, files }) => ({
  label,
  folder,
  pages: Object.entries(files).map(([slug, title]) => ({
    folder,
    slug,
    label: title,
    href: `/docs/${folder}/${slug}`,
    keywords: `${label} ${slug}`,
  })),
}))

export const docFiles = docGroups.flatMap((group) => group.pages)
export const docLinks = [...Object.values(docPages), ...docFiles]

export const primaryLinks = [
  { href: "/", label: "首页" },
  { href: docPages.index.href, label: "文档" },
  { href: "/blog", label: "博客" },
  { href: "/dashboard", label: "仪表盘" },
  { href: "/about", label: "关于" },
] as const

export const siteName = "QT-Hook"
export const defaultGithubUsername = "KL-Hook"
export const githubUrl = `https://github.com/${defaultGithubUsername}`
export const searchLinks = [
  ...primaryLinks.filter(({ href }) => href !== docPages.index.href),
  { href: "/login", label: "登录", keywords: "login 账户" },
] as const

export function matchesPath(pathname: string, href: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`))
}

export function usesPill(pathname: string) {
  return ["/", "/blog", "/about"].some((href) => matchesPath(pathname, href))
}
