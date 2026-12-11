// What the 3D Altar tells the rest of the page: that it is built, and the moments of its rituals,
// so that what surrounds it (the orbs, the Temple's satellites) moves in step with it.
export type SealSignal =
  | { kind: 'ready' }
  | { kind: 'sacrifice', prelude: number, burn: number, hold: number, slam: number }
  | { kind: 'charge', ms: number }
  | { kind: 'burst' }
  | { kind: 'foil' }
  | { kind: 'brand', still: number, slam: number, beat: number, end: number }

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

// The slicing of long computations lives in utils/cooperative.ts (shared with the Labyrinth).
export { breathe, slicer } from '~/utils/cooperative'
