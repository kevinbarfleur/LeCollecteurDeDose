<script setup lang="ts">
import LegacyAltar from "~/components/altar/LegacyAltar.vue";
import { legacyCards } from "~/utils/staticCardCatalog";

if (!import.meta.dev) throw createError({ statusCode: 404 });
useHead({ title: "Autel en relief · Atelier" });

// Same altar as /atelier-animations-autel?etude=sceau-vaal&empreinte=pierre, with the 3D seal.
const picks = ["Headhunter", "The Brass Dome", "Carcass Jack", "The Light of Meaning", "Vivinsect"];
const cards = picks.flatMap(name => {
  const base = legacyCards.find(card => card.name === name);
  if (!base) return [];
  return [{ ...base, foil: false }, { ...base, uid: base.uid + 0.0001, foil: true }];
});
</script>

<template>
  <div class="relief-lab">
    <LegacyAltar :reference-cards="cards" vaal-study carved-socket />
  </div>
</template>

<style scoped>
/* The 3D frame reaches well beyond the altar: it must never widen the page. */
.relief-lab {
  overflow-x: clip;
}

.relief-switch {
  position: fixed;
  z-index: 50;
  right: 16px;
  bottom: 16px;
  display: flex;
  border: 1px solid #5a4030;
  background: #120d0ccc;
}

.relief-switch a {
  padding: 6px 14px;
  color: #9c8268;
  font-size: .8rem;
  letter-spacing: .08em;
}

.relief-switch a.active {
  color: #f0c08a;
  background: #3a221a;
}
</style>
