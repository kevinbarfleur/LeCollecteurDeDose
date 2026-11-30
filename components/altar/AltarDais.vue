<script setup lang="ts">
import type { AnyVaalOutcome } from "~/types/vaalOutcome";

defineProps<{
  phase: "charge" | "reveal" | null;
  outcome: AnyVaalOutcome | null;
  arrival?: string;
}>();

const runes = ["⟐", "⋮", "◇", "✦", "⋮", "⟐", "◇", "⋮", "✧", "⟐", "⋮", "◇"];
const fragments = Array.from({ length: 18 }, (_, index) => {
  const angle = index * Math.PI * 2 / 18;
  const distance = 65 + (index % 4) * 12;
  return {
    "--fragment-x": Math.round(Math.cos(angle) * distance) + "px",
    "--fragment-y": Math.round(Math.sin(angle) * distance) + "px",
    "--fragment-angle": index * 20 + "deg",
    "--fragment-delay": (index % 6) * 45 + "ms",
  };
});
</script>

<template>
  <div class="altar-dais" :data-phase="phase ?? undefined" :data-issue="outcome ?? undefined" aria-hidden="true">
    <span class="altar-dais__vapor" />
    <span class="altar-dais__foundation" />
    <span class="altar-dais__bronze" />
    <span class="altar-dais__stone" />
    <span class="altar-dais__ring altar-dais__ring--scale" />
    <span class="altar-dais__ring altar-dais__ring--engraving" />
    <span class="altar-dais__ring altar-dais__ring--inner" />
    <span class="altar-dais__cross" />
    <div class="altar-dais__script">
      <span v-for="(rune, index) in runes" :key="index" :style="{ '--rune-angle': index * 30 + 'deg', '--rune-delay': index * 34 + 'ms' }">
        <i>{{ rune }}</i>
      </span>
    </div>
    <span v-for="angle in [0, 90, 180, 270]" :key="angle" class="altar-dais__clasps" :style="{ '--clasp-angle': angle + 'deg' }">
      <i />
    </span>
    <span v-if="arrival" :key="arrival" class="altar-dais__landing" />
    <span v-if="phase === 'charge'" class="altar-dais__seal" />
    <div v-if="phase === 'reveal'" class="altar-dais__release">
      <span class="altar-dais__wave" />
      <span v-for="(style, index) in fragments" :key="index" class="altar-dais__fragment" :style="style" />
    </div>
  </div>
</template>

<style scoped>
.altar-dais {
  --cut: polygon(29% 2%, 71% 2%, 96% 24%, 100% 50%, 96% 76%, 71% 98%, 29% 98%, 4% 76%, 0 50%, 4% 24%);
  --dais-light: rgba(var(--rite-light), 0.72);
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  color: #bda176;
}

.altar-dais__foundation,
.altar-dais__bronze,
.altar-dais__stone {
  position: absolute;
  clip-path: var(--cut);
}

