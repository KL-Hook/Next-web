"use client"

import type { ComponentType, ReactNode } from "react"
import {
  Activity,
  AppWindow,
  BarChart3,
  BookOpen,
  Boxes,
  Braces,
  Cpu,
  Database,
  Download,
  FileText,
  KeyRound,
  LayoutDashboard,
  Monitor,
  Package,
  Search,
  Server,
  Settings,
  UserRound,
} from "lucide-react"

import AgentRelay, {
  type RelayAgent,
} from "@/components/react-bits/agent-relay"

type DiagramName = "overview" | "architecture" | "local-data"

type Glyph = ComponentType<{ size?: number; strokeWidth?: number }>

type DiagramConfig = {
  label: string
  hubIcon: ReactNode
  caption: string
  agents: RelayAgent[]
}

function agent(
  id: string,
  name: string,
  task: string,
  detail: string,
  color: string,
  Icon: Glyph
): RelayAgent {
  return {
    id,
    name,
    task,
    detail,
    color,
    icon: <Icon size={18} strokeWidth={1.9} />,
  }
}

const diagrams: Record<DiagramName, DiagramConfig> = {
  overview: {
    label: "QT-Hook",
    hubIcon: <Boxes size={25} strokeWidth={1.7} />,
    caption: "QT-Hook 桌面端的主要页面与能力",
    agents: [
      agent(
        "download",
        "下载",
        "视频、音频与队列",
        "粘贴链接后解析、选集、加入队列，调用 yt-dlp 与 FFmpeg 生成文件。",
        "#2563eb",
        Download
      ),
      agent(
        "monitor",
        "资源",
        "CPU、内存、磁盘、网络",
        "实时采样四类指标，保留最近 30 分钟曲线，并按阈值给出提醒。",
        "#0891b2",
        Activity
      ),
      agent(
        "usage",
        "应用",
        "使用时长与排除",
        "统计本机应用使用时长，可配置排除列表，默认关闭共享。",
        "#7c3aed",
        AppWindow
      ),
      agent(
        "dependencies",
        "依赖",
        "yt-dlp 与 FFmpeg",
        "检查、下载并管理两个外部工具，支持托管版与系统版切换。",
        "#d97706",
        Package
      ),
      agent(
        "settings",
        "设置",
        "语言、代理、更新",
        "统一管理外观、网络代理、启动、托盘和更新等应用级选项。",
        "#64748b",
        Settings
      ),
      agent(
        "dashboard",
        "看板",
        "直连与上传共享",
        "把本机监控接入私有看板，支持同机直连和远程上传两种方式。",
        "#059669",
        Monitor
      ),
    ],
  },
  architecture: {
    label: "Next-web",
    hubIcon: <Braces size={24} strokeWidth={1.7} />,
    caption: "Next-web 围绕 App Router 组织的页面与接口",
    agents: [
      agent(
        "docs",
        "文档",
        "手册与章节阅读",
        "读取 content/docs 的 Markdown，生成目录、章节锚点和阅读页。",
        "#0891b2",
        BookOpen
      ),
      agent(
        "blog",
        "博客",
        "文章列表与详情",
        "从 content/blog 读取 Markdown，展示文章列表、筛选和正文页面。",
        "#7c3aed",
        FileText
      ),
      agent(
        "search",
        "搜索",
        "博客与文档全文",
        "合并静态目录与实时全文索引，60 秒缓存，命中后定位到章节。",
        "#2563eb",
        Search
      ),
      agent(
        "dashboard",
        "仪表盘",
        "本机与远程设备",
        "通过 SSE 接收最新采样，展示设备状态、历史曲线与配对信息。",
        "#059669",
        LayoutDashboard
      ),
      agent(
        "about",
        "关于",
        "个人资料与贡献图",
        "展示站点说明、项目入口与 GitHub 贡献记录。",
        "#d97706",
        UserRound
      ),
      agent(
        "api",
        "接口",
        "搜索、SSE 与看板",
        "Route Handlers 提供搜索、监控事件流、看板认证与配对接口。",
        "#64748b",
        Server
      ),
    ],
  },
  "local-data": {
    label: "本机数据",
    hubIcon: <Database size={24} strokeWidth={1.7} />,
    caption: "本机保存的主要数据，默认不离开这台电脑",
    agents: [
      agent(
        "settings",
        "设置",
        "偏好与开关",
        "保存在 settings.json，包括语言、主题、托盘、代理和功能开关。",
        "#64748b",
        Settings
      ),
      agent(
        "usage",
        "统计",
        "最近 62 天",
        "应用使用时长与排除列表，可关闭，数据不会离开本机。",
        "#7c3aed",
        BarChart3
      ),
      agent(
        "credentials",
        "凭据",
        "看板配对信息",
        "本地直连、上传共享状态和远程配对凭据，保存在 dashboard.json。",
        "#059669",
        KeyRound
      ),
      agent(
        "samples",
        "采样",
        "只存内存",
        "CPU、内存、磁盘与网络历史只保留在内存，退出应用后清空。",
        "#0891b2",
        Cpu
      ),
    ],
  },
}

export function DocAgentRelay({
  name,
  caption,
}: {
  name: string
  caption?: string
}) {
  const diagram = diagrams[name as DiagramName]
  if (!diagram) return null
  const label = caption || diagram.caption
  return (
    <figure className="docs-agent-relay">
      <AgentRelay
        agents={diagram.agents}
        label={diagram.label}
        hubIcon={diagram.hubIcon}
        ariaLabel={`关系示意图：${label}`}
        duration={900}
      />
      {label ? <figcaption>{label}</figcaption> : null}
    </figure>
  )
}
