"use client"

import { useEffect, useRef, useState } from "react"

import TerminalReplay, {
  type TerminalReplayHandle,
  type TerminalStep,
} from "@/components/react-bits/terminal-replay"

type DemoName = "web-dev" | "site-check" | "git-remote" | "rust-check"

type DemoConfig = {
  title: string
  directory: string
  caption: string
  height: number
  script: TerminalStep[]
}

const demos: Record<DemoName, DemoConfig> = {
  "web-dev": {
    title: "Next-web — zsh",
    directory: "~/Next-web",
    caption: "在 Next-web 目录安装依赖并启动本地开发服务",
    height: 330,
    script: [
      { type: "command", text: "node --version" },
      { type: "output", lines: ["v26.14.0"] },
      { type: "command", text: "bun --version" },
      { type: "output", lines: ["1.4.5"] },
      { type: "command", text: "bun install --frozen-lockfile" },
      {
        type: "spinner",
        text: "Resolving dependencies",
        duration: 1400,
        done: "Lockfile verified [success]✓[/]",
      },
      { type: "command", text: "bun run dev" },
      {
        type: "spinner",
        text: "Starting Next.js",
        duration: 1600,
        done: "Ready [muted]·[/] [info]http://localhost:3000[/]",
      },
    ],
  },
  "site-check": {
    title: "Next-web — 检查",
    directory: "~/Next-web",
    caption: "提交网站改动前的检查与内容冒烟测试",
    height: 300,
    script: [
      { type: "command", text: "bun run check" },
      {
        type: "spinner",
        text: "ESLint · 类型 · 单元测试 · 格式",
        duration: 1600,
        done: "检查通过 [success]✓[/]",
      },
      { type: "command", text: "bun run build" },
      {
        type: "spinner",
        text: "Building production bundle",
        duration: 1700,
        done: "生产构建完成 [success]✓[/]",
      },
      {
        type: "command",
        text: "bun run test:content http://localhost:3000",
      },
      {
        type: "spinner",
        text: "Content smoke test",
        duration: 1400,
        done: "Content smoke check passed",
      },
    ],
  },
  "git-remote": {
    title: "QT-Hook — git",
    directory: "~/桌面/hook/QT-Hook",
    caption: "核对远程仓库与将要推送的目标",
    height: 340,
    script: [
      { type: "command", text: "git status -sb" },
      { type: "output", lines: ["## main...origin/main"] },
      { type: "command", text: "git remote -v" },
      {
        type: "output",
        lines: [
          "origin  https://github.com/KL-Hook/QT-Hook.git (fetch)",
          "origin  https://github.com/KL-Hook/QT-Hook.git (push)",
          "test    https://github.com/KL-Hook/qt-hook-text.git (fetch)",
          "test    https://github.com/KL-Hook/qt-hook-text.git (push)",
        ],
      },
      { type: "command", text: "git push --dry-run test main" },
      {
        type: "spinner",
        text: "Checking remote",
        duration: 1200,
        done: "To https://github.com/KL-Hook/qt-hook-text.git [muted](dry run)[/]",
      },
    ],
  },
  "rust-check": {
    title: "QT-Hook — Rust checks",
    directory: "~/桌面/hook/QT-Hook",
    caption: "检查格式、构建 Leptos 界面，再检查并测试原生工作空间",
    height: 310,
    script: [
      { type: "command", text: "cargo fmt --all -- --check" },
      {
        type: "spinner",
        text: "Checking formatting",
        duration: 900,
        done: "Rustfmt clean",
      },
      {
        type: "command",
        text: "cargo clippy --locked -p qt-hook-ui --target wasm32-unknown-unknown -- -D warnings",
      },
      { type: "command", text: "trunk build --release --locked" },
      {
        type: "spinner",
        text: "Building Leptos UI",
        duration: 1500,
        done: "Frontend built",
      },
      {
        type: "command",
        text: "cargo clippy --workspace --locked --all-targets -- -D warnings",
      },
      {
        type: "spinner",
        text: "Running Clippy",
        duration: 1400,
        done: "No warnings found",
      },
      { type: "command", text: "cargo test --workspace --locked" },
      {
        type: "spinner",
        text: "Running tests",
        duration: 1500,
        done: "All workspace tests passed",
      },
    ],
  },
}

export function DocTerminal({
  name,
  caption,
}: {
  name: string
  caption?: string
}) {
  const demo = demos[name as DemoName]
  const terminal = useRef<TerminalReplayHandle>(null)
  const [visible, setVisible] = useState(false)
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = host.current
    if (!node) return
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setVisible(true), 0)
      return () => window.clearTimeout(timer)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.25 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  if (!demo) return null
  const label = caption || demo.caption

  return (
    <figure className="docs-terminal" ref={host}>
      {visible ? (
        <TerminalReplay
          ref={terminal}
          title={demo.title}
          directory={demo.directory}
          script={demo.script}
          height={demo.height}
          accentColor="#2563eb"
          chrome="window"
          frame="inset"
          dots="color"
          loop={false}
          autoplay
          copyable
          interactive
        />
      ) : (
        <div
          className="docs-terminal-placeholder"
          style={{ height: demo.height }}
          aria-hidden
        />
      )}
      {label ? <figcaption>{label}</figcaption> : null}
    </figure>
  )
}
