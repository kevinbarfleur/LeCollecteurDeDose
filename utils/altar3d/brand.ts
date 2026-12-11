// Link between the altar and the 3D seal for the corruption of a card (its third Vaal of too many).
// The 3D seal registers itself while it is mounted; the altar asks it to play the brand, and is told
// the moment the card must take its corrupted finish. Without a 3D seal, the card is marked at once.
type Brand = { play(mark: () => void): Promise<boolean>, clear(): void }
let handler: Brand | undefined
export function registerBrand(next: Brand | undefined) {
  handler = next
}
export function playSealBrand(mark: () => void): Promise<boolean> {
  return handler ? handler.play(mark).catch(() => false) : Promise.resolve(false)
}
/** The card left the altar: its scar fades. */
export function clearSealBrand() {
  handler?.clear()
}