<script setup lang="ts">
import LegacyAltar from "~/components/altar/LegacyAltar.vue";
import { legacyCards } from "~/utils/staticCardCatalog";

if (!import.meta.dev) throw createError({ statusCode: 404 });

const route = useRoute();
const vaalStudy = computed(() => route.query.etude === "sceau-vaal");
const carvedSocket = computed(() => vaalStudy.value && route.query.empreinte === "pierre");
const picks = ["Headhunter", "The Brass Dome", "Carcass Jack", "The Light of Meaning", "Vivinsect"];
const cards = picks.flatMap(name => {
  const base = legacyCards.find(card => card.name === name);
  if (!base) return [];
  return [{ ...base, foil: false }, { ...base, uid: base.uid + 0.0001, foil: true }];
});
</script>

<template>
  <LegacyAltar :key="`${vaalStudy}-${carvedSocket}`" :reference-cards="cards" :vaal-study="vaalStudy"
    :carved-socket="carvedSocket" />
</template>
