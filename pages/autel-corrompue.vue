<script setup lang="ts">
import LegacyAltar from "~/components/altar/LegacyAltar.vue";
import type { Card } from "~/types/card";
import { seasonCards } from "~/utils/staticCardCatalog";

// Working page for the brand of the Altar: a card's third Vaal of too many corrupts it
// (utils/altar3d/seal3d.ts, "The brand"; the finish in assets/css/card-finishes.css).
// The real Altar of the season, in 3D, with a few cards of the season: drag an orb onto a card,
// and while "La troisième Vaal" is on, the Vaal corrupts it. Development only, linked from nowhere.
if (!import.meta.dev) throw createError({ statusCode: 404 });
useHead({ title: "La carte corrompue à l'Autel · Atelier" });

// Items of the game with a picture (not the streamers' relics and masks, not a card without art)
const byTier = (tier: Card["tier"]) => seasonCards.filter(card => card.tier === tier && card.gameData?.img
  && !/missing|\.gif$/i.test(card.gameData.img) && !/dose|golden mask/i.test(card.itemClass ?? ""));
const cards = [...byTier("T0").slice(0, 3), ...byTier("T1").slice(0, 3), ...byTier("T2").slice(0, 2)]
  .map(card => ({ ...card, foil: false }));
const third = ref(true);
</script>

<template>
  <div class="brand-lab">
    <aside class="brand-lab__panel">
      <strong>La troisième Vaal</strong>
      <p>Glisse une orbe sur la carte posée. Tant que c'est activé, la Vaal la corrompt.</p>
      <div class="brand-lab__switch" role="group" aria-label="Issue de la Vaal">
        <button type="button" :class="{ active: third }" @click="third = true">Corrompt</button>
        <button type="button" :class="{ active: !third }" @click="third = false">Vaal normale</button>
      </div>
      <p class="brand-lab__hint">Une nouvelle Vaal, ou une autre carte, efface la cicatrice de l'Autel.</p>
    </aside>
    <LegacyAltar :reference-cards="cards" vaal-study carved-socket :force-corruption="third" />
  </div>
</template>

<style scoped>
/* The 3D frame reaches well beyond the altar: it must never widen the page. */
.brand-lab {
  overflow-x: clip;
}

.brand-lab__panel {
  position: fixed;
  z-index: 50;
  right: 16px;
  bottom: 16px;
  width: 260px;
  padding: 12px 14px;
  border: 1px solid #5a2a22;
  border-radius: 4px;
  background: #120a09e6;
  color: #cdb8a8;
  font: 0.86rem/1.4 "Crimson Text", Georgia, serif;
}

.brand-lab__panel strong {
  color: #f0b8a0;
  font: 700 0.8rem/1.2 Cinzel, Georgia, serif;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.brand-lab__panel p {
  margin: 6px 0 0;
}

.brand-lab__switch {
  display: flex;
  margin-top: 10px;
  border: 1px solid #5a2a22;
}

.brand-lab__switch button {
  flex: 1;
  padding: 6px 8px;
  border: 0;
  background: none;
  color: #9c7a68;
  font: 700 0.72rem/1 Cinzel, Georgia, serif;
  letter-spacing: 0.08em;
  cursor: pointer;
}

.brand-lab__switch button.active {
  background: #4a1510;
  color: #ffd0c0;
}

.brand-lab__hint {
  color: #8f7464;
  font-size: 0.8rem;
}
</style>
