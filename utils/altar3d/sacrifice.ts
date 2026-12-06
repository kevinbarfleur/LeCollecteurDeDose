// Link between the altar and the 3D seal for the destruction of a card.
// The 3D seal registers itself while it is mounted; the altar asks it to play the sacrifice
// and falls back on the 2D ash when there is no 3D seal or when it cannot play it.

type Sacrifice = (card: HTMLElement) => Promise<boolean>;

let handler: Sacrifice | undefined;

export function registerSacrifice(next: Sacrifice | undefined) {
  handler = next;
}

export function playSealSacrifice(card: HTMLElement): Promise<boolean> {
  return handler ? handler(card).catch(() => false) : Promise.resolve(false);
}
