// What a CSS animation of a custom property is worth at a given time, computed as the browser does,
// so that plugins/ambient-motion.client.ts can write that value itself (see there why).
//
// Only what it can reproduce exactly is accepted: numeric custom properties registered as <number>
// (an unregistered one does not interpolate), keyframes whose values are plain numbers, the usual
// timing functions (keywords and cubic-bezier). Anything else returns null and stays a CSS animation.

/** A timing function, as CSS defines it: x is the progress in time, the result the progress in value. */
export type Easing = (x: number) => number

/** cubic-bezier(x1, y1, x2, y2), solved for x as browsers do (Newton's method, then bisection). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Easing {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  const solve = (x: number) => {
    let t = x
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x
      if (Math.abs(error) < 1e-7) return t
      const slope = slopeX(t)
      if (Math.abs(slope) < 1e-6) break
      t -= error / slope
    }
    let low = 0, high = 1
    t = x
    while (low < high) {
      const value = sampleX(t)
      if (Math.abs(value - x) < 1e-7) return t
      if (x > value) low = t
      else high = t
      t = (low + high) / 2
      if (high - low < 1e-7) break
    }
    return t
  }
  return (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : sampleY(solve(x)))
}

const KEYWORDS: Record<string, [number, number, number, number]> = {
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
}

/** A CSS timing function, or null for one not reproduced here (steps, linear() with stops). */
export function parseEasing(text: string): Easing | null {
  const value = text.trim()
  if (value === 'linear') return x => x
  const keyword = KEYWORDS[value]
  if (keyword) return cubicBezier(...keyword)
  const match = /^cubic-bezier\(([^)]+)\)$/.exec(value)
  if (!match) return null
  const numbers = match[1]!.split(',').map(Number)
  if (numbers.length !== 4 || numbers.some(n => !Number.isFinite(n))) return null
  return cubicBezier(numbers[0]!, numbers[1]!, numbers[2]!, numbers[3]!)
}

export type Stop = { offset: number, easing: Easing, values: Record<string, number> }
export type Timing = { duration: number, delay: number, direction: string, iterations: number, fill: string }

/**
 * The values of the animated properties at `time` (milliseconds since the animation started, as
 * `animation.currentTime`), or null where the animation shows nothing (before its delay without a
 * backwards fill).
 */
export function valuesAt(stops: Stop[], timing: Timing, time: number): Record<string, number> | null {
  const { duration, delay, direction, iterations, fill } = timing
  const total = duration * iterations
  // Before its start the animation shows nothing, unless it fills backwards (Web Animations' "before
  // phase": the boundary is the delay, never earlier than the animation's own start)
  const before = time < Math.max(Math.min(delay, delay + total), 0)
  if (before && fill !== 'backwards' && fill !== 'both') return null
  const active = before ? Math.min(0, time - delay) : time - delay
  let iteration: number, progress: number
  if (duration <= 0) {
    iteration = active < 0 ? 0 : iterations
    progress = 1
  } else if (active >= total) {
    if (fill !== 'forwards' && fill !== 'both') return null
    iteration = Math.max(0, Math.ceil(iterations) - 1)
    progress = iterations % 1 || 1
  } else {
    const clamped = Math.max(0, active)
    iteration = Math.floor(clamped / duration)
    progress = (clamped % duration) / duration
  }
  const reversed = direction === 'reverse'
    || (direction === 'alternate' && iteration % 2 === 1)
    || (direction === 'alternate-reverse' && iteration % 2 === 0)
  if (reversed) progress = 1 - progress
  // The segment between two keyframes, eased by the timing function of the first one
  let index = 0
  while (index < stops.length - 2 && progress >= stops[index + 1]!.offset) index++
  const from = stops[index]!, to = stops[index + 1]!
  const span = to.offset - from.offset
  const local = span > 0 ? from.easing((progress - from.offset) / span) : 1
  const values: Record<string, number> = {}
  for (const name of Object.keys(from.values)) values[name] = from.values[name]! + (to.values[name]! - from.values[name]!) * local
  return values
}

// ---- The stylesheets: the @keyframes and @property rules of the page ----

