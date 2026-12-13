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
// What the graphics card runs on its own is left alone (a move, unless the layer is drawn through an
// SVG filter; a quick fade), and so are the finite animations (entrances, reveals, transitions).
//
// Each step costs as little as the browser allows, measured on a slowed-down machine on December 11,
// 2026 (tools/perf/probe.mjs: the Coffre at rest spent half its time in these steps):
// - An animation of a custom property (the foil's --foil-idle) is not moved: the regulator writes the
//   property itself, the very value the browser would compute (utils/cssMotion.ts). Moving such an
//   animation costs the browser some twenty times more than the same value written on the element
//   (10.4 ms against 0.4 ms for eight foil cards, the main thread four times slower). The animation
//   stays in place, paused and emptied of its keyframes: the CSS keeps deciding whether it runs, its
//   duration and delay, and when the CSS removes it, the property written is removed with it.
// - A step is applied in the browser's own frame (requestAnimationFrame) and only writes. Reading the
//   state of an animation forces the browser to bring the page's style up to date: reads and writes
//   taken in turn forced a whole style recalculation per animation, outside the frame's own. What the
//   CSS drops, the browser announces (animationcancel).
// - An animation off screen (a card of the Coffre kept just below the fold, an ornament further down
//   the page) is not moved: nobody sees it. It catches up at the step it comes back in view. Nor is one
//   hidden by the page (visibility: hidden, display: none), such as the ornaments of the 2D seal kept
//   under the 3D Altar and the Temple's stone.
// - A move the graphics card runs on its own is looked at once, then again only at the full scan of
//   every two seconds: looking at it means reading its element's style.
// - New animations are taken over at most four times a second, with one look at the page's animations:
//   while the Coffre scrolls, cards start theirs at every frame, and each look makes the browser bring
//   the page's style up to date (getAnimations: 45 ms a second during the scroll, then 23, the main
//   thread four times slower, measured December 12, 2026).
// - While the page scrolls, time stands still for them: they resume where they were once the page
//   rests, without a jump. Their pulses last seconds, so the pause does not show while everything
//   moves, and the browser paints only the cards that come into view instead of every animated card
//   24 times a second on top of them.
import { customPropertyStops, effectTiming, valuesAt, type Stop, type Timing } from '~/utils/cssMotion'

const FRAMES_PER_SECOND = 24
/** A fade at least this long (one way) is taken over: its steps of 24 a second are too small to see. */
const SLOW_FADE_MS = 1500
const COMPOSITED = new Set(['transform', 'opacity', 'translate', 'rotate', 'scale'])
const KEYFRAME_FIELDS = new Set(['offset', 'easing', 'composite', 'computedOffset'])

/**
 * Whether the regulator takes this animation over: `take`, `never` (not an infinite CSS animation),
 * or `not now` (not running yet, or a move that the graphics card runs while its layer has no SVG
 * filter: looked at again later).
 */
function verdict(animation: Animation): 'take' | 'never' | 'not now' | 'composited' {
  if (!(animation instanceof CSSAnimation)) return 'never'
  if (animation.playState !== 'running') return 'not now'
  const effect = animation.effect as KeyframeEffect | null
  if (!effect || effect.getTiming().iterations !== Infinity) return 'never'
  const target = effect.target
  if (!target) return 'not now'
  // Inside an SVG drawing, nothing runs on the graphics card.
  if (target instanceof SVGElement && target.ownerSVGElement) return 'take'
  const properties = effect.getKeyframes().flatMap(frame => Object.keys(frame)).filter(name => !KEYFRAME_FIELDS.has(name))
  // Custom properties (--foil-idle) do not show in the keyframes: an animation of nothing listed animates one.
  if (!properties.length || properties.some(name => !COMPOSITED.has(name))) return 'take'
  // A slow fade, even run by the graphics card, makes the browser rebuild the page's layers at each
  // of its frames (the halos of the opening's rare cards halved its frame rate). At 24 steps a second
  // it changes by less than a hundredth of opacity per step; a move is left alone, its steps could show.
  if (properties.every(name => name === 'opacity') && Number(effect.getTiming().duration) >= SLOW_FADE_MS) return 'take'
  // A layer drawn through an SVG filter (the cards' nebula) is repainted even when it only moves.
  return getComputedStyle(target, effect.pseudoElement).filter.includes('url(') ? 'take' : 'composited'
}

/** An animation of custom properties whose values the regulator writes itself. */
type Written = { stops: Stop[], timing: Timing, element: HTMLElement | SVGElement, properties: string[] }

