<script setup lang="ts">
// Karui Guardian: one shield of the ancestors at a time, raised with orbs, broken by the first threat.
const props = defineProps<{ shield: { boughtAt: string } | null, cost: number, orbs: number, busy?: boolean, error?: string }>()
const emit = defineEmits<{ raise: [] }>()
const since = computed(() => props.shield ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' }).format(new Date(props.shield.boughtAt)) : '')
</script>

<template>
  <div class="karui" :class="{ 'karui--raised': shield }">
    <div class="karui__shield" aria-hidden="true">
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" /><circle cx="50" cy="50" r="34" />
        <path d="M50 50m0-4a4 4 0 1 1-4 4 8 8 0 0 1 8-8 12 12 0 0 1 12 12 16 16 0 0 1-16 16 20 20 0 0 1-20-20 24 24 0 0 1 24-24" /></svg>
    </div>
    <div class="karui__text">
      <h3>{{ shield ? 'Le bouclier est levé' : 'Aucun bouclier' }}</h3>
      <p v-if="shield">Depuis le {{ since }}. La prochaine destruction, ou la prochaine perte de brillance, deviendra « rien » : à l’Autel comme dans le chat. Il ne s’use qu’en servant.</p>
      <p v-else>Pour {{ cost }} orbes, les ancêtres se lèvent devant tes cartes. Le bouclier tient jusqu’à la première menace, sans limite de temps. Il ne rend pas les bonnes issues plus probables.</p>
      <button v-if="!shield" type="button" class="karui__button" :disabled="busy || orbs < cost" @click="emit('raise')">
        Lever le bouclier <small>{{ cost }} orbes · il t’en reste {{ orbs }}</small>
      </button>
      <p v-if="error" class="karui__error" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.karui { display: grid; grid-template-columns: 180px 1fr; gap: 28px; align-items: center; }
.karui__shield svg { width: 100%; fill: #13100d; stroke: #5d7f73; stroke-width: 2; }
.karui__shield svg path { fill: none; stroke-width: 3; stroke-linecap: round; }
.karui--raised .karui__shield svg { stroke: #7fe0c4; filter: drop-shadow(0 0 18px rgba(63, 163, 140, .7)); }
.karui__text { display: grid; gap: 10px; justify-items: start; }
.karui__text h3 { margin: 0; color: #f1e2cc; font: 700 1.3rem/1.2 "Cinzel", serif; }
.karui__text p { margin: 0; color: #c9b9a2; line-height: 1.5; max-width: 60ch; }
.karui__button {
  display: grid; gap: 3px; justify-items: center; padding: 12px 18px; cursor: pointer; color: #eafff8;
  background: linear-gradient(180deg, #2e6b5d, #1a3f37); border: 1px solid #6fc2aa; border-radius: 3px;
  font: 700 .85rem/1 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase;
}
.karui__button small { color: #bfe3d8; font: 500 .76rem/1 Georgia, serif; letter-spacing: 0; text-transform: none; }
.karui__button:disabled { filter: grayscale(.85) brightness(.6); cursor: default; }
.karui__error { color: #e08a6c !important; }
@media (max-width: 760px) { .karui { grid-template-columns: 1fr; justify-items: center; text-align: center; } .karui__text { justify-items: center; } .karui__shield { width: 140px; } }
</style>
