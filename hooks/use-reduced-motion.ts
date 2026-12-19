import { useSyncExternalStore } from "react"

const query = "(prefers-reduced-motion: reduce)"

function subscribe(listener: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener("change", listener)
  return () => media.removeEventListener("change", listener)
}

function readMotion() {
  return window.matchMedia(query).matches
}

export function useReducedMotion(serverDefault = true) {
  return useSyncExternalStore(subscribe, readMotion, () => serverDefault)
}
