<script setup lang="ts">
import GameCard from "~/components/card/GameCard.vue";
import { seasonCards } from "~/utils/staticCardCatalog";
import { useComptoirShowcase, type ShowcaseAltar } from "~/composables/useComptoirShowcase";
import type { AltarTestCard } from "~/types/altarTest";

const { t } = useI18n();
const LegacyAltar = defineAsyncComponent(() => import("~/components/altar/LegacyAltar.vue"));
const stage = ref<HTMLElement | null>(null);
const fan = ref<HTMLElement | null>(null);
const altar = shallowRef<ShowcaseAltar | null>(null);

const official = (name: string) => seasonCards.find(card => card.name === name && card.setId === "poe2" && !card.isLimited);
const headhunter = official("Headhunter");
const adorned = official("The Adorned");
const prism = official("Prism Guardian");
const project = official("The Grand Project");
const demo = headhunter && adorned && prism && project ? {
  display: [
    { card: headhunter, owned: false },
    { card: prism, owned: true },
    { card: adorned, owned: true },
    { card: headhunter, owned: true },
  ],
  cards: [prism, project, headhunter].map(card => ({
    ...card, setId: "poe2", setLabel: t("catalogue.editions.poe2"),
  } satisfies AltarTestCard)),
  offerings: { destroyed: prism.id, duplicate: project.id, foil: headhunter.id },
} : null;

const { phase, outcome, fanVisible, altarVisible, flying, active, flightStyle, failed } =
  useComptoirShowcase(stage, altar, fan, demo?.offerings ?? null);

// The body says when the demonstration rests out of sight, so that its orb, sent flying over the
// page, hides too. An attribute, not `body:has(.comptoir-scene[data-actif="false"])`: that selector
// stays with the site's styles, and the browser then searched the whole page at each change of any
// page (pages/index.vue says the same of the home page's own).
useHead({ bodyAttrs: { "data-comptoir-repos": computed(() => (demo && !failed.value && !active.value ? "" : undefined)) } });
</script>

<template>
  <div class="comptoir-media">
    <div v-if="demo && !failed" ref="stage" class="comptoir-scene" :data-phase="phase" :data-cas="outcome"
      :data-actif="active" :aria-label="t('home.showcase.label')">
      <Teleport to="body" :disabled="!flying">
        <div v-show="fanVisible && (!flying || active)" ref="fan" class="comptoir-fan" :class="{ 'comptoir-fan--flight': flying }"
          :style="flying ? flightStyle : undefined" aria-hidden="true" inert>
          <div v-for="({ card, owned }, index) in demo.display" :key="index" class="comptoir-fan__piece">
            <div class="comptoir-fan__tilt">
              <GameCard :card="card" :owned="owned" preview-only />
            </div>
          </div>
        </div>
      </Teleport>
      <div v-if="altarVisible" class="comptoir-demo" inert aria-hidden="true">
        <LegacyAltar ref="altar" :admin-test-cards="demo.cards" carved-socket showcase-demo />
      </div>
    </div>
    <HomeHeroCarousel v-else />
  </div>
</template>

<style scoped>
:global(body[data-comptoir-repos] > [data-comptoir-orbe]) { visibility: hidden; }
/* What the demonstration sends flying over the page (the cards, the orb) passes over the rest of
   the home page (z-index 1), never over the top bar and the overlay of its menus (z-index 50). */
:global(body > [data-comptoir-orbe]) { z-index: 45 !important; }
.comptoir-media { min-width: 0; }
.comptoir-scene { position: relative; min-width: 0; container-type: inline-size; height: clamp(480px, 39vw, 595px); overflow: visible; }
.comptoir-fan {
  position: absolute;
  inset: 0;
  pointer-events: none;
  --fan-spacing: clamp(54px, 7.3vw, 121px);
  --edge-spacing: clamp(13px, 2.3vw, 37px);
}
.comptoir-fan--flight { position: fixed; inset: auto; z-index: 45; }
.comptoir-fan__piece { position: absolute; top: 46%; left: 50%; width: 0; height: 0; }
.comptoir-fan__tilt { width: max-content; transform: translate(-50%,-50%) rotate(var(--angle)); }
.comptoir-fan__piece:nth-child(1) { left: calc(50% - var(--fan-spacing) - var(--edge-spacing)); top: 54%; --angle: -15deg; }
.comptoir-fan__piece:nth-child(2) { left: calc(50% + var(--fan-spacing)); top: 46%; --angle: 12deg; }
.comptoir-fan__piece:nth-child(3) { left: calc(50% - var(--fan-spacing) / 2); top: 46%; --angle: -8deg; }
.comptoir-fan__piece:nth-child(4) { left: calc(50% + var(--fan-spacing) / 3); top: 41%; --angle: 2deg; }
@media (prefers-reduced-motion: no-preference) {
  .comptoir-fan__tilt { animation: comptoir-float 5.7s ease-in-out infinite alternate; }
  .comptoir-fan__piece:nth-child(even) .comptoir-fan__tilt { animation-delay: -2.6s; }
  .comptoir-fan--flight .comptoir-fan__tilt { animation-play-state: paused; }
  .comptoir-scene[data-actif="false"] .comptoir-fan__tilt { animation-play-state: paused; }
  @keyframes comptoir-float {
    from { transform: translate(-50%, -50%) rotate(var(--angle)); }
    to { transform: translate(-50%, calc(-50% - 5px)) rotate(calc(var(--angle) + .75deg)); }
  }
}
.comptoir-demo { position: absolute; inset: 0; display: grid; align-content: center; pointer-events: none; }
.comptoir-demo :deep(.altar-admin-host .altar-workbench) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas: "altar";
  gap: 0;
}
.comptoir-demo :deep(.altar-offering), .comptoir-demo :deep(.vaal-orbs-section) { display: none; }
.comptoir-demo :deep(.altar-admin-host .altar-area) { padding: 0; }
.comptoir-demo :deep(.altar-admin-host .altar-page) { padding: 0; }
.comptoir-demo :deep(svg[data-comptoir-transition] .vaal-seal__whole) { display: none; }
.comptoir-demo :deep(svg[data-comptoir-transition="assembling"] .vaal-seal__pieces) { display: inline; }
.comptoir-demo :deep(svg[data-comptoir-transition="scattering"] .vaal-seal__suspended) { display: inline; }
@media (max-width: 880px) {
  .comptoir-scene { height: 465px; }
}
@media (max-width: 480px) {
  .comptoir-scene { height: clamp(370px, 100vw, 430px); }
  .comptoir-fan, .comptoir-fan--flight { --fan-spacing: 62px; --edge-spacing: 15px; }
}
@media (max-width: 365px) {
  .comptoir-fan, .comptoir-fan--flight { --fan-spacing: 49px; --edge-spacing: 10px; }
}
</style>
