import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from "vue";
import gsap from "gsap";
import type { AnyVaalOutcome } from "~/types/vaalOutcome";

type Offering = {
  busy: boolean;
  dragging: boolean;
  hovering: boolean;
  cardId: string | null;
  foil: boolean;
  synthesised: boolean;
  verdict: string | null;
  bounds: DOMRect | null;
};
export type ShowcaseAltar = {
  showcaseState(): Offering | null;
  showcaseSelect(id: string): boolean;
  showcasePick(x: number, y: number): boolean;
  showcaseMove(x: number, y: number): void;
  showcaseRelease(outcome: AnyVaalOutcome): Promise<boolean>;
};

const FAN_MS = 13000;
const ORB_APPROACH_MS = 1150;
const RED_HOLD_MS = 2250;
const AFTER_RESULT_MS = { destroyed: 1200, duplicate: 1400, foil: 1550, synthesised: 3200 } as const;
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const nextFrame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
const boundsCenter = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
const ease = (p: number) => p * p * (3 - 2 * p);

export function useComptoirShowcase(
  stage: Ref<HTMLElement | null>,
  altar: Ref<ShowcaseAltar | null>,
  fan: Ref<HTMLElement | null>,
  cards: { destroyed: string; duplicate: string; foil: string } | null,
) {
  const phase = ref("eventail");
  const outcome = ref<AnyVaalOutcome | null>(null);
  const fanVisible = ref(true);
  const altarVisible = ref(false);
  const flying = ref(false);
  const active = ref(false);
  const failed = ref(false);
  const flightStyle = shallowRef<Record<string, string>>({});
  let alive = false;
  let observer: IntersectionObserver | undefined;
  let animation: gsap.core.Timeline | undefined;
  let fragmentAnimations: Animation[] = [];

  function ensureAlive() {
    // wording-ignore: a message for developers, caught below and never shown
    if (!alive) throw new DOMException("La démonstration a été fermée", "AbortError");
  }
  async function ready() {
    while (alive && (!active.value || document.hidden)) await sleep(110);
    ensureAlive();
  }
  async function paced(ms: number, update?: (p: number) => void) {
    let elapsed = 0;
    let latest = 0;
    while (elapsed < ms) {
      if (!active.value || document.hidden) { latest = 0; await ready(); }
      const now = await nextFrame();
      ensureAlive();
      if (latest) elapsed += Math.min(64, now - latest);
      latest = now;
      update?.(Math.min(1, elapsed / ms));
    }
  }
  /**
   * `paced(ms)` with nothing to draw: the same time on screen, counted by a timer instead of every
   * frame. A frame awaited only to count time made the browser draw the whole home page at the
   * screen's rate for the thirteen seconds of the fan (measured December 11, 2026). The wait still
   * stops while the scene is out of sight, noticed within a tenth of a second.
   */
  async function rest(ms: number) {
    let elapsed = 0;
    while (elapsed < ms) {
      if (!active.value || document.hidden) await ready();
      const slice = Math.min(100, ms - elapsed);
      const from = performance.now();
      await sleep(slice);
      ensureAlive();
      if (active.value && !document.hidden) elapsed += Math.min(slice + 64, performance.now() - from);
    }
  }
  async function until<T>(read: () => T | undefined | null | false): Promise<T> {
    const deadline = performance.now() + 8500;
    for (;;) {
      ensureAlive();
      const value = read();
      if (value) return value;
      if (performance.now() > deadline) throw new Error("L’Autel n’a pas préparé l’offrande.");
      await sleep(22);
    }
  }

  async function flyFan(entering: boolean) {
    fanVisible.value = true;
    await nextTick();
    const layer = fan.value;
    if (!layer) return;
    const box = layer.getBoundingClientRect();
    const items = [...layer.querySelectorAll<HTMLElement>(".comptoir-fan__piece")];
    const bounds = items.map(anchor => (anchor.querySelector(".game-card") ?? anchor).getBoundingClientRect());
    flightStyle.value = { left: box.left + "px", top: box.top + "px", width: box.width + "px", height: box.height + "px" };
    flying.value = true;
    await nextTick();
    const timeline = animation = gsap.timeline({ paused: true });
    items.forEach((card, index) => {
      const rect = bounds[index];
      const radius = Math.hypot(rect.width, rect.height);
      const origin = boundsCenter(rect);
      const offX = index === 1 ? innerWidth + radius + 54 - origin.x : -origin.x - radius - 54;
      const offY = index === 2 ? -origin.y - radius - 40 : (index - 1.6) * 79;
      const away = { x: index === 2 ? offX * -.12 : offX, y: offY, rotation: index % 2 ? 68 : -80 };
      const home = { x: 0, y: 0, rotation: 0 };
      const settings = { duration: .84, ease: entering ? "expo.out" : "power2.in" };
      timeline.fromTo(card, entering ? away : home, { ...(entering ? home : away), ...settings }, index * .085);
    });
    await paced(timeline.duration() * 1000, p => timeline.progress(p));
    if (!entering) fanVisible.value = false;
    flying.value = false;
    await nextTick();
    timeline.kill();
    gsap.set(items, { clearProps: "transform" });
    animation = undefined;
  }

  async function moveSeal(entering: boolean) {
    const seal = stage.value?.querySelector<SVGSVGElement>(".vaal-seal__stone");
    if (!seal) throw new Error("La véritable dalle de l’Autel est indisponible.");
    const selector = entering ? ".vaal-seal__shard" : ".vaal-seal__levitating";
    const parts = [...seal.querySelectorAll<SVGGElement>(selector)];
    seal.setAttribute("data-comptoir-transition", entering ? "assembling" : "scattering");
    fragmentAnimations = parts.map((part, index) => {
      const angle = -Math.PI * .92 + 2 * Math.PI * index / parts.length;
      const distance = 220 + (index % 4) * 42;
      const away = "translate(" + Math.cos(angle) * distance + "px, " + Math.sin(angle) * distance
        + "px) rotate(" + (index % 2 ? -24 : 34) + "deg)";
      const home = entering ? "none" : getComputedStyle(part).transform;
      const frames = entering
        ? [{ transform: away, opacity: 0 }, { transform: home, opacity: 1 }]
        : [{ transform: home, opacity: 1 }, { transform: away, opacity: 0 }];
      const motion = part.animate(frames, {
        duration: entering ? 1510 : 1330, delay: (index % 5) * 38,
        easing: entering ? "cubic-bezier(.16,1,.3,1)" : "cubic-bezier(.44,.04,.68,.26)", fill: "both",
      });
      motion.pause();
      return motion;
    });
    await paced(entering ? 1670 : 1490, p => {
      for (const move of fragmentAnimations) move.currentTime = p * (entering ? 1670 : 1490);
    });
    if (!entering) altarVisible.value = false;
    for (const move of fragmentAnimations) move.cancel();
    fragmentAnimations = [];
    seal.removeAttribute("data-comptoir-transition");
  }

  async function corrupt(result: keyof typeof AFTER_RESULT_MS, cardId?: string) {
    phase.value = "offrande";
    outcome.value = result;
    const engine = await until(() => altar.value);
    if (cardId) {
      if (!engine.showcaseSelect(cardId)) throw new Error("Impossible de poser la carte de démonstration.");
      await nextTick();
    }
    await until(() => {
      const state = engine.showcaseState();
      return state?.bounds && !state.busy && (cardId ? cardId === state.cardId : state.foil) ? state : null;
    });
    await paced(480);
    const card = engine.showcaseState()?.bounds;
    if (!card) throw new Error("L’offrande a quitté l’Autel.");
    const initial = boundsCenter(card);
    const start = { x: Math.min(innerWidth - 24, initial.x + Math.max(105, card.width * .93)), y: Math.max(32, initial.y - card.height * .83) };
    phase.value = "approche";
    if (!engine.showcasePick(start.x, start.y)) throw new Error("Impossible de prendre l’orbe de démonstration.");
    await nextTick();
    const target = () => boundsCenter(engine.showcaseState()?.bounds ?? card);
    await paced(ORB_APPROACH_MS, progress => {
      const to = target();
      const p = ease(progress);
      engine.showcaseMove(start.x + (to.x - start.x) * p + Math.sin(progress * Math.PI) * 15,
        start.y + (to.y - start.y) * p - Math.sin(progress * Math.PI) * 20);
    });
    phase.value = "charge";
    await paced(RED_HOLD_MS, progress => {
      const to = target();
      engine.showcaseMove(to.x + Math.sin(progress * Math.PI * 2) * card.width * .13, to.y);
    });
    phase.value = "corruption";
    if (!await engine.showcaseRelease(result)) throw new Error("Le moteur de l’Autel n’a pas confirmé le résultat « " + result + " ».");
    phase.value = "verdict";
    await paced(AFTER_RESULT_MS[result]);
  }

  async function start() {
    if (!cards) return;
    try {
      while (alive) {
        phase.value = "eventail";
        outcome.value = null;
        fanVisible.value = true;
        await rest(FAN_MS);
        phase.value = "dispersion";
        await flyFan(false);
        altarVisible.value = true;
        await nextTick();
        await until(() => stage.value?.querySelector(".vaal-seal__stone"));
        phase.value = "reconstruction";
        await moveSeal(true);
        await corrupt("destroyed", cards.destroyed);
        await corrupt("duplicate", cards.duplicate);
        await corrupt("foil", cards.foil);
        await corrupt("synthesised");
        phase.value = "dispersion-autel";
        await moveSeal(false);
        altarVisible.value = false;
        phase.value = "retour-cartes";
        await nextTick();
        await flyFan(true);
      }
    } catch (reason) {
      if (!alive) return;
      animation?.kill();
      for (const move of fragmentAnimations) move.cancel();
      observer?.disconnect();
      failed.value = true;
      console.error("[Accueil] Échec de la démonstration de l’Autel", reason);
    }
  }

  onMounted(() => {
    if (!cards || !stage.value) return;
    alive = true;
    observer = new IntersectionObserver(([entry]) => {
      active.value = entry.isIntersecting && entry.intersectionRatio >= .22;
    }, { threshold: .22 });
    observer.observe(stage.value);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) void start();
  });
  onBeforeUnmount(() => {
    alive = false;
    observer?.disconnect();
    animation?.kill();
    for (const move of fragmentAnimations) move.cancel();
  });
  return { phase, outcome, fanVisible, altarVisible, flying, active, flightStyle, failed };
}
