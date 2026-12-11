// The site's ambient motion (the gems that smoulder, the veins that breathe, the foil's slow shimmer,
// the swell of the Coffre's globe) moves at a steady 24 frames a second, not at the screen's rate.
//
// Why: most of these animations cannot run on the graphics card. They animate the inside of an SVG
// drawing, a filter, a mask, a custom property, or a layer drawn through an SVG filter, so the
// browser repaints and re-layers the whole page on every frame of the screen, 60 to 240 times a
// second, for pulses that last seconds. The pages are rich in filters, and each of those frames is
// costly: measured on December 10, 2026 (a fast computer, a 240 Hz screen), the Coffre at rest kept
// the browser busy 75 % of the time and the home page 33 %, and players felt their whole computer
// slow down. Slow pulses look the same at 24 frames a second, for a fraction of the cost.
//
// How: each infinite CSS animation that the graphics card cannot run on its own is paused, then
// moved forward by hand at each step; the SVG animations (SMIL) of a drawing likewise.
// What the graphics card runs on its own (a move or a fade, unless the layer is drawn through an SVG
// filter) and the finite animations (entrances, reveals, transitions) are left alone.

const FRAMES_PER_SECOND = 24
const COMPOSITED = new Set(['transform', 'opacity', 'translate', 'rotate', 'scale'])
const KEYFRAME_FIELDS = new Set(['offset', 'easing', 'composite', 'computedOffset'])

function isAmbient(animation: Animation): animation is CSSAnimation {
  if (!(animation instanceof CSSAnimation) || animation.playState !== 'running') return false
  const effect = animation.effect as KeyframeEffect | null
  if (!effect || effect.getTiming().iterations !== Infinity) return false
  const target = effect.target
  if (!target) return false
  // Inside an SVG drawing, nothing runs on the graphics card.
  if (target instanceof SVGElement && target.ownerSVGElement) return true
  const properties = effect.getKeyframes().flatMap(frame => Object.keys(frame)).filter(name => !KEYFRAME_FIELDS.has(name))
  // Custom properties (--foil-idle) do not show in the keyframes: an animation of nothing listed animates one.
  if (!properties.length || properties.some(name => !COMPOSITED.has(name))) return true
  // A layer drawn through an SVG filter (the cards' nebula) is repainted even when it only moves.
  return getComputedStyle(target, effect.pseudoElement).filter.includes('url(')
}

export default defineNuxtPlugin(() => {
  if (typeof CSSAnimation === 'undefined') return
  const held = new Set<CSSAnimation>()
  const drawings = new Set<SVGSVGElement>()

  function scan() {
    for (const animation of document.getAnimations()) {
      if (held.has(animation as CSSAnimation) || !isAmbient(animation)) continue
      animation.pause()
      held.add(animation)
    }
    for (const svg of document.querySelectorAll<SVGSVGElement>('svg')) {
      if (svg.ownerSVGElement || drawings.has(svg) || !svg.querySelector('animate, animateTransform, animateMotion')) continue
      svg.pauseAnimations()
      drawings.add(svg)
    }
  }

  let last = performance.now()
  function step() {
    const now = performance.now()
    const elapsed = now - last
    last = now
    if (document.hidden) return
    for (const animation of held) {
      // Gone with its element, or replaced by the page (another class, another animation).
      if (animation.playState === 'idle' || !animation.effect || !(animation.effect as KeyframeEffect).target?.isConnected) {
        held.delete(animation)
        continue
      }
      animation.currentTime = (Number(animation.currentTime) || 0) + elapsed
    }
    for (const svg of drawings) {
      if (!svg.isConnected) {
        drawings.delete(svg)
        continue
      }
      svg.setCurrentTime(svg.getCurrentTime() + elapsed / 1000)
    }
  }

  // A new animation is taken over as soon as it starts; the SVG drawings are looked for now and then.
  let scanning = false
  document.addEventListener('animationstart', () => {
    if (scanning) return
    scanning = true
    requestAnimationFrame(() => { scanning = false; scan() })
  }, true)
  setInterval(scan, 2000)
  setInterval(step, 1000 / FRAMES_PER_SECOND)
})
