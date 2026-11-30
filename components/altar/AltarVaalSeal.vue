<script setup lang="ts">
import { TIER_COLORS } from "~/constants/colors";
import type { CardTier } from "~/types/card";

const props = defineProps<{
  foil: boolean;
  synthesised: boolean;
  tier?: CardTier;
  corrupting: boolean;
  carvedSocket?: boolean;
}>();

const id = useId();
const fragment = (name: string) => `#${id}-${name}`;
const paint = (name: string) => `url(${fragment(name)})`;

// The same incisions are used for the cut, the bevel and the inlaid bronze.
const glyphs = [
  "M-6 5V-4L0-9 6-4V5M-6-1H6M0-5V7",
  "M-7 5V-5H-3V2H3V-5H7V5M-4 8H4",
  "M-7-4H-2L0-8 2-4H7L0 7ZM0-3V2",
  "M-7 6L0-7 7 6M-4 1H4M-3 7L0 4 3 7",
  "M-7-6L-2-1-7 5M7-6L2-1 7 5M0-7V7",
  "M-6 6V-5L-2-8 2-4 6-7V6M-6 2H6",
  "M-7-4L0-8 7-4 0 5ZM-5 7H5M0-3V1",
];
const inscriptions = Array.from({ length: 36 }, (_, index) => {
  const angle = ((index + .5) / 36) * 2 * Math.PI;
  return {
    transform: `translate(${180 + 134 * Math.sin(angle)} ${225 - 176 * Math.cos(angle)}) rotate(${(index + .5) * 10})`,
    path: glyphs[(index * 3 + Math.floor(index / 5)) % glyphs.length],
  };
});
const plate = "M180 10C220 11 250 21 276 44L281 52 290 55C326 88 346 145 348 207L345 227 349 240C347 321 314 391 271 420L255 425 246 432C225 441 202 445 180 445 136 445 103 429 76 405L68 391 59 387C28 355 12 300 11 242L15 220 12 208C15 138 36 80 70 51L80 48 85 38C112 19 144 10 180 10Z";
const socket = "M102 90H257L275 108V343L258 360H102L85 343V109Z";

// Each fragment shares its cut with its neighbour. The cuts meet under the card slot.
const cuts = [
  [[96, -34], [122, 23], [133, 41], [128, 58], [139, 74], [153, 116], [180, 225]],
  [[312, -25], [280, 48], [269, 71], [275, 83], [259, 101], [239, 105], [229, 128], [180, 225]],
  [[420, 305], [342, 292], [312, 287], [297, 299], [275, 294], [248, 321], [180, 225]],
  [[175, 507], [180, 445], [188, 423], [180, 407], [194, 394], [196, 366], [180, 225]],
  [[29, 464], [69, 386], [81, 364], [78, 350], [101, 334], [110, 315], [180, 225]],
  [[-49, 151], [16, 168], [42, 175], [59, 196], [85, 193], [103, 207], [180, 225]],
];
const outerCorners = [[], [[435, -25]], [[445, 465], [278, 509]], [], [[-44, 465]], [[-44, -34]]];
const movement = [
  { x: 1.5, y: -7.5, yaw: -.65, pivot: [184, 59], beat: .1 },
  { x: 9, y: -2.6, yaw: 1.5, pivot: [295, 159], beat: .8 },
  { x: 7, y: 6.5, yaw: 1.35, pivot: [274, 342], beat: 1.8 },
  { x: -3.6, y: 8, yaw: -.8, pivot: [128, 387], beat: 2.3 },
  { x: -8, y: 3.5, yaw: -1.5, pivot: [60, 281], beat: 3.2 },
  { x: -5.8, y: -5, yaw: 1.15, pivot: [79, 103], beat: 4.7 },
];
const fragments = cuts.map((cut, i) => {
  const next = cuts[(i + 1) % cuts.length];
  const perimeter = [...cut].reverse().concat(outerCorners[i], next);
  return {
    ...movement[i],
    clip: `M${perimeter.join("L")}Z`,
    seam: `M${perimeter.join("L")}`,
  };
});
const stone = ref<SVGSVGElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const motion = usePreferredReducedMotion();
const onScreen = useElementVisibility(canvas);
let shardNodes: SVGGElement[] = [];
let frame = 0;
let context: CanvasRenderingContext2D | null = null;
let observer: ResizeObserver | undefined;
let last = 0;
let age = 0;
let foilLight = 0;
let foilArrival = 0;
let heat = 0;
let fracture = 0;
let impactTime = 0;
let splitting = false;
let seed = 3319;

