<script setup lang="ts">
definePageMeta({ middleware: ['admin'] })
const { cardSets } = useRuntimeConfig().public
const route = useRoute()
const { t } = useI18n()
const SeasonDashboard = defineAsyncComponent(() => import('~/components/admin/SeasonDashboard.vue'))
const LegacyDashboard = defineAsyncComponent(() => import('~/components/admin/LegacyDashboard.vue'))
const isAltarTest = computed(() => cardSets && route.query.tab === 'altar')
const view = cardSets ? SeasonDashboard : LegacyDashboard
if (cardSets) {
  useHead({ title: () => isAltarTest.value ? t('seasonAdmin.meta.altarTitle') : t('seasonAdmin.meta.title') })
}
</script>

<template>
  <component :is="view" />
</template>
