<script setup lang="ts">
/**
 * Atelier de la vue détaillée : chaque rang dans chaque type de carte, à ouvrir
 * pour comparer la fiche d'origine et les propositions où la carte elle-même
 * devient une carte détaillée (« classique », « pleine »).
 * Page de travail, non liée dans la navigation.
 */
import { legacyCards } from "~/utils/staticCardCatalog";
import type { Card } from "~/types/card";
import { applyDetailLayout, type DetailLayoutChoice } from "~/composables/useDetailLayout";

useHead({ title: "Atelier du détail · Le Collecteur de Dose" });

const { loadCatalogue } = useCatalogueCache();
const cardSets = useRuntimeConfig().public.cardSets;
const catalogue = shallowRef<Card[]>(cardSets ? legacyCards : []);
onMounted(async () => {
  if (cardSets) return;
  try {
    catalogue.value = (await loadCatalogue(false)) || [];
  } catch {
    catalogue.value = [];
  }
});

const TIERS = ["T0", "T1", "T2", "T3"] as const;
const KINDS = [
  { key: "standard", label: "Standard" },
  { key: "foil", label: "Foil" },
  { key: "synthesised", label: "Synthétisée" },
] as const;

// des reliques bien différentes, avec une légende à lire
const PICKS: Record<string, string[]> = {
  T0: ["Headhunter", "Mageblood", "The Retch"],
  T1: ["Megalomaniac", "Astramentis"],
  T2: ["The Light of Meaning", "Andvarius"],
  T3: ["Bloodsoaked Medallion", "Goldrim"],
};

const samples = computed(() =>
  TIERS.map((tier) => {
    const pool = catalogue.value.filter((card) => card.tier === tier && card.gameData?.img);
    return PICKS[tier].map((name) => pool.find((c) => c.name === name)).find(Boolean) || pool[0] || null;
  })
);

function kindOf(card: Card, kind: string): Card {
  return { ...card, isLimited: false, foil: kind !== "standard", synthesised: kind === "synthesised" };
}

const LAYOUTS = [
  { value: "classique", label: "Classique" },
  { value: "pleine", label: "Sans bord" },
  { value: "actuel", label: "Fiche actuelle" },
];
const layout = ref<DetailLayoutChoice>("classique");
onMounted(() => {
  const current = document.documentElement.dataset.detail as DetailLayoutChoice | undefined;
  layout.value = current === "classique" || current === "pleine" || current === "actuel" ? current : "classique";
  applyDetailLayout(layout.value);
});
watch(layout, (value) => applyDetailLayout(value));
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide atelier-detail">
      <RunicHeader
        title="Atelier du détail"
        subtitle="Clique une carte pour l'ouvrir. Chaque type s'ouvre à sa façon : la standard se pose, la foil s'embrase, la synthétisée se téléporte."
      />

      <div class="atelier-detail__switch">
        <span class="atelier-detail__label">Vue détaillée</span>
        <RunicRadio v-model="layout" :options="LAYOUTS" size="sm" />
      </div>

      <div class="atelier-detail__grid">
        <span></span>
        <span v-for="kind in KINDS" :key="kind.key" class="atelier-detail__col">{{ kind.label }}</span>
        <template v-for="(card, row) in samples" :key="TIERS[row]">
          <span class="atelier-detail__row">{{ TIERS[row] }}</span>
          <template v-if="card">
            <div v-for="kind in KINDS" :key="kind.key" class="atelier-detail__cell">
              <GameCard :card="kindOf(card, kind.key)" :owned="true" :show-flavour="false" />
            </div>
          </template>
          <template v-else>
            <div v-for="n in 3" :key="n" class="atelier-detail__cell atelier-detail__cell--empty">…</div>
          </template>
        </template>
      </div>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.atelier-detail {
  display: grid;
  gap: 2rem;
}

.atelier-detail__switch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 1rem;
}

.atelier-detail__label {
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.atelier-detail__grid {
  display: grid;
  grid-template-columns: 3rem repeat(3, minmax(0, 220px));
  justify-content: center;
  gap: 1.5rem 2rem;
  align-items: center;
}

.atelier-detail__col {
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-align: center;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.atelier-detail__row {
  font-family: "Cinzel", serif;
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-strong);
}

.atelier-detail__cell--empty {
  display: grid;
  place-items: center;
  aspect-ratio: 2.5 / 3.5;
  border: 1px dashed rgba(90, 74, 56, 0.4);
  color: var(--text-mute);
}

@media (max-width: 720px) {
  .atelier-detail__grid {
    grid-template-columns: 2rem repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
  }
  .atelier-detail__cell,
  .atelier-detail__cell :deep(.game-card-container),
  .atelier-detail__cell :deep(.card-tilt-container),
  .atelier-detail__cell :deep(.game-card) {
    min-width: 0;
    width: 100%;
    max-width: 100%;
  }
}
</style>
