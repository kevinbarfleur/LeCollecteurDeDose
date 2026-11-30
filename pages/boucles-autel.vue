<script setup lang="ts">
import { altarAnimationGroups } from "~/utils/altarAnimationCases.js";

if (!import.meta.dev) throw createError({ statusCode: 404 });
useHead({ title: "Atelier des animations · Autel" });

const field = ref<HTMLElement | null>(null);
const motion = usePreferredReducedMotion();
const playing = ref(false);
const userControl = ref(false);
const visible = new Set<HTMLVideoElement>();
let observer: IntersectionObserver | undefined;

function updatePlayback() {
  for (const video of field.value?.querySelectorAll("video") ?? []) {
    if (playing.value && visible.has(video)) void video.play().catch(() => {});
    else video.pause();
  }
}

function togglePlayback() {
  userControl.value = true;
  playing.value = !playing.value;
  updatePlayback();
}

onMounted(() => {
  playing.value = motion.value !== "reduce";
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const video = entry.target as HTMLVideoElement;
      if (entry.isIntersecting) visible.add(video);
      else visible.delete(video);
    }
    updatePlayback();
  }, { threshold: 0.18 });
  for (const video of field.value?.querySelectorAll("video") ?? []) observer.observe(video);
});

watch(motion, value => {
  if (!userControl.value) {
    playing.value = value !== "reduce";
    updatePlayback();
  }
});

onBeforeUnmount(() => {
  observer?.disconnect();
  playing.value = false;
  updatePlayback();
  visible.clear();
});
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide altar-motion">
      <RunicHeader title="Atelier des animations" subtitle="Les gestes et les issues de l’Autel de référence, en boucle." />
      <nav class="altar-motion__controls" aria-label="Commandes de lecture">
        <RunicButton size="sm" variant="secondary" @click="togglePlayback">
          {{ playing ? "Mettre les boucles en pause" : "Lire les boucles" }}
        </RunicButton>
        <RunicButton size="sm" variant="ghost" to="/atelier-animations-autel">
          Ouvrir l’Autel jouable
        </RunicButton>
      </nav>

      <div ref="field">
        <section v-for="(group, index) in altarAnimationGroups" :key="group.title" class="altar-motion__group" :aria-labelledby="'altar-motion-' + index">
          <h2 :id="'altar-motion-' + index">{{ group.title }}</h2>
          <div class="altar-motion__grid">
            <RunicBox v-for="clip in group.clips" :key="clip.id" :id="clip.id" padding="sm" class="altar-motion__clip">
              <div class="altar-motion__caption">
                <h3>{{ clip.title }}</h3>
                <a :href="'/atelier-autel-media/' + clip.id + '.mp4'" :aria-label="'Agrandir ' + clip.title"
                  target="_blank" rel="noopener">Agrandir</a>
              </div>
              <video :src="'/atelier-autel-media/' + clip.id + '.mp4'" :aria-label="clip.title"
                muted loop playsinline preload="metadata" />
            </RunicBox>
          </div>
        </section>
      </div>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.altar-motion {
  max-width: 1420px;
}

.altar-motion__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin: 1.35rem 0 1.8rem;
}

.altar-motion__group + .altar-motion__group {
  margin-top: 2rem;
}

.altar-motion__group h2 {
  margin-bottom: 0.8rem;
  color: var(--text-strong);
  font: 700 1.15rem Cinzel, serif;
}

.altar-motion__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
  gap: 0.9rem;
}

.altar-motion__caption {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.6rem;
  margin: 0 0 0.55rem;
}

.altar-motion__caption a {
  color: var(--bronze-light);
  font-size: 0.875rem;
}

.altar-motion__clip h3 {
  margin: 0;
  color: var(--text-strong);
  font-family: Cinzel, serif;
}

.altar-motion__clip video {
  display: block;
  width: 100%;
  aspect-ratio: 940 / 570;
  background: #0a090a;
  border: 1px solid #59402e;
  border-radius: 3px;
  object-fit: contain;
}
</style>
