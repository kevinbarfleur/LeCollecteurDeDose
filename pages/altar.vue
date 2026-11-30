<script setup lang="ts">
import AltarClosed from "~/components/altar/AltarClosed.vue";

const { t } = useI18n();
const { cardSets } = useRuntimeConfig().public;
const LegacyAltar = defineAsyncComponent(() => import("~/components/altar/LegacyAltar.vue"));

useHead({ title: t("meta.altar.title") });
</script>

<template>
  <NuxtLayout v-if="cardSets">
    <div class="page-container page-container--wide">
      <AltarClosed season />
    </div>
  </NuxtLayout>
  <LegacyAltar v-else />
</template>
