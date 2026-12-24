import PrismCarousel from "site-prism-carousel"

import { homeCarouselItems } from "./home-carousel-items"

export function HomeCarousel() {
  return (
    <div className="mb-6 h-[clamp(19rem,52vw,40rem)] overflow-hidden rounded-2xl empty:hidden sm:mb-10">
      <PrismCarousel
        items={homeCarouselItems}
        aspect={1142 / 738}
        size={0.95}
        className="min-h-0"
        saturation={0.25}
        dim={0.25}
        sweep={0}
        dispersion={0}
        interval={4}
        wheel={false}
      />
    </div>
  )
}
