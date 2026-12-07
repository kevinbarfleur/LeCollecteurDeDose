// What the 3D Altar tells the rest of the page: that it is built, and the moments of its rituals,
// so that what surrounds it (the orbs, the Temple's satellites) moves in step with it.
export type SealSignal =
  | { kind: 'ready' }
  | { kind: 'sacrifice', prelude: number, burn: number, hold: number, slam: number }
  | { kind: 'charge', ms: number }
  | { kind: 'burst' }
  | { kind: 'foil' }

const listeners = new Set<(signal: SealSignal) => void>()
let ready = false

export function signalSeal(signal: SealSignal) {
  if (signal.kind === 'ready') ready = true
  for (const listener of listeners) listener(signal)
}

export function onSeal(listener: (signal: SealSignal) => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** The 3D Altar of the page is built (or has fallen back to the 2D seal). */
export const sealIsReady = () => ready

/** The 3D Altar is gone (its component unmounted). */
export function forgetSeal() {
  ready = false
}

/** Gives the page a frame to breathe in the middle of a long computation. */
export function breathe() {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler
  return scheduler?.yield ? scheduler.yield() : new Promise<void>(resolve => setTimeout(resolve, 0))
}

/** A slicer for long loops: call it often, it yields once the slice has run for `budget` ms. */
export function slicer(budget = 8) {
  let start = performance.now()
  return async () => {
    if (performance.now() - start < budget) return
    await breathe()
    start = performance.now()
  }
}
