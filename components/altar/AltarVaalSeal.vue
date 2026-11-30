<script setup lang="ts">
const props = defineProps<{
  foil: boolean;
  synthesised: boolean;
  proximity: number;
  orbAngle: number;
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
const canvas = ref<HTMLCanvasElement | null>(null);
const motion = usePreferredReducedMotion();
const onScreen = useElementVisibility(canvas);
let frame = 0;
let context: CanvasRenderingContext2D | null = null;
let observer: ResizeObserver | undefined;
let last = 0;
let age = 0;
let foilLight = 0;
let foilArrival = 0;
let heat = 0;
let direction = 0;
let seed = 3319;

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

function glow(ctx: CanvasRenderingContext2D, angle: number, tint: string, opacity: number, size: number) {
  if (opacity < .01) return;
  const x = 180 + 120 * Math.cos(angle);
  const y = 225 + 160 * Math.sin(angle);
  const gradient = ctx.createRadialGradient(x, y, 2, x, y, size);
  gradient.addColorStop(0, `rgba(${tint}, ${opacity})`);
  gradient.addColorStop(.43, `rgba(${tint}, ${opacity * .32})`);
  gradient.addColorStop(1, `rgba(${tint}, 0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(x - size, y - size, size * 2, size * 2);
}

function draw(now: number) {
  frame = 0;
  if (!context) return;
  const ctx = context;
  const reduced = motion.value === "reduce";
  const elapsed = last ? Math.min((now - last) / 1000, .05) : 1 / 60;
  last = now;
  const red = props.proximity;
  const foil = props.foil ? 1 - red * .94 : 0;
  const angleDelta = props.orbAngle - direction;
  if (!reduced) age += elapsed;
  foilArrival *= reduced ? 0 : Math.exp(-elapsed * 2.15);
  foilLight += (foil - foilLight) * (reduced ? 1 : 1 - Math.exp(-elapsed * (foil > foilLight ? 4.2 : 9)));
  heat += (red - heat) * (reduced ? 1 : 1 - Math.exp(-elapsed * (red > heat ? 15 : 6)));
  direction += Math.atan2(Math.sin(angleDelta), Math.cos(angleDelta)) * (reduced ? 1 : 1 - Math.exp(-elapsed * 9));

  ctx.clearRect(-40, -40, 440, 530);
  const prism = age * .66 - .7;
  const ember = direction + Math.sin(age * 5) * .15;
  const prismLight = foilLight * (1 + foilArrival * .7);
  glow(ctx, prism, "108, 206, 174", prismLight * .35, 78);
  glow(ctx, prism + Math.PI, "199, 146, 226", prismLight * .31, 74);
  glow(ctx, prism + 1.9, "255, 187, 123", prismLight * .15, 52);
  glow(ctx, ember, "215, 42, 22", heat * .68, 106);
  glow(ctx, ember + 1.02, "237, 70, 34", heat * .34, 65);
  glow(ctx, ember - 2.37, "187, 40, 24", heat * .22, 68);

  // Light travels along short sections of the incised tracks, behind the card.
  for (let i = 0; i < 38; i++) {
    const angle = i / 38 * Math.PI * 2;
    const peak = Math.max(0, Math.cos((angle - prism) * 2)) ** 4;
    const hot = Math.max(0, Math.cos(angle - ember)) ** 6;
    const redLight = heat * (.67 * hot + .1) * (.83 + .17 * Math.sin(age * 9 - i));
    const foilStroke = prismLight * peak * .68;
    const alpha = Math.max(redLight, foilStroke);
    if (alpha < .035) continue;
    ctx.strokeStyle = redLight > foilStroke ? `rgba(255,119,71,${alpha})` : `hsla(${157 + 115 * (i % 9) / 8},54%,77%,${alpha})`;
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
    const angle = redMote
      ? ember + (mote.angle - .5) * 3.8 + life * (.2 + mote.drift * .72)
      : mote.angle * Math.PI * 2 + age * .12 + life * .12;
    const lift = life * (14 + mote.drift * (redMote ? 76 : 43));
    const x = 180 + Math.cos(angle) * (120 + 27 * mote.drift) + Math.sin(angle) * lift * .3;
    const y = 225 + Math.sin(angle) * (159 + 33 * mote.drift) - lift;
    const wake = redMote ? 1 : .45 + .55 * Math.max(0, Math.cos((angle - prism) * 2));
    const alpha = Math.sin(life * Math.PI) ** 1.5 * strength * wake * (redMote ? .98 : .95);
    const size = mote.size * (1.05 - life * .48);
    const tint = redMote
      ? (mote.drift > .7 ? "255, 208, 153" : "255, 107, 64")
      : (mote.drift > .58 ? "217, 172, 239" : "175, 227, 207");
    if (size > 1.15) {
      ctx.fillStyle = `rgba(${tint}, ${alpha * .18})`;
      ctx.beginPath();
      ctx.ellipse(x, y, size * 2.3, size * 2.3, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(${tint}, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * (redMote ? 1.55 : .8), -.46, 0, 2 * Math.PI);
    ctx.fill();
  }

  if (!reduced && onScreen.value && !document.hidden && (foil || red || foilLight > .008 || heat > .008)) {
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

watch([onScreen, motion, () => props.foil, () => props.proximity, () => props.orbAngle], () => {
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
    <svg viewBox="0 0 360 450" class="vaal-seal__stone">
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
      </defs>

      <path :d="plate" fill="#080607" stroke="#060507" stroke-width="4" transform="translate(0 4)"/>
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
      <use :href="fragment('sigil')" x="180" y="76"/>
      <use :href="fragment('sigil')" x="180" y="374" transform="rotate(180 180 374)"/>
      <use :href="fragment('sigil')" transform="translate(62 225) rotate(-90) scale(.69)"/>
      <use :href="fragment('sigil')" transform="translate(298 225) rotate(90) scale(.69)"/>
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
