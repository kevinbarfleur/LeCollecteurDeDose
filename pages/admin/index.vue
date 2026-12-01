<script setup lang="ts">
definePageMeta({ middleware: ['admin'] })
const { cardSets } = useRuntimeConfig().public
const route = useRoute()
const SeasonDashboard = defineAsyncComponent(() => import('~/components/admin/SeasonDashboard.vue'))
const SeasonAltarTest = defineAsyncComponent(() => import('~/components/admin/SeasonAltarTest.vue'))
const LegacyDashboard = defineAsyncComponent(() => import('~/components/admin/LegacyDashboard.vue'))
const isAltarTest = computed(() => cardSets && route.query.tab === 'altar')
const view = computed(() => !cardSets ? LegacyDashboard : isAltarTest.value ? SeasonAltarTest : SeasonDashboard)
if (cardSets) {
  useHead({ title: () => isAltarTest.value ? 'Autel de test · Le Collecteur de Dose' : 'Administration · Le Collecteur de Dose' })
}
</script>

<template>
  <component :is="view" />
</template>
