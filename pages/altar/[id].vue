<script setup lang="ts">
import LegacyAltar from "~/components/altar/LegacyAltar.vue";
import type { AnyVaalOutcome } from "~/types/vaalOutcome";
import { seasonCards } from "~/utils/staticCardCatalog";
// Played on a computer: on a phone or a tablet, a notice takes its place (app.vue).
definePageMeta({ desktopOnly: true })

const route = useRoute();
const { data, error } = await useFetch(() => `/api/sets/ritual/${encodeURIComponent(String(route.params.id))}`);
const revision = ref(0);
const ritual = computed(() => {
  if (!data.value) return null;
  const original = data.value.original ?? seasonCards.find(card => card.id === data.value?.card_id);
  if (!original) return null;
  const result = data.value.replacement ?? seasonCards.find(card => card.id === data.value?.result_card_id);
  return {
    cards: [{ ...original, foil: data.value.foil }],
    replay: {
      outcome: data.value.outcome as AnyVaalOutcome,
      newCard: result && { uid: result.uid, id: result.id, name: result.name, tier: result.tier, game_data: result.gameData },
    },
  };
});

if (error.value || !ritual.value) throw createError({ statusCode: error.value?.statusCode ?? 404 });
</script>

<template>
  <LegacyAltar v-if="ritual" :key="`${route.params.id}-${revision}`" season-practice carved-socket
    :season-cards="ritual.cards" :season-replay="ritual.replay" @restart="revision++" />
</template>
