import type { ComponentType } from "react"

type PrismCarouselProps = {
  className?: string
  items?: { src: string; alt: string; title?: string; subtitle?: string }[]
  aspect?: number
  size?: number
  neighborScale?: number
  gap?: number
  radius?: number
  saturation?: number
  dim?: number
  sweep?: number
  sweepDuration?: number
  dispersion?: number
  autoplay?: boolean
  interval?: number
  loop?: boolean
  captions?: boolean
  controls?: boolean
  draggable?: boolean
  wheel?: boolean
  pauseOnHover?: boolean
  backgroundColor?: string
  paused?: boolean
}

const PrismCarouselFallback: ComponentType<PrismCarouselProps> = () => null

export default PrismCarouselFallback
