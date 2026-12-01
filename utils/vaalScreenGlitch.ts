export const VAAL_SYNTHESIS_CHARGE_MS = 1240;

const exposure = (brightness: number, saturation: number, contrast: number, refraction = 0, hue = 0) =>
  `brightness(${brightness}) saturate(${saturation}) contrast(${contrast}) sepia(${refraction}) hue-rotate(${hue}deg)`;

const neutralExposure = exposure(1, 1, 1);
const chargedExposure = exposure(.51, .62, 1.035);

/** Cut a thin section out of the live picture to mimic a lost horizontal scan. */
function lostScanLine(y: number, thickness: number, width: number) {
  return `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 ${y + thickness}px, ${width}% ${y + thickness}px, ${width}% ${y}px, 0 ${y}px)`;
}

function shiftLiveScreen(screen: HTMLElement, bounds: DOMRect) {
  const top = screen.getBoundingClientRect().top;
  const upper = lostScanLine(Math.max(0, Math.round(bounds.top + bounds.height * .28 - top)), 10, 96);
  const lower = lostScanLine(Math.max(0, Math.round(bounds.top + bounds.height * .64 - top)), 14, 87);
  const jump = (element: HTMLElement, frames: Keyframe[]) => element.animate(
    frames.map(frame => ({ ...frame, easing: "steps(1, end)" })),
    { duration: 590 },
  );
  screen.setAttribute("data-vaal-screen-glitch", "");
  const glitch = jump(screen, [
    { transform: "none", clipPath: "none", offset: 0 },
    { transform: "translate3d(-7px,1px,0)", clipPath: "none", offset: .07 },
    { transform: "translate3d(11px,-2px,0) skewX(-.35deg)", clipPath: upper, offset: .14 },
    { transform: "translate3d(-7px,2px,0) skewX(.22deg)", clipPath: lower, offset: .23 },
    { transform: "translate3d(5px,0,0)", clipPath: "none", offset: .34 },
    { transform: "translate3d(-3px,0,0)", clipPath: upper, offset: .44 },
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
      { translate: "-16px 0", offset: .08 },
      { translate: "20px 0", offset: .15 },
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

  const screen = card.closest<HTMLElement>("[data-vaal-screen], #app-wrapper");
  const prelude = card.animate([
    { transform: "scale(1)", filter: "brightness(1)", offset: 0 },
    { transform: "scale(.977)", filter: "brightness(1.10)", offset: .65 },
    { transform: "scale(.951)", filter: "brightness(1.21)", offset: .88 },
    { transform: "scale(1.022)", filter: "brightness(1.24)", offset: 1 },
  ], { duration: VAAL_SYNTHESIS_CHARGE_MS, easing: "cubic-bezier(.29,.05,.41,1)", fill: "forwards" });
  const approach = screen?.animate([
    { filter: neutralExposure, offset: 0 },
    { filter: exposure(.82, .82, 1.04), offset: .24 },
    { filter: exposure(.67, .65, 1.04), offset: .59 },
    { filter: exposure(.60, .71, 1.1), offset: .72 },
    { filter: chargedExposure, offset: 1 },
  ], { duration: VAAL_SYNTHESIS_CHARGE_MS, fill: "forwards" });
  let shift: Animation[] = [];
  let light: Animation | undefined;
  let settle: Animation | undefined;

  try {
    await prelude.finished;
    if (!card.isConnected) return;

    if (screen) {
      shift = shiftLiveScreen(screen, card.getBoundingClientRect());
      light = screen.animate([
        { filter: chargedExposure, offset: 0 },
        { filter: exposure(1.47, .71, .88, .18, 92), offset: .09 },
        { filter: exposure(2.33, .60, .55, .57, 154), offset: .17 },
        { filter: exposure(1.99, .72, .70, .41, 141), offset: .30 },
        { filter: exposure(1.3, .86, .97, .09, 38), offset: .50 },
        { filter: neutralExposure, offset: .86 },
        { filter: neutralExposure, offset: 1 },
      ], { duration: 650, fill: "both" });
    }
    await new Promise<void>(resolve => setTimeout(resolve, 92));
    if (!card.isConnected) return;

    reveal();
    settle = card.animate([
      { transform: "scale(1.023)", filter: "brightness(1.24)", offset: 0 },
      { transform: "scale(1.053)", filter: "brightness(1.16)", offset: .16 },
      { transform: "scale(.991)", filter: "brightness(1.04)", offset: .61 },
      { transform: "scale(1)", filter: "brightness(1)", offset: 1 },
    ], { duration: 650, easing: "cubic-bezier(.19,.55,.28,1)" });
    await Promise.all([...shift.map(animation => animation.finished), light?.finished, settle.finished]);
  } finally {
    for (const animation of shift) animation.cancel();
    settle?.cancel();
    light?.cancel();
    approach?.cancel();
    prelude.cancel();
    screen?.removeAttribute("data-vaal-screen-glitch");
  }
}
