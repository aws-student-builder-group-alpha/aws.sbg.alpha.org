import { COOKIE_PREFERENCES_KEY, MOTION_PREFERENCE_KEY } from "@/lib/site-preferences"
import { HERO_WOLF_TILT } from "./journey-geometry"

/** Runs with the server-rendered hero so the wipe doesn't have to wait for hydration. */
function playHomeWolfJump(tilt: number, cookiesKey: string, motionKey: string) {
  const loader = document.querySelector<HTMLElement>(".alpha-page-loader[data-home-intro]")
  const stickerWolf = loader?.querySelector<SVGSVGElement>(".alpha-page-loader-wolf")
  const hero = document.querySelector<HTMLElement>(".alpha-opening-mascot")
  const orbit = document.querySelector(".alpha-opening-orbit-one")
  if (!loader || !stickerWolf || !hero || !orbit || location.pathname !== "/" || location.hash) return
  if (typeof stickerWolf.animate !== "function" || typeof loader.getAnimations !== "function") return

  const motion = matchMedia("(prefers-reduced-motion: reduce)")
  const reduced = () => {
    if (motion.matches || document.documentElement.dataset.reducedMotion === "true") return true
    try {
      return localStorage.getItem(cookiesKey) === "true" && localStorage.getItem(motionKey) === "true"
    } catch {
      return false
    }
  }
  if (reduced()) return

  const listeners = new AbortController()
  const launch = () => {
    listeners.abort()
    if (loader.hidden || !loader.hasAttribute("data-home-intro") || scrollY > 4 || reduced()) return

    const box = stickerWolf.getBoundingClientRect()
    const width = stickerWolf.clientWidth
    const heroWidth = hero.offsetWidth
    const ring = orbit.getBoundingClientRect()
    if (!width || !heroWidth || !box.height || ring.top + ring.height / 2 > innerHeight) return

    const face = stickerWolf.querySelector<SVGGElement>("g")?.getScreenCTM()
    const stickerAngle = face ? Math.atan2(face.b, face.a) * 180 / Math.PI : -12
    const start = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    const end = { x: ring.left + ring.width / 2 + heroWidth * 4 / 360, y: ring.top + ring.height / 2 + heroWidth * 12 / 360 }
    const startScale = width / heroWidth
    const rise = Math.min(112, Math.max(52, innerHeight * .12))
    const apex = { x: start.x + (end.x - start.x) * .56, y: Math.min(start.y, end.y) - rise }
    const transform = (x: number, y: number, angle: number, scaleX: number, scaleY = scaleX) =>
      `translate3d(${x - heroWidth / 2}px,${y - heroWidth * 4 / 9}px,0) rotate(${angle}deg) scale(${scaleX},${scaleY})`

    const flight = stickerWolf.cloneNode(true) as SVGSVGElement
    flight.setAttribute("class", "alpha-home-wolf-flight")
    flight.querySelector("g")?.removeAttribute("transform")
    flight.style.width = `${heroWidth}px`
    document.body.append(flight)
    const jump = flight.animate([
      { offset: 0, transform: transform(start.x, start.y, stickerAngle, startScale), easing: "ease-out" },
      { offset: .13, transform: transform(start.x, start.y + width * .05, stickerAngle, startScale * 1.1, startScale * .89), easing: "cubic-bezier(.19,.62,.44,1)" },
      { offset: .5, transform: transform(apex.x, apex.y, 10, startScale + (1 - startScale) * .66), easing: "ease-in" },
      { offset: .77, transform: transform(end.x, end.y + heroWidth * .05, tilt + 4, 1.08, .89), easing: "ease-out" },
      { offset: .91, transform: transform(end.x, end.y - 9, tilt - 1, .99, 1.03), easing: "ease-in-out" },
      { offset: 1, transform: transform(end.x, end.y, tilt, 1) },
    ], { duration: 760, fill: "both" })

    const interruption = new AbortController()
    const finish = () => {
      interruption.abort()
      flight.remove()
      jump.cancel()
    }
    jump.onfinish = finish
    const options = { signal: interruption.signal }
    window.addEventListener("pagehide", finish, options)
    window.addEventListener("resize", finish, options)
    window.addEventListener("scroll", () => { if (scrollY > 4) finish() }, { ...options, passive: true })
    document.addEventListener("focusin", finish, options)
    motion.addEventListener("change", finish, options)
  }

  const wipe = loader.getAnimations().find(animation => "animationName" in animation && animation.animationName === "alpha-page-loader-release")
  const time = wipe?.currentTime
  const delay = wipe?.effect?.getTiming().delay ?? 0
  if (typeof time === "number" && time >= delay && time < delay + 100) launch()
  else loader.addEventListener("animationstart", event => {
    if (event.target === loader && event.animationName === "alpha-page-loader-release") launch()
  }, { signal: listeners.signal })
}

export const HOME_WOLF_JUMP = `(${playHomeWolfJump.toString()})(${HERO_WOLF_TILT},${JSON.stringify(COOKIE_PREFERENCES_KEY)},${JSON.stringify(MOTION_PREFERENCE_KEY)});`