function* rules(list: CSSRuleList): Generator<CSSRule> {
  for (const rule of Array.from(list)) {
    yield rule
    if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules) yield* rules((rule as CSSGroupingRule).cssRules)
  }
}
function* pageRules(): Generator<CSSRule> {
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList
    try { list = sheet.cssRules } catch { continue }
    yield* rules(list)
  }
}

/** The custom properties registered as plain numbers (@property with syntax "<number>"). */
function numericProperties(): Set<string> {
  const names = new Set<string>()
  for (const rule of pageRules()) {
    if (typeof CSSPropertyRule !== 'undefined' && rule instanceof CSSPropertyRule && rule.syntax.trim() === '<number>') names.add(rule.name)
  }
  return names
}

// The @keyframes and the registered properties, read once for a given set of stylesheets (a page
// brings its own when it loads): the stops of every card's foil come from the same rule.
let readFor = -1
let keyframesByName = new Map<string, CSSKeyframesRule>()
let registered = new Set<string>()
function readSheets() {
  const count = document.styleSheets.length
  if (count === readFor) return
  readFor = count
  keyframesByName = new Map()
  for (const rule of pageRules()) {
    if (rule instanceof CSSKeyframesRule) keyframesByName.set(rule.name, rule) // the last one wins
  }
  registered = numericProperties()
}

/**
 * The keyframes of `name` as stops of custom properties, when every one of them animates registered
 * numeric custom properties only, with plain numbers, and its easing is reproduced here; else null.
 * The easing of each keyframe is the one the browser gives (`keyframes`, from getKeyframes()).
 */
export function customPropertyStops(name: string, keyframes: ComputedKeyframe[]): Stop[] | null {
  readSheets()
  const found = keyframesByName.get(name)
  if (!found) return null
  const byOffset = new Map<number, Record<string, number>>()
  for (const frame of Array.from(found.cssRules) as CSSKeyframeRule[]) {
    const values: Record<string, number> = {}
    for (let i = 0; i < frame.style.length; i++) {
      const property = frame.style.item(i)
      if (!property.startsWith('--') || !registered.has(property)) return null
      const text = frame.style.getPropertyValue(property).trim()
      if (!/^-?(\d+\.?\d*|\.\d+)$/.test(text)) return null
      values[property] = Number(text)
    }
    for (const key of frame.keyText.split(',')) {
      const k = key.trim()
      const offset = k === 'from' ? 0 : k === 'to' ? 1 : k.endsWith('%') ? Number(k.slice(0, -1)) / 100 : Number.NaN
      if (!Number.isFinite(offset)) return null
      byOffset.set(offset, { ...byOffset.get(offset), ...values })
    }
  }
  const offsets = [...byOffset.keys()].sort((a, b) => a - b)
  if (offsets.length < 2 || offsets[0] !== 0 || offsets.at(-1) !== 1) return null
  const properties = Object.keys(byOffset.get(0)!)
  if (!properties.length) return null
  // Every keyframe sets every property (no implicit values to work out)
  for (const offset of offsets) {
    const values = byOffset.get(offset)!
    if (properties.some(p => values[p] === undefined) || Object.keys(values).length !== properties.length) return null
  }
  const stops: Stop[] = []
  for (const offset of offsets) {
    const frame = keyframes.find(k => Math.abs((k.computedOffset ?? k.offset ?? -1) - offset) < 1e-6)
    const easing = parseEasing(frame?.easing ?? 'ease')
    if (!easing) return null
    stops.push({ offset, easing, values: byOffset.get(offset)! })
  }
  return stops
}

/** The timing of an animation's effect, as valuesAt needs it; null for one not reproduced here. */
export function effectTiming(effect: AnimationEffect): Timing | null {
  const timing = effect.getTiming()
  const duration = Number(timing.duration)
  if (!Number.isFinite(duration) || (timing.iterationStart ?? 0) !== 0 || (timing.easing ?? 'linear') !== 'linear') return null
  return {
    duration, delay: timing.delay ?? 0, direction: timing.direction ?? 'normal',
    iterations: timing.iterations ?? 1, fill: timing.fill ?? 'none',
  }
}
