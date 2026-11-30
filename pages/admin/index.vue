<script setup lang="ts">
definePageMeta({ middleware: ['admin'] })
const { cardSets } = useRuntimeConfig().public
const Dashboard = cardSets
  ? defineAsyncComponent(() => import('~/components/admin/SeasonDashboard.vue'))
  : defineAsyncComponent(() => import('~/components/admin/LegacyDashboard.vue'))
if (cardSets) useHead({ title: 'Administration · Le Collecteur de Dose' })
</script>

<template>
  <Dashboard />
</template>
