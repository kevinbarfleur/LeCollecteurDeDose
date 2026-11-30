<script setup lang="ts">
import gsap from "gsap";
import { cardByUid } from "~/utils/staticCardCatalog";

if (!import.meta.dev) throw createError({ statusCode: 404 });
useHead({ title: "Atelier des animations · Autel" });

type Clip = "arrival" | "foil" | "synthesis";
type Variant = "anchored" | "manifested";

const samples = [1843623271, 632870568, 1214720421].map(uid => cardByUid.get(uid)!);
const variants = [
  { value: "anchored", label: "Ancrage" },
  { value: "manifested", label: "Manifestation" },
];
const clips = [
  { value: "arrival", label: "Apparition" },
  { value: "foil", label: "Foil" },
  { value: "synthesis", label: "Synthèse" },
];

const clip = ref<Clip>("arrival");
const variant = ref<Variant>("anchored");
const sample = ref(0);
const progress = ref(100);
const speed = ref(1);
const playing = ref(false);
const motion = usePreferredReducedMotion();
const card = ref<HTMLElement | null>(null);
const shadow = ref<HTMLElement | null>(null);
const reflection = ref<HTMLElement | null>(null);
const drift = ref<HTMLElement | null>(null);
const light = ref({ x: 50, y: 50 });
let timeline: gsap.core.Timeline | undefined;

const reveal = computed(() => {
  if (clip.value === "foil") return variant.value === "anchored" ? 36 : 31;
  if (clip.value === "synthesis") return variant.value === "anchored" ? 49 : 54;
  return 0;
});

const previewCard = computed(() => ({
  ...samples[sample.value],
  foil: clip.value === "foil" ? progress.value >= reveal.value : clip.value === "synthesis" && progress.value < reveal.value,
  synthesised: clip.value === "synthesis" && progress.value >= reveal.value,
}));

const note = computed(() => variant.value === "anchored"
  ? "La carte prend appui sur la pierre. Son ombre marque le contact et le reflet naît sur le chanfrein."
  : "La carte reste dans son axe. Une lumière rasante révèle l’illustration et laisse apparaître la matière.");

