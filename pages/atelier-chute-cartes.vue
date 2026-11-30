<script setup lang="ts">
import type gsap from "gsap";
import { playHomeCardDrop } from "~/utils/homeCardDrop";
import { playCardOpening } from "~/utils/homeCardOpening";

if (!import.meta.dev) throw createError({ statusCode: 404 });

useHead({ title: "Laboratoire de la chute des cartes · Le Collecteur de Dose" });

const studies = [
  { id: "accueil", label: "Version précédente", note: "La chute avant le raccord avec le premier tirage.", animate: playHomeCardDrop },
  { id: "impact", label: "Impact et glissade", note: "La glissade se prolonge dans le rassemblement. La première carte quitte le paquet pendant le redressement.", animate: playCardOpening },
] as const;

const selected = ref<(typeof studies)[number]["id"]>("impact");
const study = computed(() => studies.find(entry => entry.id === selected.value)!);
const timeline = shallowRef<gsap.core.Timeline>();
const isPlaying = ref(false);
const time = ref(0);
const duration = ref(0);
const speed = ref(1);
const formatTime = (ms: number) => `${(ms / 1000).toFixed(2).replace(".", ",")} s`;

watch(selected, () => {
  timeline.value = undefined;
  time.value = duration.value = 0;
  isPlaying.value = false;
}, { flush: "sync" });

watch(speed, scale => timeline.value?.timeScale(scale));

function connect(player: gsap.core.Timeline) {
  timeline.value = player;
  duration.value = Math.round(player.duration() * 1000);
  const sync = () => { time.value = Math.round(player.time() * 1000); };
  player.eventCallback("onUpdate", sync);
  player.eventCallback("onComplete", () => {
    sync();
    isPlaying.value = false;
  });
  player.timeScale(speed.value);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    player.pause(player.duration(), false);
    sync();
    return;
  }
  restart();
}

function restart() {
  if (!timeline.value) return;
  timeline.value.restart(false, false);
  isPlaying.value = true;
}

function togglePlayback() {
  const player = timeline.value;
  if (!player) return;
  if (isPlaying.value) {
    player.pause();
    isPlaying.value = false;
  } else if (player.progress() >= 1) {
    restart();
  } else {
    player.play();
    isPlaying.value = true;
  }
}

function seek(event: Event) {
  const slider = event.currentTarget as HTMLInputElement;
  if (!timeline.value) return;
  timeline.value.pause(slider.valueAsNumber / 1000, false);
  time.value = Math.round(timeline.value.time() * 1000);
  isPlaying.value = false;
}
</script>

<template>
  <NuxtLayout>
    <div class="page-container drop-lab">
      <RunicHeader title="Laboratoire de la chute des cartes" />

      <RunicBox padding="lg" class="drop-lab__panel">
        <fieldset class="drop-lab__versions">
          <legend>Variantes</legend>
          <label v-for="entry in studies" :key="entry.id" class="drop-lab__version">
            <input v-model="selected" type="radio" name="drop-variant" :value="entry.id" />
            <span>{{ entry.label }}</span>
          </label>
        </fieldset>
        <p class="drop-lab__note">{{ study.note }}</p>

        <div class="drop-lab__scene">
          <HomeCardDrawAnimation :key="selected" :study="study.animate" @study-ready="connect" />
        </div>

        <div class="drop-lab__transport">
          <RunicButton size="sm" aria-label="Rejouer" :disabled="!timeline" @click="restart">Rejouer</RunicButton>
          <RunicButton size="sm" variant="secondary" :aria-label="isPlaying ? 'Pause' : 'Lire'" :disabled="!timeline" @click="togglePlayback">
            {{ isPlaying ? "Pause" : "Lire" }}
          </RunicButton>
          <label class="drop-lab__speed">
            Vitesse
            <select v-model.number="speed">
              <option :value="1">1×</option>
              <option :value="0.6">0,6×</option>
              <option :value="0.35">0,35×</option>
            </select>
          </label>
        </div>
        <label class="drop-lab__playhead">
          <span>Avancement</span>
          <span class="drop-lab__time" aria-hidden="true">{{ formatTime(time) }} / {{ formatTime(duration) }}</span>
          <input type="range" min="0" :max="duration || 1" :value="time" :disabled="!timeline"
            :aria-valuetext="`${formatTime(time)} sur ${formatTime(duration)}`" @input="seek" />
        </label>
      </RunicBox>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.drop-lab {
  display: grid;
  gap: 1.25rem;
  max-width: 960px;
}

.drop-lab__versions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  padding: 0;
  margin: 0;
  border: 0;
}

.drop-lab__versions legend,
.drop-lab__playhead > span:first-child,
.drop-lab__speed {
  color: var(--text-body, #cfc5b5);
  font: 600 0.75rem / 1.3 "Cinzel", serif;
  letter-spacing: 0.06em;
}

.drop-lab__versions legend {
  margin-bottom: 0.55rem;
}

.drop-lab__version {
  position: relative;
  font: 700 0.8rem / 1.3 "Cinzel", serif;
  color: var(--text-dim, #a89e8f);
  cursor: pointer;
}

.drop-lab__version input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.drop-lab__version span,
.drop-lab__speed select {
  display: inline-block;
  border: 1px solid var(--mat-rim, #63513e);
  border-radius: 4px;
  padding: 0.5rem 0.75rem;
  background: var(--mat-groove, #0c0b0a);
}

.drop-lab__version input:checked + span {
  color: var(--mat-primary-text, #fbe6c2);
  border-color: var(--bronze-light, #c97a3a);
  background: var(--mat-primary-face, #4a2c0f);
}

.drop-lab__version input:focus-visible + span {
  outline: 2px solid var(--bronze-glow, #e8a764);
  outline-offset: 3px;
}

.drop-lab__note {
  min-height: 2.5em;
  margin: 0.65rem 0 0;
  font: italic 1.05rem / 1.25 "Crimson Text", serif;
  color: var(--text-dim, #a89e8f);
}

.drop-lab__scene {
  width: 100%;
  max-width: 648px;
  margin-inline: auto;
  padding-block: clamp(0.75rem, 4vw, 2rem);
  container-type: inline-size;
  overflow: clip;
  overflow-clip-margin: 24px;
  background: radial-gradient(ellipse at 50% 62%, #20150f, transparent 68%);
}

.drop-lab__transport {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.65rem;
  padding-top: 0.8rem;
  border-top: 1px solid rgba(175, 110, 55, 0.35);
}

.drop-lab__speed {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-inline-start: auto;
}

.drop-lab__speed select {
  color: var(--text-strong, #ece3d3);
}

.drop-lab__playhead {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 0.25rem 0.8rem;
  margin-top: 0.85rem;
}

.drop-lab__time {
  color: var(--text-dim, #a89e8f);
  font-variant-numeric: tabular-nums;
}

.drop-lab__playhead input {
  grid-column: 1 / -1;
  width: 100%;
  accent-color: var(--bronze-light, #c97a3a);
}
</style>
