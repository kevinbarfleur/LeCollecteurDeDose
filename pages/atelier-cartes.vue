<script setup lang="ts">
/**
 * Atelier des cartes : toutes les raretés dans toutes leurs variantes,
 * pour comparer le dessin actuel et la proposition « reliquaire ».
 * Page de travail, non liée dans la navigation.
 */
import type { Card } from "~/types/card";
import { applyCartes, type CartesStyle } from "~/composables/useCartes";

useHead({ title: "Atelier des cartes · Le Collecteur de Dose" });

const { loadCatalogue } = useCatalogueCache();
const catalogue = ref<Card[]>([]);
onMounted(async () => {
  try {
    catalogue.value = (await loadCatalogue(false)) || [];
  } catch {
    catalogue.value = [];
  }
});

const TIERS = ["T0", "T1", "T2", "T3"] as const;
const VARIANTS = [
  { key: "standard", label: "Standard" },
  { key: "foil", label: "Foil" },
  { key: "synthesised", label: "Synthétisée" },
] as const;

const samples = computed(() =>
  TIERS.map((tier) => catalogue.value.find((card) => card.tier === tier && card.gameData?.img) || null)
);

function variantOf(card: Card, variant: string): Card {
  return {
    ...card,
    isLimited: false,
    foil: variant !== "standard",
    synthesised: variant === "synthesised",
  };
}

const style = ref<CartesStyle>("actuelles");
onMounted(() => {
  style.value = (document.documentElement.dataset.cartes as CartesStyle) || "actuelles";
});
watch(style, (value) => applyCartes(value));
const styleOptions = [
  { value: "actuelles", label: "Cartes actuelles" },
  { value: "reliquaire", label: "Proposition « reliquaire »" },
];
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide atelier">
      <RunicHeader
        title="Atelier des cartes"
        subtitle="Chaque rang dans chacune de ses variantes. Clique une carte pour ouvrir son détail ; bascule pour comparer."
      />

      <div class="atelier__switch">
        <RunicRadio v-model="style" :options="styleOptions" size="md" />
      </div>

      <RunicBox padding="lg" class="atelier__board">
        <div class="atelier__grid">
          <span></span>
          <span v-for="variant in VARIANTS" :key="variant.key" class="atelier__col">{{ variant.label }}</span>
          <span class="atelier__col">Dos (non possédée)</span>

          <template v-for="(card, row) in samples" :key="TIERS[row]">
            <span class="atelier__row" :class="`atelier__row--${TIERS[row].toLowerCase()}`">{{ TIERS[row] }}</span>
            <template v-if="card">
              <div v-for="variant in VARIANTS" :key="variant.key" class="atelier__cell">
                <GameCard :card="variantOf(card, variant.key)" :owned="true" :show-flavour="false" />
              </div>
              <div class="atelier__cell">
                <GameCard :card="card" :owned="false" :show-flavour="false" />
              </div>
            </template>
            <template v-else>
              <div v-for="n in 4" :key="n" class="atelier__cell atelier__cell--empty">…</div>
            </template>
          </template>
        </div>
      </RunicBox>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.atelier {
  display: grid;
  gap: 1.5rem;
}

.atelier__switch {
  display: flex;
  justify-content: center;
}

.atelier__grid {
  display: grid;
  grid-template-columns: 48px repeat(4, minmax(0, 1fr));
  gap: 1.75rem 1.5rem;
  align-items: center;
  justify-items: center;
}

.atelier__col {
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.atelier__row {
  --tier: 168, 168, 174;
  font-family: "Cinzel", serif;
  font-size: 1rem;
  font-weight: 700;
  color: rgb(var(--tier));
}

.atelier__row--t0 { --tier: 216, 169, 58; }
.atelier__row--t1 { --tier: 160, 127, 208; }
.atelier__row--t2 { --tier: 111, 159, 196; }

.atelier__cell {
  width: 200px;
}

.atelier__cell--empty {
  display: grid;
  place-items: center;
  height: 280px;
  color: var(--text-mute);
}
</style>
