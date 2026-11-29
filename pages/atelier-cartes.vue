<script setup lang="ts">
/**
 * Atelier des cartes : chaque rang dans chaque variante, pour comparer
 * le dessin actuel et les propositions, avec les vraies illustrations.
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

// Des reliques bien différentes par rang (armure, anneau, arme, casque…)
const PICKS: Record<string, string[]> = {
  T0: ["Headhunter", "Mageblood", "The Retch"],
  T1: ["Astramentis", "Megalomaniac"],
  T2: ["Andvarius", "The Light of Meaning"],
  T3: ["Goldrim", "Bloodsoaked Medallion"],
};

const samples = computed(() =>
  TIERS.map((tier) => {
    const pool = catalogue.value.filter((card) => card.tier === tier && card.gameData?.img);
    return PICKS[tier].map((name) => pool.find((c) => c.name === name)).find(Boolean) || pool[0] || null;
  })
);

function variantOf(card: Card, variant: string): Card {
  return {
    ...card,
    isLimited: false,
    foil: variant !== "standard",
    synthesised: variant === "synthesised",
  };
}

const SECTIONS = [
  { key: "actuelles", title: "Cartes actuelles", text: "Le dessin d'aujourd'hui, pour comparer." },
  { key: "ecrin", title: "Proposition A · Écrin", text: "La relique posée dans une vitrine de velours, sous un projecteur ; un liseré de métal biseauté, plus précieux à chaque rang." },
  { key: "plein", title: "Proposition B · Pleine illustration", text: "La carte baigne dans les couleurs de sa propre relique ; un filet fin, le nom en surimpression." },
] as const;

// Le détail (carte agrandie) suit le style choisi ici
const detailStyle = ref<CartesStyle>("actuelles");
onMounted(() => {
  detailStyle.value = (document.documentElement.dataset.cartes as CartesStyle) || "actuelles";
});
watch(detailStyle, (value) => applyCartes(value));
const styleOptions = SECTIONS.map((s) => ({ value: s.key, label: s.title.replace("Proposition ", "") }));
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide atelier">
      <RunicHeader
        title="Atelier des cartes"
        subtitle="Chaque rang dans chaque variante, avec les vraies illustrations. Survole pour la lumière, clique pour le détail."
      />

      <div class="atelier__switch">
        <span class="atelier__switch-label">Style du détail et du site</span>
        <RunicRadio v-model="detailStyle" :options="styleOptions" size="sm" />
      </div>

      <section
        v-for="section in SECTIONS"
        :key="section.key"
        class="atelier__section"
        :class="section.key !== 'actuelles' ? `cartes-${section.key}` : 'cartes-actuelles'"
      >
        <header class="atelier__section-head">
          <h2>{{ section.title }}</h2>
          <p>{{ section.text }}</p>
        </header>
        <div class="atelier__grid">
          <span></span>
          <span v-for="variant in VARIANTS" :key="variant.key" class="atelier__col">{{ variant.label }}</span>
          <span class="atelier__col">Dos</span>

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
      </section>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.atelier {
  display: grid;
  gap: 2rem;
}

.atelier__switch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 1rem;
}

.atelier__switch-label {
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.atelier__section {
  padding: 1.75rem 1.5rem 2rem;
  border: 1px solid rgba(90, 74, 56, 0.35);
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.28);
}

.atelier__section-head {
  margin-bottom: 1.5rem;
}

.atelier__section-head h2 {
  margin: 0;
  font-family: "Cinzel", serif;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-strong);
}

.atelier__section-head p {
  margin: 0.25rem 0 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.0625rem;
  font-style: italic;
  color: var(--text-dim);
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
