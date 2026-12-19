"use client"

import {
  Bun_Icon,
  Docker_Icon,
  GitHub_Icon,
  NextJS_Icon,
  Omarchy_Icon,
  Podman_Icon,
  React_Icon,
  Rust_Icon,
  TailwindCSS_Icon,
  TypeScript_Icon,
} from "@/components/icons"
import LogoLoop from "@/components/react-bits/logo-loop"
import StrokeText from "@/components/react-bits/stroke-text"
import { useReducedMotion } from "@/hooks/use-reduced-motion"

const stack = [
  ["GitHub", "https://github.com", GitHub_Icon],
  ["Next.js", "https://nextjs.org", NextJS_Icon],
  ["Rust", "https://www.rust-lang.org", Rust_Icon],
  ["Tailwind CSS", "https://tailwindcss.com", TailwindCSS_Icon],
  ["Docker", "https://www.docker.com", Docker_Icon],
  ["Podman", "https://podman.io", Podman_Icon],
  ["Omarchy", "https://omarchy.org", Omarchy_Icon],
  ["React", "https://react.dev", React_Icon],
  ["TypeScript", "https://www.typescriptlang.org", TypeScript_Icon],
  ["Bun", "https://bun.sh", Bun_Icon],
] as const
const logos = stack.map(([title, href, Icon]) => ({
  title,
  href,
  ariaLabel: title,
  node: <Icon className="size-[1em]" />,
}))

export function AboutSignature({ name }: { name: string }) {
  const still = useReducedMotion()
  return (
    <div className="about-signature" aria-hidden>
      {still ? (
        <span>{name}</span>
      ) : (
        <StrokeText
          text={name}
          strokeColor="currentColor"
          fillColor="currentColor"
          strokeWidth={1.4}
          fontSize={112}
          fontWeight={800}
          letterSpacing={-4}
          drawDuration={1.6}
          fillDelay={0.2}
          stagger={0.05}
          trigger="mount"
          fillMode="wipe"
          wipeFrom="left"
          hoverRedraw
          shadow
        />
      )}
    </div>
  )
}

export function TechStack() {
  const still = useReducedMotion()
  return still ? (
    <ul className="flex flex-wrap justify-center gap-5">
      {stack.map(([title, href, Icon]) => (
        <li key={title}>
          <a
            href={href}
            aria-label={title}
            className="flex items-center gap-2 text-sm hover:underline"
          >
            <Icon className="size-6" />
            {title}
          </a>
        </li>
      ))}
    </ul>
  ) : (
    <div className="about-logo-mask">
      <LogoLoop
        logos={logos}
        speed={80}
        direction="left"
        hoverSpeed={0}
        scaleOnHover
        labels="hover"
        logoHeight={42}
        gap={56}
        ariaLabel="技术栈链接"
      />
    </div>
  )
}