function prepare() {
  if (!card.value || !shadow.value || !reflection.value || !drift.value) return;
  timeline?.revert();
  const face = card.value;
  const contact = shadow.value;
  const edge = reflection.value;
  const particles = drift.value;
  const anchored = variant.value === "anchored";
  const pointer = { x: 22, y: 68 };
  const clock = { value: 0 };

  const length = clip.value === "arrival" ? (anchored ? 0.5 : 0.64)
    : clip.value === "foil" ? (anchored ? 0.94 : 1.12)
    : (anchored ? 1.01 : 1.18);
  timeline = gsap.timeline({
    paused: true,
    onUpdate: () => {
      progress.value = clock.value;
      light.value = { ...pointer };
    },
    onComplete: () => { playing.value = false; },
  });
  timeline.to(clock, { value: 100, duration: length, ease: "none" }, 0);
  timeline.set([edge, particles], { opacity: 0 }, 0);
  timeline.set(face, { opacity: 1, x: 0, y: 0, rotateX: 0, rotateY: 0, scale: 1 }, 0);
  timeline.set(contact, { opacity: 0.68, scaleX: 1 }, 0);

  if (clip.value === "arrival" && anchored) {
    timeline.fromTo(face, { opacity: .04, x: -8, y: -12, rotateX: 7, rotateY: -4 }, {
      opacity: 1, x: 0, y: 1, rotateX: 0, rotateY: 0, duration: .30, ease: "power3.out",
    }, 0);
    timeline.to(face, { y: 0, duration: .11, ease: "sine.out" }, .30);
    timeline.fromTo(contact, { opacity: .16, scaleX: 1.18 }, { opacity: .76, scaleX: .98, duration: .18, ease: "power2.in" }, .14);
    timeline.to(contact, { opacity: .68, scaleX: 1, duration: .17, ease: "sine.out" }, .32);
  } else if (clip.value === "arrival") {
    timeline.fromTo(face, { opacity: 0, y: 3, rotateX: 0 }, { opacity: 1, y: 0, duration: .45, ease: "power2.out" }, .04);
    timeline.fromTo(edge, { opacity: 0, xPercent: -50 }, { opacity: .38, xPercent: 6, duration: .24, ease: "sine.out" }, .08);
    timeline.to(edge, { opacity: 0, xPercent: 48, duration: .28, ease: "power1.in" }, .32);
    timeline.fromTo(contact, { opacity: .05, scaleX: .95 }, { opacity: .68, scaleX: 1, duration: .40, ease: "power2.out" }, .10);
  } else if (clip.value === "foil") {
    const tilt = anchored ? 11 : 4;
    const travel = anchored ? .33 : .48;
    timeline.to(face, { y: anchored ? -4 : 0, rotateY: -tilt, rotateX: 2, duration: .23, ease: "sine.inOut" }, 0);
    timeline.to(face, { y: anchored ? -6 : 0, rotateY: tilt * .58, rotateX: -2, duration: travel, ease: "sine.inOut" }, .23);
    timeline.to(face, { rotateY: 0, rotateX: 0, y: 0, duration: .32, ease: "power3.out" }, .23 + travel);
    timeline.to(pointer, { x: 82, y: 33, duration: anchored ? .50 : .71, ease: "sine.inOut" }, .20);
    timeline.to(pointer, { x: 50, y: 50, duration: .24, ease: "sine.out" }, length - .24);
    timeline.fromTo(edge, { opacity: .08, xPercent: -42 }, {
      opacity: anchored ? .25 : .42, xPercent: 10, duration: .35, ease: "sine.out",
    }, .17);
    timeline.to(edge, { opacity: 0, xPercent: 57, duration: .31, ease: "sine.in" }, .52);
  } else {
    const cut = length * reveal.value / 100;
    const delay = anchored ? .14 : .22;
    timeline.to(face, { opacity: .79, x: 0, duration: delay, ease: "sine.inOut" }, 0);
    timeline.to(face, { opacity: 0, x: .8, duration: .22, ease: "power2.in" }, cut - .25);
    timeline.set(face, { x: 0 }, cut);
    timeline.to(face, { opacity: 1, duration: .34, ease: "power3.out" }, cut + .03);
    timeline.fromTo(particles, { opacity: 0, x: anchored ? -3 : 6, y: 4 }, {
      opacity: anchored ? .19 : .27, x: 0, y: 0, duration: .20, ease: "sine.out",
    }, cut - .16);
    timeline.to(particles, { opacity: 0, x: anchored ? 9 : -15, y: -8, duration: .37, ease: "power1.out" }, cut + .04);
  }

  timeline.progress(1).pause();
  timeline.timeScale(speed.value);
}

function play() {
  if (motion.value === "reduce") {
    seek(100);
    return;
  }
  if (!timeline) prepare();
  playing.value = true;
  timeline?.restart();
}

function seek(value: number) {
  playing.value = false;
  if (!timeline) prepare();
  timeline?.pause().progress(value / 100);
}

function pause() {
  timeline?.pause();
  playing.value = false;
}

