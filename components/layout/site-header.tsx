"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"

import { SiteBrandText } from "@/components/layout/site-brand-text"
import { GitHub_Icon, QTHook_Icon } from "@/components/icons"
import {
  DrawerLink,
  MobileNavigation,
  SearchDialog,
} from "@/components/layout/site-dialogs"
import { ThemeToggle } from "@/components/layout/theme-controls"
import {
  githubUrl,
  matchesPath,
  primaryLinks,
  siteName,
  usesPill,
} from "@/lib/site/navigation"

function subscribeScroll(listener: () => void) {
  window.addEventListener("scroll", listener, { passive: true })
  return () => window.removeEventListener("scroll", listener)
}

function GithubLink({ drawer = false }: { drawer?: boolean }) {
  return (
    <a
      href={githubUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="GitHub（新标签页）"
      className={drawer ? "site-drawer-link" : "site-icon-button"}
    >
      <GitHub_Icon className="size-4" />
      {drawer && "GitHub"}
    </a>
  )
}

export function SiteHeader() {
  const pathname = usePathname()
  const [compact, setCompact] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 24,
    () => false
  )
  const pill = scrolled && usesPill(pathname)

  useLayoutEffect(() => {
    const element = row.current
    if (!element) return
    const slots = Array.from(
      element.querySelectorAll<HTMLElement>("[data-measure-slot]")
    )

    function measure() {
      if (!element) return
      const style = getComputedStyle(element)
      const gap = parseFloat(style.columnGap) || 0
      const available =
        element.getBoundingClientRect().width -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight)
      const required = slots.reduce(
        (width, slot) => width + slot.getBoundingClientRect().width,
        gap * (slots.length - 1)
      )
      setCompact(required > available)
      if (required <= available) setDrawerOpen(false)
    }

    const observer = new ResizeObserver(measure)
    observer.observe(element)
    for (const slot of slots) observer.observe(slot)
    measure()
    return () => observer.disconnect()
  }, [])

  function closeDrawer() {
    setDrawerOpen(false)
  }

  function current(href: string) {
    if (pathname === href) return "page" as const
    if (matchesPath(pathname, href)) return "location" as const
  }

  return (
    <header
      className="site-header"
      data-pill={pill || undefined}
      data-scrolled={scrolled || undefined}
    >
      <div className="site-header-surface" data-compact={compact || undefined}>
        <div ref={row} className="site-header-row">
          <div data-measure-slot className="site-brand">
            <Link data-brand-link href="/" aria-label={`${siteName} 首页`}>
              <QTHook_Icon viewBox="6 19 310 183" className="h-5 w-auto" />
            </Link>
            <SiteBrandText />
          </div>
          <div className="site-desktop-slot" inert={compact}>
            <div className="site-desktop-nav" data-measure-slot>
              <span className="text-muted-foreground" aria-hidden="true">
                /
              </span>
              <nav aria-label="主导航" className="flex items-center gap-1">
                {primaryLinks.map(({ href, label }) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={current(href)}
                    className="site-nav-link"
                  >
                    {label}
                  </Link>
                ))}
              </nav>
            </div>
          </div>
          <div data-measure-slot className="site-controls">
            <SearchDialog blocked={drawerOpen} />
            <ThemeToggle />
          </div>
          <div className="site-desktop-slot" inert={compact}>
            <div data-measure-slot className="site-actions">
              <GithubLink />
              <Link href="/login" className="site-primary-button">
                登录
              </Link>
            </div>
          </div>
          {compact && (
            <MobileNavigation
              open={drawerOpen}
              onOpenChange={setDrawerOpen}
              actions={
                <>
                  <GithubLink drawer />
                  <Link
                    href="/login"
                    onNavigate={closeDrawer}
                    className="site-primary-button min-h-11"
                  >
                    登录
                  </Link>
                </>
              }
            >
              <nav aria-label="主导航" className="flex flex-col gap-2">
                {primaryLinks.map(({ href, label }) => (
                  <DrawerLink
                    key={href}
                    href={href}
                    label={label}
                    current={current(href)}
                    onNavigate={closeDrawer}
                  />
                ))}
              </nav>
            </MobileNavigation>
          )}
        </div>
      </div>
    </header>
  )
}
