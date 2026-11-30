<script setup lang="ts">
import LegacyAltar from "~/components/altar/LegacyAltar.vue";
import { legacyCards } from "~/utils/staticCardCatalog";

if (!import.meta.dev) throw createError({ statusCode: 404 });

const picks = ["Headhunter", "The Brass Dome", "Carcass Jack", "The Light of Meaning", "Vivinsect"];
const cards = picks.flatMap(name => {
  const base = legacyCards.find(card => card.name === name);
  if (!base) return [];
  return [{ ...base, foil: false }, { ...base, uid: base.uid + 0.0001, foil: true }];
});
</script>

<template>
  <LegacyAltar :reference-cards="cards" />
</template>