watch([clip, variant, sample], async () => {
  pause();
  await nextTick();
  prepare();
  play();
}, { flush: "post" });
watch(speed, value => timeline?.timeScale(value));
onMounted(prepare);
onBeforeUnmount(() => timeline?.revert());
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide motion-study">
      <RunicHeader title="Atelier des animations" subtitle="Deux propositions à comparer sur la même carte." />

      <div class="motion-study__layout">
        <RunicBox padding="md" class="motion-study__controls">
          <div class="motion-study__field">
            <h2 class="vault-kicker">Mise en scène</h2>
            <RunicRadio v-model="variant" :options="variants" size="sm" />
            <p>{{ note }}</p>
          </div>
          <div class="motion-study__field">
            <h2 class="vault-kicker">Séquence</h2>
            <RunicRadio v-model="clip" :options="clips" size="sm" />
          </div>
          <label class="motion-study__field">
            <span class="vault-kicker">Relique</span>
            <select v-model="sample">
              <option v-for="(item, index) in samples" :key="item.uid" :value="index">{{ item.name }}</option>
            </select>
          </label>
          <div class="motion-study__field motion-study__play">
            <RunicButton size="sm" @click="play">Rejouer</RunicButton>
            <RunicButton size="sm" variant="ghost" :disabled="!playing" @click="pause">Pause</RunicButton>
          </div>
          <label class="motion-study__field">
            <span class="vault-kicker">Vitesse</span>
            <select v-model="speed">
              <option :value=".25">¼×</option>
              <option :value=".5">½×</option>
              <option :value="1">1×</option>
            </select>
          </label>
          <label class="motion-study__field motion-study__timeline">
            <span class="vault-kicker">Image</span>
            <input type="range" min="0" max="100" step="1" :value="Math.round(progress)" @input="seek(Number(($event.target as HTMLInputElement).value))" />
            <output>{{ Math.round(progress) }} %</output>
          </label>
          <p class="motion-study__hint">Sur la synthèse à 100 %, clique sur la carte pour ouvrir sa fiche de référence.</p>
        </RunicBox>

        <section class="motion-study__scene" :data-variant="variant" :data-clip="clip"
          :data-finished="progress >= 99.9" aria-label="Scène de démonstration">
          <div class="motion-study__light" aria-hidden="true"></div>
          <div class="motion-study__slab" aria-hidden="true">
            <div class="motion-study__slab-body"></div>
            <div class="motion-study__slab-top"></div>
            <span class="motion-study__incisions"></span>
            <span class="motion-study__inlay"></span>
          </div>
          <span ref="shadow" class="motion-study__shadow" aria-hidden="true"></span>
          <div ref="card" class="motion-study__card">
            <GameCard :card="previewCard" owned :preview-light="clip === 'foil' ? light : undefined" />
            <span class="motion-study__reflection-window" aria-hidden="true">
              <span ref="reflection" class="motion-study__reflection"></span>
            </span>
          </div>
          <span ref="drift" class="motion-study__floor-light" aria-hidden="true"></span>
        </section>
      </div>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.motion-study { max-width: 1240px; }

.motion-study__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: clamp(0.8rem, 2vw, 1.4rem);
  margin-top: 1.4rem;
  align-items: start;
}

@media (min-width: 800px) {
  .motion-study__layout { grid-template-columns: minmax(275px, 340px) minmax(0, 1fr); }
}

.motion-study__field {
  display: grid;
  min-width: 0;
  gap: 0.4rem;
  margin-bottom: 1rem;
  color: var(--text-dim);
}

.motion-study__field select {
  width: 100%;
  padding: 0.38rem 0.6rem;
  background: #151112;
  border: 1px solid #5c4937;
  border-radius: 4px;
  color: var(--text-strong);
}

