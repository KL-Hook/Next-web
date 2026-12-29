"use client"

import Pipeline, { type PipelineNode } from "@/components/react-bits/pipeline"

type DiagramName = "download" | "playlist" | "dashboard" | "data" | "ci-release"

type DiagramConfig = {
  accentColor: string
  nodes: PipelineNode[]
  edges: [string, string][]
}

const diagrams: Record<DiagramName, DiagramConfig> = {
  download: {
    accentColor: "#2563eb",
    nodes: [
      {
        id: "link",
        title: "粘贴链接",
        description: "选择视频或音频与格式",
        status: "已识别链接",
        icon: "file",
      },
      {
        id: "probe",
        title: "解析与探测",
        description: "标题、封面与清晰度",
        status: "已获取可用档位",
        icon: "search",
      },
      {
        id: "pick",
        title: "选集",
        description: "列表勾选后入队",
        status: "已确认条目",
        icon: "layers",
      },
      {
        id: "queue",
        title: "下载队列",
        description: "等待、暂停与限速",
        status: "下载完成",
        icon: "bolt",
      },
      {
        id: "done",
        title: "成品文件",
        description: "FFmpeg 合并或提取",
        status: "已保存",
        icon: "check",
      },
    ],
    edges: [
      ["link", "probe"],
      ["probe", "pick"],
      ["pick", "queue"],
      ["queue", "done"],
    ],
  },
  playlist: {
    accentColor: "#7c3aed",
    nodes: [
      {
        id: "link",
        title: "粘贴链接",
        description: "视频、多 P 或列表",
        status: "已识别页面",
        icon: "file",
      },
      {
        id: "single",
        title: "单条视频",
        description: "直接加入队列",
        status: "已入队",
        icon: "bolt",
      },
      {
        id: "list",
        title: "多分 P 或列表",
        description: "弹出选集窗口",
        status: "已列出条目",
        icon: "layers",
      },
      {
        id: "pick",
        title: "选集与加载",
        description: "加载更多并勾选",
        status: "已确认条目",
        icon: "check",
      },
      {
        id: "queue",
        title: "批量入队",
        description: "已添加项不重复",
        status: "已加入队列",
        icon: "cpu",
      },
    ],
    edges: [
      ["link", "single"],
      ["link", "list"],
      ["list", "pick"],
      ["pick", "queue"],
      ["single", "queue"],
    ],
  },
  dashboard: {
    accentColor: "#0891b2",
    nodes: [
      {
        id: "desktop",
        title: "桌面端采样",
        description: "CPU、内存、磁盘与网络",
        status: "样本已生成",
        icon: "cpu",
      },
      {
        id: "local",
        title: "本机直连",
        description: "Unix 套接字 · 同用户",
        status: "仅本机开发服务",
        icon: "database",
      },
      {
        id: "share",
        title: "上传共享",
        description: "配对后按间隔发送",
        status: "同步正常",
        icon: "globe",
      },
      {
        id: "web",
        title: "仪表盘服务",
        description: "Next-web 汇总与推送",
        status: "已推送最新样本",
        icon: "layers",
      },
      {
        id: "browser",
        title: "浏览器曲线",
        description: "实时、暂停与告警",
        status: "已更新图表",
        icon: "globe",
      },
    ],
    edges: [
      ["desktop", "local"],
      ["desktop", "share"],
      ["local", "web"],
      ["share", "web"],
      ["web", "browser"],
    ],
  },
  data: {
    accentColor: "#d97706",
    nodes: [
      {
        id: "local",
        title: "本机数据",
        description: "设置、统计与配对凭据",
        status: "仅保存在本机",
        icon: "database",
      },
      {
        id: "sites",
        title: "视频网站",
        description: "解析下载时按需访问",
        status: "按次请求",
        icon: "globe",
      },
      {
        id: "release",
        title: "发行列表",
        description: "在浏览器查看安装包",
        status: "手动访问",
        icon: "rocket",
      },
      {
        id: "board",
        title: "私有看板",
        description: "主动开启共享后上传",
        status: "配对后发送",
        icon: "shield",
      },
      {
        id: "browser",
        title: "浏览器",
        description: "查看曲线与告警设置",
        status: "免登录查看",
        icon: "globe",
      },
    ],
    edges: [
      ["local", "sites"],
      ["local", "release"],
      ["local", "board"],
      ["board", "browser"],
    ],
  },
  "ci-release": {
    accentColor: "#2563eb",
    nodes: [
      {
        id: "trigger",
        title: "推送标签",
        description: "v* 标签触发发布流程",
        status: "已触发工作流",
        icon: "branch",
      },
      {
        id: "verify",
        title: "版本与检查",
        description: "核对版本，启动 Rust 检查",
        status: "检查通过",
        icon: "shield",
      },
      {
        id: "bundle",
        title: "原生打包",
        description: "三个目标并行打包",
        status: "产物齐全",
        icon: "cpu",
      },
      {
        id: "draft",
        title: "发布草稿",
        description: "检查通过后核对 6 个安装包",
        status: "草稿已生成",
        icon: "layers",
      },
      {
        id: "publish",
        title: "人工公开",
        description: "试装确认后公开版本",
        status: "正式发布",
        icon: "rocket",
      },
    ],
    edges: [
      ["trigger", "verify"],
      ["verify", "bundle"],
      ["bundle", "draft"],
      ["draft", "publish"],
    ],
  },
}

export function DocPipeline({
  name,
  caption,
}: {
  name: string
  caption?: string
}) {
  const diagram = diagrams[name as DiagramName]
  if (!diagram) return null
  const summary = diagram.nodes.map((node) => node.title).join(" → ")
  return (
    <figure className="docs-pipeline">
      <Pipeline
        nodes={diagram.nodes}
        edges={diagram.edges}
        accentColor={diagram.accentColor}
        runningLabel="处理中"
        ariaLabel={`流程图：${summary}`}
        speed={0.9}
        rest={2600}
        grid
      />
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  )
}
