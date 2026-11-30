/** Cut a thin section out of the live picture to mimic a lost horizontal scan. */
function lostScanLine(y: number, thickness: number, width: number) {
  return `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 ${y + thickness}px, ${width}% ${y + thickness}px, ${width}% ${y}px, 0 ${y}px)`;
}

function shiftLiveScreen(screen: HTMLElement, bounds: DOMRect) {
  const top = screen.getBoundingClientRect().top;
  const upper = lostScanLine(Math.max(0, Math.round(bounds.top + bounds.height * .28 - top)), 5, 92);
  const lower = lostScanLine(Math.max(0, Math.round(bounds.top + bounds.height * .64 - top)), 9, 84);
  const jump = (element: HTMLElement, frames: Keyframe[]) => element.animate(
    frames.map(frame => ({ ...frame, easing: "steps(1, end)" })),
    { duration: 430 },
  );
  screen.setAttribute("data-vaal-screen-glitch", "");
  const glitch = jump(screen, [
    { transform: "none", clipPath: "none", offset: 0 },
    { transform: "translate3d(-4px,0,0)", clipPath: "none", offset: .07 },
    { transform: "translate3d(5px,-2px,0)", clipPath: upper, offset: .14 },
    { transform: "translate3d(2px,1px,0)", clipPath: "none", offset: .23 },
    { transform: "translate3d(-3px,0,0)", clipPath: lower, offset: .36 },
    { transform: "translate3d(2px,0,0)", clipPath: "none", offset: .44 },
    { transform: "translate3d(-1px,0,0)", clipPath: "none", offset: .59 },
    { transform: "none", clipPath: "none", offset: .75 },
    { transform: "none", clipPath: "none", offset: 1 },
  ]);

  // The navigation and picture lose sync for a few frames. Both stay live.
  const header = screen.querySelector<HTMLElement>(".app-header");
  const tabbar = screen.querySelector<HTMLElement>(".app-tabbar");
  const animations = [glitch];
  for (const nav of [header, tabbar]) {
    if (!nav) continue;
    animations.push(jump(nav, [
      { translate: "0 0", offset: 0 },
      { translate: "-10px 0", offset: .08 },
      { translate: "13px 0", offset: .15 },
      { translate: "4px 0", offset: .27 },
      { translate: "-7px 0", offset: .40 },
      { translate: "0 0", offset: .55 },
      { translate: "0 0", offset: 1 },
    ]));
  }
  return animations;
}

export async function playVaalScreenGlitch(card: HTMLElement, reveal: () => void) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    reveal();
    return;
  }

  const screen = card.closest<HTMLElement>("#app-wrapper");
  const prelude = card.animate([
    { transform: "scale(1)", offset: 0 },
    { transform: "scale(.974)", offset: .68 },
    { transform: "scale(1.023)", offset: 1 },
  ], { duration: 540, easing: "cubic-bezier(.35,.03,.31,1)", fill: "forwards" });
  let shift: Animation[] = [];
  let settle: Animation | undefined;

  try {
    await prelude.finished;
    if (!card.isConnected) return;

    if (screen) shift = shiftLiveScreen(screen, card.getBoundingClientRect());
    await new Promise<void>(resolve => setTimeout(resolve, 72));
    if (!card.isConnected) return;

    reveal();
    settle = card.animate([
      { transform: "scale(1.023)", offset: 0 },
      { transform: "scale(1.053)", offset: .16 },
      { transform: "scale(.991)", offset: .61 },
      { transform: "scale(1)", offset: 1 },
    ], { duration: 570, easing: "cubic-bezier(.19,.55,.28,1)" });
    await Promise.all([...shift.map(animation => animation.finished), settle.finished]);
  } finally {
    for (const animation of shift) animation.cancel();
    settle?.cancel();
    prelude.cancel();
    screen?.removeAttribute("data-vaal-screen-glitch");
  }
}