.motion-study__hint { color: var(--text-dim); font-style: italic; }
.motion-study__play { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.motion-study__timeline { grid-template-columns: 1fr 3rem; }
.motion-study__timeline > span { grid-column: 1 / -1; }
.motion-study__timeline input { width: 100%; accent-color: #b78a62; }

.motion-study__scene {
  --dusk: 132, 72, 47;
  position: relative;
  isolation: isolate;
  overflow: clip;
  display: grid;
  place-items: center;
  min-height: clamp(408px, 67vw, 560px);
  border: 1px solid #5f4635;
  border-radius: 5px;
  background: linear-gradient(177deg, #0a0a0bfa 3%, #140e0ec9 48%, #080708), url("/textures/stone.webp") center / 420px;
  box-shadow: inset 0 0 85px #080709, 0 15px 35px -32px #000;
}

.motion-study__scene[data-variant="manifested"] { --dusk: 110, 119, 127; }

.motion-study__light {
  position: absolute;
  inset: 0;
  z-index: -1;
  background:
    radial-gradient(ellipse at 41% 26%, rgba(var(--dusk), 0.30), transparent 53%),
    radial-gradient(ellipse at 50% 72%, rgba(var(--dusk), 0.16), transparent 59%);
}

.motion-study__slab {
  --outline: polygon(15% 0%, 85% 0%, 100% 82%, 83% 100%, 17% 100%, 0 82%);
  position: absolute;
  width: min(93%, 555px);
  height: 51%;
  top: 38%;
}

.motion-study__slab-body, .motion-study__slab-top {
  position: absolute;
  inset: 0;
  clip-path: var(--outline);
}

.motion-study__slab-body {
  background:
    linear-gradient(180deg, #1b1617 55%, #42312a80 78%, #0b090a 99%),
    url("/textures/stone.webp") center / 285px #241815;
  filter: drop-shadow(0 14px 20px #000);
}

.motion-study__slab-top {
  inset: 1px 2px 17%;
  background:
    radial-gradient(ellipse at 44% 5%, #9a664858, transparent 63%),
    linear-gradient(167deg, #4134396e, #15131ba6 35%, #100d12d5 94%),
    url("/textures/stone.webp") center / 290px,
    #241d1d;
  border: 1px solid #705241;
}

.motion-study__scene[data-variant="manifested"] .motion-study__slab {
  --outline: polygon(8% 0, 92% 0, 100% 20%, 100% 78%, 91% 100%, 9% 100%, 0 78%, 0 20%);
  height: 49%;
  top: 40%;
}

.motion-study__scene[data-variant="manifested"] .motion-study__slab-body {
  background: linear-gradient(180deg, #24262898 28%, #141216ab 65%, #0a090b 98%), url("/textures/iron.webp") center / 280px #171a1b;
}

.motion-study__scene[data-variant="manifested"] .motion-study__slab-top {
  background:
    radial-gradient(ellipse at 20% 21%, #81808968, transparent 64%),
    linear-gradient(151deg, #252b298a, #101215e0 81%),
    url("/textures/stone.webp") center / 365px;
  border-color: #696f6a;
}

.motion-study__inlay, .motion-study__incisions {
  position: absolute;
  left: 50%;
  top: 44%;
  translate: -50% -50%;
  width: 67%;
  height: 51%;
  border-radius: 50%;
}

.motion-study__inlay {
  border: 3px double #82634b;
  box-shadow: 0 2px 2px #0d0808, inset 0 1px 1px #030304;
}

.motion-study__incisions {
  width: 76%;
  height: 61%;
  background: repeating-conic-gradient(from 2deg, #78604a 0deg 1deg, transparent 1deg 10deg, #443126 10deg 11deg, transparent 11deg 15deg);
  mask-image: radial-gradient(farthest-side, transparent 91%, #000 94%, transparent 100%);
}

.motion-study__scene[data-variant="manifested"] .motion-study__inlay {
  width: 73%;
  height: 41%;
  border-radius: 0;
  border: 3px double #696759;
  box-shadow: inset 0 0 20px #110d107a;
  transform: skewX(-9deg);
}

.motion-study__scene[data-variant="manifested"] .motion-study__incisions { opacity: .19; }

.motion-study__shadow {
  position: absolute;
  width: 60%;
  height: 15%;
  top: 72%;
  background: radial-gradient(ellipse, #070507 18%, #07050790 48%, transparent 70%);
  pointer-events: none;
}

.motion-study__card {
  position: relative;
  width: min(49%, 220px);
  z-index: 1;
  transform-origin: center 82%;
}

.motion-study__scene[data-finished="false"] .motion-study__card { pointer-events: none; }

.motion-study__reflection-window {
  position: absolute;
  z-index: 2;
  inset: 0;
  border-radius: 7px;
  overflow: hidden;
  pointer-events: none;
}

.motion-study__reflection {
  position: absolute;
  inset: 0;
  opacity: 0;
  background: linear-gradient(112deg, transparent 34%, #d9a7751d 43%, #ffe8b467 49%, #d5fbff62 50%, #9584cb22 53%, transparent 60%);
  mix-blend-mode: screen;
  pointer-events: none;
}

.motion-study__scene[data-clip="synthesis"] .motion-study__reflection { display: none; }

.motion-study__floor-light {
  position: absolute;
  inset: 66% 15% 14%;
  background: radial-gradient(ellipse, #a5dfca7f, #8aabd91f 41%, transparent 66%);
  mix-blend-mode: screen;
  pointer-events: none;
  opacity: 0;
}
</style>