const foilTint = computed(() => {
  const palette = TIER_COLORS[props.tier ?? "T3"];
  const highlights = palette.secondary.slice(1).match(/../g) ?? [];
  return { base: palette.glowRgba, light: highlights.map(channel => parseInt(channel, 16)).join(",") };
});

function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

const motes = Array.from({ length: 100 }, () => ({
  phase: random(),
  angle: random(),
  speed: .56 + random() * .93,
  drift: random(),
  size: .42 + random() ** 2 * 1.55,
  tone: random(),
}));

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, tint: string, opacity: number, size: number) {
  if (opacity < .01) return;
  const gradient = ctx.createRadialGradient(x, y, 2, x, y, size);
  gradient.addColorStop(0, `rgba(${tint}, ${opacity})`);
  gradient.addColorStop(.43, `rgba(${tint}, ${opacity * .32})`);
  gradient.addColorStop(1, `rgba(${tint}, 0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(x - size, y - size, size * 2, size * 2);
}

function moveStone(open: boolean, elapsed: number) {
  if (open && !splitting) impactTime = 0;
  impactTime += elapsed;
  fracture += (Number(open) - fracture) * (1 - Math.exp(-elapsed * (open ? 15 : 32)));
  const moving = open || fracture > .012;

  if (moving !== splitting) {
    stone.value?.toggleAttribute("data-fracturing", moving);
    splitting = moving;
  }
  if (!moving) return;

  // A short impact leads into smaller, weighted tremors. Each stone moves as one rigid piece.
  const impulse = open ? Math.sin(impactTime * 27) * Math.exp(-impactTime * 6) : 0;
  for (const [i, shard] of shardNodes.entries()) {
    const { x, y, yaw, pivot, beat } = fragments[i];
    const tremor = Math.sin(age * 44 + beat) * .68 + Math.sin(age * 71 - beat) * .32;
    const spread = fracture * (1 + impulse * .32);
    const shake = (open ? 1.5 : .4) * fracture * tremor;
    shard.setAttribute("transform", `translate(${x * spread + shake} ${y * spread - shake * .56}) rotate(${yaw * spread + shake * .26} ${pivot.join(" ")})`);
  }
}

function draw(now: number) {
  frame = 0;
  if (!context) return;
  const ctx = context;
  const reduced = motion.value === "reduce";
  const elapsed = last ? Math.min((now - last) / 1000, .05) : 1 / 60;
  last = now;
  const red = Number(props.corrupting);
  const foil = props.foil ? 1 - red : 0;
  if (!reduced) age += elapsed;
  foilArrival *= reduced ? 0 : Math.exp(-elapsed * 2.15);
  foilLight += (foil - foilLight) * (reduced ? 1 : 1 - Math.exp(-elapsed * (foil > foilLight ? 4.2 : 9)));
  heat += (red - heat) * (reduced ? 1 : 1 - Math.exp(-elapsed * (red > heat ? 18 : 22)));
  if (reduced) {
    fracture = 0;
    stone.value?.removeAttribute("data-fracturing");
    splitting = false;
  } else {
    moveStone(props.corrupting, elapsed);
  }

  ctx.clearRect(-40, -40, 440, 530);
  const tint = foilTint.value;
  const foilBloom = foilLight * (1 + foilArrival * .55);
  const breathe = .89 + .11 * Math.sin(age * 1.65);
  glow(ctx, 180, 86, tint.base, foilBloom * .38 * breathe, 92);
  glow(ctx, 176, 360, tint.base, foilBloom * .45, 96);
  glow(ctx, 80, 241, tint.base, foilBloom * .3, 73);
  glow(ctx, 285, 213, tint.base, foilBloom * .32 * breathe, 74);

  // The card is the source of corruption. Passing across it cannot steer the light.
  const pulse = heat * (.91 + Math.sin(age * 10) * .09);
  glow(ctx, 79, 218, "218, 44, 26", pulse * .58, 102);
  glow(ctx, 281, 218, "218, 44, 26", pulse * .58, 102);
  glow(ctx, 180, 357, "238, 67, 34", pulse * .54, 107);
  glow(ctx, 180, 87, "171, 30, 21", pulse * .36, 80);

  // Small highlights travel through the inlay while the main halo stays in place.
  for (let i = 0; i < 38; i++) {
    const angle = i / 38 * Math.PI * 2;
    const glint = Math.max(0, Math.sin(angle * 4 - age * 2.4)) ** 3;
    const redLight = pulse * (.18 + .29 * Math.abs(Math.cos(angle + .18))) * (.82 + .18 * Math.sin(age * 11 - i * 1.51));
    const foilStroke = foilBloom * (.13 + glint * .58);
    const alpha = Math.max(redLight, foilStroke);
    if (alpha < .035) continue;
    ctx.strokeStyle = redLight > foilStroke ? `rgba(255,119,71,${alpha})` : `rgba(${tint.light}, ${alpha})`;
    ctx.lineWidth = i % 3 ? 1.1 : 1.9;
    ctx.beginPath();
    ctx.ellipse(180, 225, i % 3 ? 151 : 119, i % 3 ? 194 : 152, 0, angle, angle + .06 + i % 4 * .021);
    ctx.stroke();
  }

  for (const mote of motes) {
    const redMote = mote.tone >= .46;
    const strength = redMote ? heat : foilLight;
    if (strength < .02) continue;
    const life = (mote.phase + age * mote.speed * (redMote ? .83 : .37)) % 1;
    const angle = mote.angle * Math.PI * 2 + life * .17;
    const lift = life * (10 + mote.drift * (redMote ? 67 : 44));
    const x = 180 + Math.cos(angle) * (124 + 24 * mote.drift + lift * .32);
    const y = 225 + Math.sin(angle) * (159 + 30 * mote.drift) - lift;
    const alpha = Math.sin(life * Math.PI) ** 1.5 * strength * (redMote ? .95 : .84);
    const size = mote.size * (1.05 - life * .48);
    const moteTint = redMote
      ? (mote.drift > .7 ? "255, 208, 153" : "255, 107, 64")
      : (mote.drift > .58 ? tint.light : tint.base);
    if (size > 1.15) {
      ctx.fillStyle = `rgba(${moteTint}, ${alpha * .18})`;
      ctx.beginPath();
      ctx.ellipse(x, y, size * 2.3, size * 2.3, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(${moteTint}, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * (redMote ? 1.55 : .8), -.46, 0, 2 * Math.PI);
    ctx.fill();
  }

  if (!reduced && onScreen.value && !document.hidden && (foil || red || foilLight > .008 || heat > .008 || splitting)) {
    frame = requestAnimationFrame(draw);
  } else {
    last = 0;
  }
}

function schedule() {
  cancelAnimationFrame(frame);
  frame = 0;
  last = 0;
  if (onScreen.value && !document.hidden) frame = requestAnimationFrame(draw);
}

onMounted(() => {
  const element = canvas.value;
  if (!element) return;
  shardNodes = Array.from(stone.value?.querySelectorAll<SVGGElement>(".vaal-seal__shard") ?? []);
  context = element.getContext("2d");
  observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    const dpr = Math.min(devicePixelRatio, 2);
    element.width = Math.max(1, Math.round(width * dpr));
    element.height = Math.max(1, Math.round(height * dpr));
    context?.setTransform(element.width / 440, 0, 0, element.height / 530, element.width * 40 / 440, element.height * 40 / 530);
    schedule();
  });
  observer.observe(element);
  document.addEventListener("visibilitychange", schedule);
});

watch(() => props.foil, value => {
  if (value) foilArrival = 1;
});

watch([onScreen, motion, () => props.foil, () => props.corrupting, foilTint], () => {
  if (!frame || !onScreen.value || motion.value === "reduce") schedule();
});

onBeforeUnmount(() => {
  observer?.disconnect();
  cancelAnimationFrame(frame);
  document.removeEventListener("visibilitychange", schedule);
});
</script>

<template>
  <div class="vaal-seal" :class="{ 'vaal-seal--synthesised': synthesised }" aria-hidden="true">
    <svg ref="stone" viewBox="0 0 360 450" class="vaal-seal__stone">
      <defs>
        <linearGradient :id="`${id}-bevel`" x2=".62" y2="1">
          <stop stop-color="#64503f"/><stop offset=".28" stop-color="#2d221d"/>
          <stop offset=".7" stop-color="#120f11"/><stop offset="1" stop-color="#392521"/>
        </linearGradient>
        <radialGradient :id="`${id}-obsidian`" cx=".35" cy=".26" r=".83">
          <stop stop-color="#302421"/><stop offset=".58" stop-color="#1e1718"/><stop offset="1" stop-color="#110e12"/>
        </radialGradient>
        <linearGradient :id="`${id}-bronze`" x2=".86" y2="1">
          <stop stop-color="#af8863"/><stop offset=".32" stop-color="#79503b"/>
          <stop offset=".54" stop-color="#4b332b"/><stop offset=".78" stop-color="#886445"/><stop offset="1" stop-color="#52362d"/>
        </linearGradient>
        <clipPath :id="`${id}-plate`"><path :d="plate"/></clipPath>
        <linearGradient v-if="carvedSocket" :id="`${id}-socket-rim`" x2=".2" y2="1">
          <stop stop-color="#1b1010"/><stop offset=".47" stop-color="#392826"/><stop offset="1" stop-color="#836047"/>
        </linearGradient>
        <linearGradient v-if="carvedSocket" :id="`${id}-socket-floor`" x2=".35" y2="1">
          <stop stop-color="#100c0e"/><stop offset=".44" stop-color="#211718"/><stop offset="1" stop-color="#2c201d"/>
        </linearGradient>
        <clipPath v-if="carvedSocket" :id="`${id}-socket-floor-clip`"><path :d="socket"/></clipPath>
        <clipPath v-for="(part, i) in fragments" :id="`${id}-piece-${i}`" :key="i">
          <path :d="part.clip"/>
        </clipPath>
        <filter :id="`${id}-grain`" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".47" numOctaves="3" seed="29" stitchTiles="stitch"/>
          <feColorMatrix type="saturate" values="0"/>
        </filter>
        <g :id="`${id}-traces`" fill="none">
          <path d="M88 68A154 195 0 0 1 265 61M289 86A154 195 0 0 1 318 309M307 336A154 195 0 0 1 103 393M79 372A154 195 0 0 1 68 92"/>
          <path d="M96 77A144 184 0 0 1 267 78M277 88A144 184 0 0 1 290 345M278 359A144 184 0 0 1 103 380M88 369A144 184 0 0 1 81 88"/>
          <path d="M94 112A118 153 0 0 1 156 75M204 75A118 153 0 0 1 267 113M283 139A118 153 0 0 1 294 255M279 306A118 153 0 0 1 185 377M172 377A118 153 0 0 1 86 317M67 273A118 153 0 0 1 78 139"/>
          <path d="M95 135L180 65 265 135 296 225 265 315 180 385 95 315 64 225Z M75 191L106 163 106 146 138 120M285 259L254 287 254 304 222 330 M285 191L254 163 254 146 222 120M75 259L106 287 106 304 138 330"/>
          <path d="M77 126l15-5-4-13m195 18-15-5 4-13M77 324l15 5-4 13m195-18-15 5 4 13"/>
          <path v-for="glyph in inscriptions" :key="glyph.transform" :transform="glyph.transform" :d="glyph.path"/>
        </g>
        <g :id="`${id}-sigil`" stroke-linejoin="bevel">
          <path d="M0-22 20-5 14 9 0 23-14 9-20-5Z" fill="#130d0e" stroke="#856045"/>
          <path d="M0-15 13-4 9 6 0 15-9 6-13-4Z" fill="#43241f" stroke="#ac7550"/>
          <path d="M-8-3 0-8 8-3 0 2Z" fill="#aa5f3d"/>
          <path d="M-17-9l-8 2 5 13h5m32-15 8 2-5 13h-5M0 2v8" fill="none" stroke="#8e6948"/>
        </g>
        <g :id="`${id}-face`">
          <path :d="plate" :fill="paint('bevel')" stroke="#110c0b" stroke-width="1.4"/>
          <path :d="plate" :fill="paint('obsidian')" transform="translate(7 5) scale(.961 .968)"/>
          <g :clip-path="paint('plate')">
            <path d="M-8 131 75 53 119 42 166 82 132 151 53 206 21 272ZM195 16l105 21 62 113-57 34-26-25-53-13-60-64ZM2 335l55-61 66 12 88 92-53 59-76-12ZM222 446l-17-64 56-78 64-9 35-66-4 152Z" fill="#ad7552" opacity=".08"/>
            <path d="M-8 148 72 68 115 59 148 97 123 147 66 168 49 216 18 267ZM186 19l84 36 50 81-30-13-38 4-74-58ZM16 339l45-61 41 13 36 65-37 50-58-27Z" fill="#100d11" opacity=".32"/>
            <rect width="360" height="450" :filter="paint('grain')" opacity=".21" style="mix-blend-mode: soft-light"/>
            <g fill="none" stroke-linejoin="bevel">
              <path d="M16 168l26 7 17 21 26-3 18 14M21 169l21 6 2-18 16-14 M280 48l-11 23 6 12-16 18-20 4-10 23m40-57-18-5-20 16M342 292l-30-5-15 12-22-5-27 27m64-34 4-19-14-12M69 386l12-22-3-14 23-16 9-19m-29 49 20 12 24-2 14-13M180 445l8-22-8-16 14-13m-6 29 15 1 9 11 M122 23l11 18-5 17 11 16" stroke="#0b0809" stroke-width="2.4"/>
              <path d="M17 169l25 7 17 21 26-3 18 14M280 50l-10 22 6 12-16 18-20 4-10 23M342 294l-30-5-15 12-22-5-27 27M70 387l12-22-3-14 23-16 9-19M181 445l8-22-8-16 14-13M123 23l11 18-5 17 11 16" stroke="#8e6850" opacity=".48" stroke-width=".75"/>
            </g>
          </g>
          <use :href="fragment('traces')" stroke="#0c0809" stroke-width="3" opacity=".9"/>
          <use :href="fragment('traces')" :stroke="paint('bronze')" stroke-width="1.25" stroke-linejoin="bevel" transform="translate(0 .65)"/>
          <g v-if="carvedSocket" class="vaal-seal__socket">
            <path d="M98 82H261L283 104V346L261 368H99L77 347V105Z" :fill="paint('socket-rim')" stroke="#432d24" stroke-width="1.35"/>
            <path :d="socket" :fill="paint('socket-floor')" stroke="#120b0c" stroke-width="2"/>
            <g :clip-path="paint('socket-floor-clip')">
              <path d="M84 108l20-19h154l19 19v11l-25-18H110l-25 22z" fill="#0e090a" opacity=".61"/>
              <path d="M81 334l25 24h150l22-22v17l-18 17H101l-23-19z" fill="#694836" opacity=".35"/>
              <rect x="83" y="88" width="195" height="274" :filter="paint('grain')" opacity=".16" style="mix-blend-mode: soft-light"/>
              <g fill="none" stroke-linejoin="bevel">
                <path d="M96 151V114L114 102H150m60 0h36l18 12v37M264 299v36l-18 14h-36m-60 0h-36l-18-14v-36" stroke="#73503b" opacity=".65"/>
                <path d="M85 168l19 9 6 17-9 15m174 91-21 5-11 12-18 2-8 15M177 359l8-12-3-10" stroke="#100b0c" stroke-width="2"/>
                <path d="M180 172l27 32-27 32-27-32z m0 11 17 21-17 21-17-21z M180 163v10m0 63v10m-37-42h10m54 0h10" stroke="#0d090a" stroke-width="2.8"/>
                <path d="M180 173l27 32-27 32-27-32z m0 11 17 21-17 21-17-21z M180 165v9m0 63v9m-37-41h10m54 0h10" stroke="#795844" opacity=".75"/>
              </g>
            </g>
            <path d="M88 344l15 15h154l16-15" fill="none" stroke="#9f7552" opacity=".57"/>
          </g>
          <use :href="fragment('sigil')" x="180" y="76"/>
          <use :href="fragment('sigil')" x="180" y="374" transform="rotate(180 180 374)"/>
          <use :href="fragment('sigil')" transform="translate(62 225) rotate(-90) scale(.69)"/>
          <use :href="fragment('sigil')" transform="translate(298 225) rotate(90) scale(.69)"/>
        </g>
      </defs>

      <g class="vaal-seal__whole">
        <path :d="plate" fill="#080607" stroke="#060507" stroke-width="4" transform="translate(0 4)"/>
        <use :href="fragment('face')"/>
      </g>
      <g class="vaal-seal__pieces">
        <g v-for="(part, i) in fragments" :key="i" class="vaal-seal__shard">
          <g :clip-path="paint('piece-' + i)">
            <path :d="plate" fill="#110a0a" transform="translate(0 3)"/>
            <use :href="fragment('face')"/>
          </g>
          <g :clip-path="paint('plate')" fill="none" stroke-linejoin="bevel">
            <path :d="part.seam" stroke="#100809" stroke-width="2.2"/>
            <path :d="part.seam" stroke="#865645" stroke-width=".7"/>
          </g>
        </g>
      </g>
    </svg>
    <canvas ref="canvas" class="vaal-seal__light" />
  </div>
</template>

<style scoped>
.vaal-seal {
  position: absolute;
  z-index: 0;
  inset: -1.5% -2%;
  pointer-events: none;
}

.vaal-seal__stone {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 12px 13px #000a);
  overflow: visible;
}

.vaal-seal__pieces,
.vaal-seal__stone[data-fracturing] .vaal-seal__whole {
  display: none;
}

.vaal-seal__stone[data-fracturing] .vaal-seal__pieces {
  display: inline;
}

.vaal-seal__light {
  position: absolute;
  inset: -8.8889% -11.1111%;
  width: 122.2222%;
  height: 117.7778%;
  mix-blend-mode: screen;
}

.vaal-seal--synthesised .vaal-seal__stone {
  filter: drop-shadow(0 0 10px #46635c88) drop-shadow(0 12px 13px #000a);
}
</style>