.altar-dais__foundation {
  inset: 4% 0 -3%;
  background: repeating-linear-gradient(174deg, #17100f 0 3px, #30241d 4px, #0c0909 6px, #100d0e 11px);
  box-shadow: inset 0 -18px 30px #070506;
}

.altar-dais__bronze {
  inset: 0;
  background: linear-gradient(145deg, #51402f 5%, #ad8560 17%, #46301f 34%, #8c5a33 54%, #212121 77%, #6d5138 97%);
}

.altar-dais__stone {
  inset: 1.4%;
  background:
    radial-gradient(ellipse at 48% 41%, rgba(var(--rite-light), 0.19), #100d11aa 59%, #070708dc 82%),
    url("/textures/stone.webp") center / 285px,
    #191517;
  box-shadow: inset 0 0 20px #080606;
}

.altar-dais__vapor {
  position: absolute;
  inset: -9%;
  background:
    radial-gradient(ellipse at 50% 50%, transparent 33%, rgba(var(--rite-light), 0.33) 50%, transparent 72%),
    radial-gradient(ellipse at 40% 65%, rgba(var(--rite-light), 0.11), transparent 59%);
  opacity: calc(0.24 + var(--rite-proximity, 0) * 0.72);
  filter: blur(13px);
  transition: opacity 180ms ease;
}

.altar-dais__ring,
.altar-dais__cross,
.altar-dais__script,
.altar-dais__clasps {
  position: absolute;
  aspect-ratio: 1;
  width: 85%;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
}

.altar-dais__ring::before,
.altar-dais__ring::after {
  content: "";
  z-index: 1;
  position: absolute;
  inset: 0;
  border-radius: 50%;
}

.altar-dais__ring--scale::before {
  background: repeating-conic-gradient(from 7deg, #af875e 0deg 1deg, transparent 1deg 5deg, #5e4430 5deg 5.6deg, transparent 5.6deg 10deg);
  mask-image: radial-gradient(farthest-side, transparent 91%, #000 92% 96%, transparent 97%);
}

.altar-dais__ring--scale::after {
  inset: 0.7%;
  border: 1px solid #76573a;
  box-shadow: 0 1px #090808, inset 0 1px #c19a6430;
}

.altar-dais__ring--engraving { width: 76%; }

.altar-dais__ring--engraving::before {
  border: 3px double #6b513f;
  box-shadow: inset 0 0 10px #040305, 0 0 0 1px #1b1211;
}

.altar-dais__ring--engraving::after {
  inset: 2.6%;
  border: 1px solid #604133;
  border-inline-color: var(--dais-light);
  rotate: 32deg;
  box-shadow: 0 0 8px rgba(var(--rite-light), 0.11);
}

.altar-dais__ring--inner { width: 61%; }

.altar-dais__ring--inner::before {
  border: 1px solid #8a6042;
  outline: 4px solid #181011;
  box-shadow: inset 0 0 36px rgba(var(--rite-light), 0.15);
}

.altar-dais__ring--inner::after {
  inset: 10%;
  border: 1px solid #624139;
}

.altar-dais__cross {
  width: 47%;
  transform: rotate(45deg);
  border: 1px solid #6c4233;
  box-shadow: inset 0 0 14px rgba(var(--rite-light), 0.16);
}

.altar-dais__script { width: 70%; }

.altar-dais__script span {
  position: absolute;
  inset: 0;
  transform: rotate(var(--rune-angle));
}

.altar-dais__script i {
  display: block;
  position: absolute;
  top: 0;
  left: 50%;
  transform: translate(-50%, -45%);
  font: normal clamp(9px, 1.1vw, 14px) Georgia, serif;
  color: color-mix(in srgb, #977750 calc((1 - var(--rite-proximity, 0)) * 100%), rgb(var(--rite-light)));
  text-shadow: 0 1px #080608, 0 0 calc(7px * var(--rite-proximity, 0)) var(--dais-light);
  transition: color 160ms ease, text-shadow 160ms ease;
}

.altar-dais__clasps {
  width: 78%;
  transform: rotate(var(--clasp-angle));
}

.altar-dais__clasps i {
  position: absolute;
  width: 15px;
  height: 15px;
  left: 50%;
  top: 0;
  translate: -50% -50%;
  rotate: 45deg;
  border: 3px double #af815c;
  border-radius: 2px;
  background: radial-gradient(circle at 25% 20%, #ce986b, #35201c 48%, #110a0b 72%);
  box-shadow: 0 1px 3px #050406;
}

.altar-dais__seal,
.altar-dais__landing,
.altar-dais__wave {
  position: absolute;
  inset: 14%;
  border: 1px solid var(--dais-light);
  border-radius: 50%;
  opacity: 0;
  box-shadow: 0 0 22px var(--dais-light), inset 0 0 20px rgba(var(--rite-light), 0.36);
}

.altar-dais__landing { animation: dais-landing 780ms 155ms ease-out both; }
.altar-dais__seal { animation: dais-bind 665ms ease-in both; }
.altar-dais__wave { animation: dais-unseal 880ms ease-out both; }

.altar-dais[data-phase="charge"] .altar-dais__script i {
  animation: dais-ignite 445ms var(--rune-delay) ease-out both;
}

.altar-dais__release {
  position: absolute;
  inset: 0;
}

.altar-dais__fragment {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 3px;
  height: 10px;
  background: rgb(var(--rite-light));
  box-shadow: 0 0 8px currentColor;
  opacity: 0;
  animation: dais-fragment 820ms var(--fragment-delay) cubic-bezier(.17,.65,.26,1) both;
}

.altar-dais[data-issue="nothing"] .altar-dais__wave { animation-name: dais-fail; }
.altar-dais[data-issue="nothing"] .altar-dais__fragment { display: none; }
.altar-dais[data-issue="foil"] .altar-dais__fragment {
  height: 3px;
  border-radius: 50%;
  color: #ffe3ad;
}
.altar-dais[data-issue="transform"] .altar-dais__wave { animation-name: dais-fold; border-radius: 10%; }
.altar-dais[data-issue="duplicate"] .altar-dais__wave { animation-name: dais-cleave; }
.altar-dais[data-issue="destroyed"] .altar-dais__wave { animation-name: dais-crack; border-style: dashed; }
.altar-dais[data-issue="destroyed"] .altar-dais__fragment { background: #ff7946; height: 4px; }
.altar-dais[data-issue="synthesised"] .altar-dais__wave { animation: dais-desync 1150ms steps(7, end) 2; border-radius: 12%; }
.altar-dais[data-issue="lose_foil"] .altar-dais__fragment { animation-name: dais-drain; background: #a499ae; }

@keyframes dais-ignite {
  0%, 100% { color: #ad8a5d; }
  45% { color: #fff1c9; text-shadow: 0 0 8px #ff8050, 0 0 18px #df4934; }
}
@keyframes dais-landing {
  from { opacity: 0.54; transform: scale(0.57); }
  to { opacity: 0; transform: scale(1.05); }
}
@keyframes dais-bind {
  from { opacity: 0.1; transform: scale(1.12); }
  72% { opacity: 0.79; }
  to { opacity: 0; transform: scale(0.42); }
}
@keyframes dais-unseal {
  from { opacity: 0.8; transform: scale(0.52); }
  to { opacity: 0; transform: scale(1.19); }
}
@keyframes dais-fail {
  from { opacity: 0.42; transform: scale(0.85); }
  to { opacity: 0; transform: scale(0.64); }
}
@keyframes dais-fold {
  from { opacity: 0.85; transform: scale(0.65) rotate(-32deg); }
  to { opacity: 0; transform: scale(1.08) rotate(57deg); }
}
@keyframes dais-cleave {
  from { opacity: 0.78; transform: scale(0.72, 0.57); }
  to { opacity: 0; transform: scale(1.34, 0.86); }
}
@keyframes dais-crack {
  from { opacity: 0.8; transform: scale(0.7); }
  to { opacity: 0; transform: scale(1.23) rotate(13deg); }
}
@keyframes dais-desync {
  0% { opacity: 0; transform: scale(.8) skewX(-14deg); }
  30% { opacity: .73; transform: scale(1.07) skewX(11deg); }
  52% { opacity: .16; transform: scale(.91) translateX(-9px); }
  69% { opacity: .63; transform: scale(1.12) translateX(7px); }
  100% { opacity: 0; transform: scale(.96); }
}
@keyframes dais-fragment {
  from { opacity: 0.77; transform: rotate(var(--fragment-angle)); }
  to { opacity: 0; transform: translate(var(--fragment-x), var(--fragment-y)) rotate(var(--fragment-angle)) scale(.24); }
}
@keyframes dais-drain {
  from { opacity: .65; transform: translate(var(--fragment-x), var(--fragment-y)) scale(.8); }
  to { opacity: 0; transform: translate(0, 26px) scale(.16); }
}

@media (prefers-reduced-motion: reduce) {
  .altar-dais *, .altar-dais *::before, .altar-dais *::after { animation: none !important; transition: none; }
}
</style>
