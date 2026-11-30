<script setup lang="ts">
/**
 * Charte des composants : tous les éléments d'interface, dans les deux matières
 * proposées. Page de travail (non liée dans la navigation).
 */
import { applyMateriau, type Materiau } from "~/composables/useMateriau";
import { applyFond, type Fond } from "~/composables/useFond";
import { SEAL_STYLES, type SealStyle } from "~/composables/useSealStyle";

useHead({ title: "Charte des composants · Le Collecteur de Dose" });

const materiau = ref<Materiau>("forge");
onMounted(() => {
  materiau.value = (document.documentElement.dataset.materiau as Materiau) || "forge";
});
function choose(value: Materiau) {
  materiau.value = value;
  applyMateriau(value);
}

// Fond de page : trois ambiances à comparer
const fond = ref<Fond>("chapelle");
onMounted(() => {
  fond.value = (document.documentElement.dataset.fond as Fond) || "chapelle";
});
const fondOptions = [
  { value: "chapelle", label: "Chapelle" },
  { value: "brume", label: "Brume" },
  { value: "grain", label: "Grain (ancien)" },
];
watch(fond, (value) => applyFond(value));

// Cercle de progression : trois propositions côte à côte
const sealStyle = useSealStyle();
const sampleSegments = [
  { key: "t0", total: 35, owned: 2 },
  { key: "t1", total: 60, owned: 9 },
  { key: "t2", total: 150, owned: 38 },
  { key: "t3", total: 260, owned: 93 },
];
const sealProposals: { value: SealStyle; title: string; text: string }[] = [
  { value: "globe", title: "Globe", text: "Un globe de verre dans un berceau de bronze, rempli d'un liquide en strates : une par rang." },
  { value: "rosace", title: "Rosace", text: "Un vitrail en quatre lobes, un par rang, qui s'illuminent à mesure qu'on les complète." },
  { value: "labyrinthe", title: "Labyrinthe", text: "L'exilé avance dans le dédale d'Izaro ; sa trace prend la couleur des rangs, le cœur s'embrase à 100 %." },
];
const chooseSeal = (value: SealStyle) => {
  sealStyle.value = value;
};
void SEAL_STYLES;

const search = ref("Mageblood");
const emptySearch = ref("");
const sort = ref("rarity");
const categories = ref<string[]>(["Ring", "Amulet"]);
const variant = ref("all");
const tier = ref("all");
const tierSm = ref("T0");
const reveal = ref(true);
const autoRec = ref(false);
const danger = ref(true);

const sortOptions = [
  { value: "rarity", label: "Rareté (les plus précieuses en premier)" },
  { value: "name", label: "Nom (A → Z)" },
  { value: "count", label: "Nombre de doublons" },
  { value: "recent", label: "Dernières obtenues" },
];
const categoryOptions = [
  { value: "Ring", label: "Ring", standardCount: 21, foilCount: 2 },
  { value: "Amulet", label: "Amulet", standardCount: 14, foilCount: 1, synthesisedCount: 1 },
  { value: "Belt", label: "Belt", standardCount: 9 },
  { value: "Jewel", label: "Jewel", standardCount: 18, foilCount: 3 },
  { value: "Body Armour", label: "Body Armour", standardCount: 31 },
  { value: "Helmet", label: "Helmet", standardCount: 12 },
  { value: "Boots", label: "Boots", standardCount: 10 },
  { value: "Gloves", label: "Gloves", standardCount: 8 },
  { value: "Utility Flask", label: "Utility Flask", standardCount: 6 },
];
const variantOptions = [
  { value: "all", label: "Toutes variantes" },
  { value: "standard", label: "Standard" },
  { value: "foil", label: "✦ Foil" },
  { value: "synthesised", label: "◈ Synthétisée" },
];
const tierOptions = [
  { value: "all", label: "Tous", color: "default" },
  { value: "T0", label: "T0", color: "t0" },
  { value: "T1", label: "T1", color: "t1" },
  { value: "T2", label: "T2", color: "t2" },
  { value: "T3", label: "T3", color: "t3" },
];
</script>