export default defineNuxtPlugin(() => {
  if (typeof CSSAnimation === 'undefined') return
  const held = new Set<CSSAnimation>()
  const written = new Map<CSSAnimation, Written>()
  // The animations the regulator never takes (transitions, finite ones): not looked at again.
  const never = new WeakSet<Animation>()
  // Moves the graphics card runs: looked at again only at the full scan (their layer may get a filter).
  const composited = new WeakSet<Animation>()
  const drawings = new Set<SVGSVGElement>()

  // What is on screen. An element not yet seen by the observer counts as shown.
  // A shape inside an SVG drawing is judged by its whole drawing: Chrome says a small shape under a
  // clip-path never intersects, even in plain view, and the motes of the globes (one pixel, under the
  // liquid's clip) stayed still on the Coffre and the ladder (December 13, 2026).
  const sightOf = (element: Element): Element => {
    let drawing = element instanceof SVGElement ? element.ownerSVGElement : null
    while (drawing?.ownerSVGElement) drawing = drawing.ownerSVGElement
    return drawing ?? element
  }
  const hidden = new WeakSet<Element>()
  const watched = new WeakSet<Element>()
  const sight = typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) hidden.delete(entry.target)
        else hidden.add(entry.target)
      }
    })
  function watch(target: Element) {
    const element = sightOf(target)
    if (!sight || watched.has(element)) return
    watched.add(element)
    sight.observe(element)
  }
  // What the page hides (visibility, display), read at each full scan and when first seen.
  // Looked at again every half second (`reveal`): one shown again moves after half a second at most.
  // (display: none needs none of this: the IntersectionObserver above says it at once.)
  const concealed = new Set<Element>()
  function judgeSight(element: Element) {
    if (typeof element.checkVisibility !== 'function') return
    if (element.checkVisibility({ visibilityProperty: true })) concealed.delete(element)
    else concealed.add(element)
  }
  let revealedAt = 0
  function reveal(now: number) {
    if (!concealed.size || now - revealedAt < 500) return
    revealedAt = now
    for (const element of concealed) {
      if (!element.isConnected) concealed.delete(element)
      else judgeSight(element)
    }
  }
  const shown = (element: Element) => !hidden.has(sightOf(element)) && !concealed.has(element)

  // The time each held animation has reached, kept here so that a step only writes.
  const reached = new WeakMap<CSSAnimation, number>()
  // The seconds an SVG drawing off screen still has to catch up.
  const owed = new WeakMap<SVGSVGElement, number>()

  function write(animation: CSSAnimation, entry: Written) {
    const values = valuesAt(entry.stops, entry.timing, reached.get(animation) ?? 0)
    for (const property of entry.properties) {
      if (values) entry.element.style.setProperty(property, String(values[property]))
      else entry.element.style.removeProperty(property)
    }
  }
  function release(animation: CSSAnimation) {
    held.delete(animation)
    const entry = written.get(animation)
    if (!entry) return
    written.delete(animation)
    for (const property of entry.properties) entry.element.style.removeProperty(property)
  }

  /**
   * Takes these animations over: each written by the regulator when it can be, else moved by hand.
   * All the reads first, then all the writes (pausing one dirties the style the next read needs).
   */
  function take(animations: Animation[], full = false) {
    const taken: { animation: CSSAnimation, time: number, entry: Written | null }[] = []
    for (const animation of animations) {
      if (held.has(animation as CSSAnimation) || never.has(animation) || (!full && composited.has(animation))) continue
      const answer = verdict(animation)
      if (answer === 'never') never.add(animation)
      if (answer === 'composited') composited.add(animation)
      else composited.delete(animation)
      if (answer !== 'take' || !(animation instanceof CSSAnimation)) continue
      const effect = animation.effect as KeyframeEffect
      const target = effect.target!
      let entry: Written | null = null
      if (!effect.pseudoElement && (target instanceof HTMLElement || target instanceof SVGElement)) {
        const stops = customPropertyStops(animation.animationName, effect.getKeyframes())
        const timing = effectTiming(effect)
        if (stops && timing) entry = { stops, timing, element: target, properties: Object.keys(stops[0]!.values) }
      }
      taken.push({ animation, time: Number(animation.currentTime) || 0, entry })
    }
    for (const { animation, time, entry } of taken) {
      animation.pause()
      held.add(animation)
      reached.set(animation, time)
      const target = (animation.effect as KeyframeEffect).target!
      watch(target)
      judgeSight(target)
      if (!entry) continue
      ;(animation.effect as KeyframeEffect).setKeyframes([])
      written.set(animation, entry)
      // Written at once: the frame being drawn shows no gap.
      write(animation, entry)
    }
  }

  function scan() {
    // A drop the browser did not announce, let go as well
    for (const animation of held) if (animation.playState === 'idle') release(animation)
    take(document.getAnimations(), true)
    // What the page hides may have changed (a scene shown, a panel closed).
    for (const animation of held) {
      const target = (animation.effect as KeyframeEffect | null)?.target
      if (target) judgeSight(target)
    }
    for (const svg of drawings) judgeSight(svg)
    // The CSS may have changed the duration or the delay of an animation it still runs.
    for (const [animation, entry] of written) {
      const timing = animation.effect && effectTiming(animation.effect)
      if (timing) entry.timing = timing
    }
    for (const svg of document.querySelectorAll<SVGSVGElement>('svg')) {
      if (svg.ownerSVGElement || drawings.has(svg) || !svg.querySelector('animate, animateTransform, animateMotion')) continue
      svg.pauseAnimations()
      drawings.add(svg)
      watch(svg)
      judgeSight(svg)
    }
  }

  // An animation the CSS drops (another class, another animation) is let go at once. The browser
  // tells it before the frame's callbacks, so before the next step: a step never brings it back (the
  // time written to a dropped animation would apply it again). Should a step have come first all the
  // same, the animation is dropped again here.
  document.addEventListener('animationcancel', event => {
    const pseudo = (event as AnimationEvent).pseudoElement || null
    for (const animation of held) {
      const effect = animation.effect as KeyframeEffect | null
      if (effect?.target !== event.target || (effect.pseudoElement || null) !== pseudo || animation.animationName !== (event as AnimationEvent).animationName) continue
      release(animation)
      animation.cancel()
    }
  }, true)

  // The page itself scrolls (not a panel inside it, which may scroll on its own): until a little after
  // its last scroll event.
  const SCROLL_REST_MS = 160
  let scrolledAt = -Infinity
  window.addEventListener('scroll', () => { scrolledAt = performance.now() }, { passive: true })

  let last = performance.now()
  function step() {
    const now = performance.now()
    const elapsed = now - last
    last = now
    if (document.hidden || now - scrolledAt < SCROLL_REST_MS) return
    // Writes only: reading an animation's state would force the browser to bring the whole page's
    // style up to date first, in the middle of the frame.
    for (const animation of held) {
      const target = (animation.effect as KeyframeEffect | null)?.target
      // Gone with its element
      if (!target?.isConnected) {
        release(animation)
        continue
      }
      const time = reached.get(animation)! + elapsed
      reached.set(animation, time)
      if (!shown(target)) continue
      const entry = written.get(animation)
      if (entry) write(animation, entry)
      else animation.currentTime = time
    }
    for (const svg of drawings) {
      if (!svg.isConnected) {
        drawings.delete(svg)
        continue
      }
      const due = (owed.get(svg) ?? 0) + elapsed / 1000
      if (!shown(svg)) {
        owed.set(svg, due)
        continue
      }
      owed.delete(svg)
      svg.setCurrentTime(svg.getCurrentTime() + due)
    }
  }

  // A new animation is taken over as soon as it starts: the frame after, with one look at the page's
  // animations however many started (asking each element for its own made the browser bring the
  // style up to date and walk every animation once per element: half a second of a booster
  // opening's reveal on a slowed-down machine). The whole page is looked over now and then, for the
  // SVG drawings and anything missed.
  let pendingScan = false
  let lastTake = 0
  const TAKE_EVERY_MS = 250
  document.addEventListener('animationstart', () => {
    if (pendingScan) return
    pendingScan = true
    // The first new animation after a quiet spell is taken over at the next frame; while they keep
    // starting (the Coffre scrolling), at most four times a second.
    const wait = Math.max(0, lastTake + TAKE_EVERY_MS - performance.now())
    setTimeout(() => requestAnimationFrame(() => {
      pendingScan = false
      lastTake = performance.now()
      take(document.getAnimations())
    }), wait)
  }, true)
  scan()
  setInterval(scan, 2000)

  let pendingStep = false
  setInterval(() => {
    if (pendingStep) return
    pendingStep = true
    requestAnimationFrame(now => {
      pendingStep = false
      // Reads first, at the start of the frame, before the step writes anything
      reveal(now)
      step()
    })
  }, 1000 / FRAMES_PER_SECOND)
})
