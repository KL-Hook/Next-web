export const docPages = {
  index: { href: "/docs", label: "快速开始" },
} as const

export const docSections = ["使用手册", "开发文档"] as const

export const docGroups = [
  {
    section: "使用手册",
    label: "开始使用",
    folder: "features",
    files: { overview: "功能总览", install: "安装桌面应用" },
  },
  {
    section: "使用手册",
    label: "下载",
    folder: "download",
    files: {
      queue: "下载队列",
      bilibili: "Bilibili 下载",
      youtube: "YouTube 下载",
      x: "X 下载",
      audio: "音频提取",
      sites: "支持的网站",
      cookie: "Cookie",
    },
  },
  {
    section: "使用手册",
    label: "资源与设备",
    folder: "monitor",
    files: { desktop: "桌面端监控", dashboard: "Web 仪表盘" },
  },
  {
    section: "使用手册",
    label: "设置",
    folder: "settings",
    files: {
      language: "语言",
      startup: "启动与托盘",
      proxy: "网络代理",
      update: "更新",
      data: "数据与隐私",
    },
  },
  {
    section: "使用手册",
    label: "依赖工具",
    folder: "dependencies",
    files: { "yt-dlp": "yt-dlp", ffmpeg: "FFmpeg" },
  },
  {
    section: "开发文档",
    label: "开发环境",
    folder: "development",
    files: {
      stack: "技术栈与版本",
      web: "网站开发环境",
      windows: "Windows",
      linux: "Linux",
      macos: "macOS",
    },
  },
  {
    section: "开发文档",
    label: "持续交付",
    folder: "delivery",
    files: { ci: "CI", deployment: "部署与运维" },
  },
  {
    section: "开发文档",
    label: "子系统机制",
    folder: "internals",
    files: {
      "desktop-architecture": "桌面端架构",
      "desktop-commands": "Tauri 命令契约",
      "data-model": "本地数据模型",
      "download-auth": "Cookie 认证机制",
      "bilibili-api": "B 站接口与解析",
    },
  },
  {
    section: "开发文档",
    label: "站点与接口",
    folder: "web",
    files: {
      site: "站点与工作台",
      architecture: "项目架构与数据流",
      api: "API 接口参考",
      troubleshooting: "常见问题排查",
    },
  },
].map(({ section, label, folder, files }) => ({
  section,
  label,
  folder,
  pages: Object.entries(files).map(([slug, title]) => ({
    section,
    group: label,
    folder,
    slug,
    label: title,
    href: `/docs/${folder}/${slug}`,
    keywords: `${section} ${label} ${folder} ${slug}`,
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
export const searchLinks = primaryLinks.filter(
  ({ href }) => href !== docPages.index.href
)

export function matchesPath(pathname: string, href: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`))
}

export function usesPill(pathname: string) {
  return ["/", "/blog", "/about"].some((href) => matchesPath(pathname, href))
}