<template>
  <NuxtLayout>
    <div class="page-container charte">
      <RunicHeader
        title="Charte des composants"
        subtitle="Mêmes composants, deux matières et trois fonds. Bascule pour comparer, le choix s'applique à tout le site."
        attached
      />
      <RunicBox padding="lg" attached>
        <div class="charte__materials" role="radiogroup" aria-label="Matière de l'interface">
          <button
            type="button"
            role="radio"
            class="charte__material charte__material--forge"
            :class="{ 'is-on': materiau === 'forge' }"
            :aria-checked="materiau === 'forge'"
            @click="choose('forge')"
          >
            <span class="charte__material-swatch" aria-hidden="true" />
            <span>
              <b>A · Fer forgé</b>
              <small>Plaques de fer brossé, filets de bronze, braise au survol.</small>
            </span>
          </button>
          <button
            type="button"
            role="radio"
            class="charte__material charte__material--pierre"
            :class="{ 'is-on': materiau === 'pierre' }"
            :aria-checked="materiau === 'pierre'"
            @click="choose('pierre')"
          >
            <span class="charte__material-swatch" aria-hidden="true" />
            <span>
              <b>B · Pierre runique</b>
              <small>Dalles de pierre taillée, arêtes ciselées, runes de braise.</small>
            </span>
          </button>
        </div>
        <div class="charte__fond">
          <span class="charte__fond-label">Fond de page</span>
          <RunicRadio v-model="fond" :options="fondOptions" size="sm" />
        </div>
      </RunicBox>

      <RunicBox padding="lg" class="charte__seals">
        <h2 class="charte__title">Cercle de progression du Registre</h2>
        <p class="charte__seals-lead">Trois propositions avec la même collection (142 reliques sur 505). Celle choisie s'applique au Seuil, au Coffre, au Registre et au Classement.</p>
        <div class="charte__seals-grid">
          <article
            v-for="proposal in sealProposals"
            :key="proposal.value"
            class="charte__seal"
            :class="{ 'is-on': sealStyle === proposal.value }"
          >
            <RegistrySeal :segments="sampleSegments" :variant="proposal.value" :size="200" caption="reliques arrachées" />
            <RegistrySeal :segments="sampleSegments" :variant="proposal.value" :size="110" :show-owned="false" caption="au Registre" class="charte__seal-mini" />
            <h3 class="charte__seal-title">{{ proposal.title }}</h3>
            <p class="charte__seal-text">{{ proposal.text }}</p>
            <RunicButton
              size="sm"
              :variant="sealStyle === proposal.value ? 'primary' : 'secondary'"
              @click="chooseSeal(proposal.value)"
            >
              {{ sealStyle === proposal.value ? "Utilisée sur le site" : "Utiliser celle-ci" }}
            </RunicButton>
          </article>
        </div>
      </RunicBox>

      <div class="charte__grid">
        <RunicBox padding="lg" class="charte__section charte__section--wide">
          <h2 class="charte__title">Boutons</h2>
          <div class="charte__row">
            <RunicButton variant="primary" size="lg">Voir ma collection</RunicButton>
            <RunicButton variant="secondary" size="lg">Explorer le Registre</RunicButton>
            <RunicButton variant="ghost" size="lg">Annuler</RunicButton>
          </div>
          <div class="charte__row">
            <RunicButton variant="primary">Corrompre</RunicButton>
            <RunicButton variant="secondary" icon="collection">Collection</RunicButton>
            <RunicButton variant="danger" icon="close">Retirer l'offrande</RunicButton>
            <RunicButton variant="twitch" icon="twitch">Se manifester</RunicButton>
            <RunicButton variant="youtube" icon="youtube">Les Doseurs</RunicButton>
          </div>
          <div class="charte__row">
            <RunicButton variant="primary" size="sm">Valider</RunicButton>
            <RunicButton variant="secondary" size="sm" icon="document">Règles</RunicButton>
            <RunicButton variant="secondary" size="xs">Historique</RunicButton>
            <RunicButton variant="secondary" size="sm" icon="settings" icon-only title="Préférences" />
            <RunicButton variant="secondary" disabled>Plus de Vaal Orbs</RunicButton>
          </div>
        </RunicBox>

        <RunicBox padding="lg" class="charte__section">
          <h2 class="charte__title">Champs</h2>
          <div class="charte__stack">
            <RunicInput v-model="search" icon="search" placeholder="Fouille les abysses…" />
            <RunicInput v-model="emptySearch" icon="filter" placeholder="Filtrer les exilés…" />
            <RunicInput v-model="emptySearch" size="sm" placeholder="Petit champ" />
          </div>
        </RunicBox>

        <RunicBox padding="lg" class="charte__section">
          <h2 class="charte__title">Listes déroulantes</h2>
          <div class="charte__stack">
            <RunicSelect v-model="sort" :options="sortOptions" label="Trier" />
            <RunicSelect
              v-model="categories"
              :options="categoryOptions"
              label="Catégories"
              placeholder="Catégories possédées…"
              searchable
              multiple
              :max-visible-items="6"
            />
            <RunicSelect v-model="variant" :options="variantOptions" size="sm" label="Variante" />
          </div>
        </RunicBox>

        <RunicBox padding="lg" class="charte__section charte__section--wide">
          <h2 class="charte__title">Onglets et interrupteurs</h2>
          <div class="charte__row">
            <RunicRadio v-model="tier" :options="tierOptions" size="lg" />
            <RunicRadio v-model="tierSm" :options="tierOptions" size="sm" />
          </div>
          <div class="charte__row">
            <label class="charte__switch"><RunicRadio v-model="reveal" toggle /> Révéler les duplicatas</label>
            <label class="charte__switch"><RunicRadio v-model="autoRec" toggle toggle-color="t0" /> Enregistrement automatique</label>
            <label class="charte__switch"><RunicRadio v-model="danger" toggle toggle-color="vaal" /> Mode corruption</label>
          </div>
        </RunicBox>

        <RunicBox padding="lg" class="charte__section charte__section--wide">
          <h2 class="charte__title">Compteurs</h2>
          <div class="charte__row charte__row--numbers">
            <RunicNumber :value="505" label="Total" size="lg" />
            <RunicNumber :value="35" label="T0" color="t0" size="lg" />
            <RunicNumber :value="60" label="T1" color="t1" size="lg" />
            <RunicNumber :value="150" label="T2" color="t2" size="lg" />
            <RunicNumber :value="260" label="T3" color="t3" size="lg" />
            <RunicNumber :value="14" label="Vaal Orbs" color="vaal" size="lg" />
          </div>
        </RunicBox>
      </div>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.charte__seals {
  margin-top: 2rem;
}

