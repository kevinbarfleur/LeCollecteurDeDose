<script setup lang="ts">
import AltarRunes from "~/components/altar/AltarRunes.vue";

const { t } = useI18n();
const { cardSets } = useRuntimeConfig().public;
const LegacyAltar = defineAsyncComponent(() => import("~/components/altar/LegacyAltar.vue"));

useHead({ title: t("meta.altar.title") });
</script>

<template>
  <NuxtLayout v-if="cardSets">
    <div class="page-container page-container--wide">
      <RunicHeader :title="t('altar.title')" :subtitle="t('altar.subtitle')" />

      <div class="altar-workbench">
        <aside class="altar-offering">
          <RunicBox padding="md" class="season-altar__panel">
            <h2 class="vault-kicker">{{ t("altar.offering.title") }}</h2>
            <p>{{ t("altar.closed.seasonOffering") }}</p>
            <RunicButton to="/collection" variant="secondary" size="sm">
              {{ t("home.path.open.link") }}
            </RunicButton>
          </RunicBox>
        </aside>

        <div class="altar-area season-altar__area">
          <div class="altar-platform">
            <AltarRunes />
            <div class="altar-card-slot season-altar__slot">
              <OutcomeSigil outcome="nothing" :size="44" />
              <h2>{{ t("altar.closed.title") }}</h2>
              <p>{{ t("altar.closed.seasonDescription") }}</p>
            </div>
          </div>
        </div>

        <div class="vaal-orbs-section season-altar__ledger">
          <RunicBox padding="md" class="season-altar__panel">
            <h2 class="vault-kicker">{{ t("altar.vaalOrbs.title") }}</h2>
            <img class="season-altar__orb" src="/images/vaal-risitas.png" alt="" />
            <p>{{ t("altar.closed.seasonOrbs") }}</p>
          </RunicBox>
          <RunicBox padding="md">
            <h2 class="vault-kicker">{{ t("altar.chronicle.title") }}</h2>
            <HomeSacrificeChronicle compact :empty-text="t('home.chronicle.seasonEmpty')" />
          </RunicBox>
        </div>
      </div>
    </div>
  </NuxtLayout>
  <LegacyAltar v-else />
</template>

<style scoped>
.season-altar__ledger {
  display: grid;
  gap: 1.5rem;
}

.season-altar__panel p {
  margin: 0.75rem 0;
  color: var(--text-dim);
}

.season-altar__area {
  padding: 1rem 0;
  min-height: 0;
}

.season-altar__area .altar-platform {
  width: min(100%, 320px);
}

.season-altar__slot {
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  text-align: center;
}

.season-altar__slot h2 {
  font-family: "Cinzel", serif;
  color: var(--text-strong);
  line-height: 1.3;
}

.season-altar__slot p {
  color: var(--text-dim);
}

.season-altar__orb {
  width: 48px;
  height: 48px;
  margin-top: 0.75rem;
  object-fit: contain;
}
</style>
