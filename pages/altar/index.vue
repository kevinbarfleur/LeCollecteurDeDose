<script setup lang="ts">
import SeasonAltar from "~/components/altar/SeasonAltar.vue";

const { t } = useI18n();
const { cardSets } = useRuntimeConfig().public;
const LegacyAltar = defineAsyncComponent(() => import("~/components/altar/LegacyAltar.vue"));

useHead({ title: t("meta.altar.title") });
</script>

<template>
  <SeasonAltar v-if="cardSets" />
  <LegacyAltar v-else />
</template>