.charte__seals-lead {
  margin: 0 0 1.5rem;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.0625rem;
  font-style: italic;
  color: var(--text-dim);
}

.charte__seals-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 1.5rem;
}

.charte__seal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 1.5rem 1rem;
  border: 1px solid rgba(90, 74, 56, 0.35);
  border-radius: var(--mat-radius);
  background: rgba(0, 0, 0, 0.25);
  text-align: center;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.charte__seal.is-on {
  border-color: rgba(201, 122, 58, 0.7);
  box-shadow: 0 0 24px rgba(255, 122, 40, 0.12);
}

.charte__seal-mini {
  margin-top: 0.5rem;
}

.charte__seal-title {
  margin: 0.5rem 0 0;
  font-family: "Cinzel", serif;
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--text-strong);
}

.charte__seal-text {
  max-width: 18rem;
  margin: 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1rem;
  color: var(--text-dim);
}

.charte__fond {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
  margin-top: 1.25rem;
}

.charte__fond-label {
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.charte__materials {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1rem;
}

.charte__material {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.25rem;
  text-align: left;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(90, 74, 56, 0.45);
  border-radius: 6px;
  color: var(--text-body);
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.charte__material b {
  display: block;
  font-family: "Cinzel", serif;
  font-size: 1rem;
  letter-spacing: 0.08em;
  color: var(--text-strong);
}

.charte__material small {
  font-family: "Crimson Text", serif;
  font-size: 0.95rem;
  color: var(--text-dim);
}

.charte__material.is-on {
  border-color: var(--bronze-light);
  box-shadow: 0 0 0 1px var(--bronze-light), 0 0 24px -8px var(--ember);
}

.charte__material:focus-visible {
  outline: 2px solid var(--bronze-glow);
  outline-offset: 2px;
}

.charte__material-swatch {
  width: 56px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.8), inset 0 2px 0 rgba(255, 236, 212, 0.15);
}

.charte__material--forge .charte__material-swatch {
  background: url("/textures/iron.webp") 0 0 / 128px, linear-gradient(#2c2925, #141210);
  background-blend-mode: overlay;
}

.charte__material--pierre .charte__material-swatch {
  background: url("/textures/stone.webp") 0 0 / 160px, linear-gradient(#45403a, #2c2925);
  background-blend-mode: soft-light;
}

.charte__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.5rem;
  margin-top: 2rem;
}

@media (min-width: 1024px) {
  .charte__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .charte__section--wide {
    grid-column: span 2;
  }
}

.charte__title {
  margin: 0 0 1.25rem;
  font-family: "Cinzel", serif;
  font-size: 0.8125rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text-dim);
}

.charte__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.875rem 1rem;
}

.charte__row + .charte__row {
  margin-top: 1.25rem;
}

@media (max-width: 720px) {
  .charte__section :deep(.runic-radio) {
    max-width: 100%;
    flex-wrap: wrap;
  }
}

.charte__row--numbers {
  gap: 1.5rem;
}

.charte__stack {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.charte__switch {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  font-family: "Crimson Text", serif;
  font-size: 1rem;
  color: var(--text-body);
  cursor: pointer;
}
</style>
