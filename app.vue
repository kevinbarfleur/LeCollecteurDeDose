<script setup lang="ts">
// The title and the description of a page that sets none of its own, from the dictionary.
const { t } = useI18n()
useHead({
  title: () => t('app.name'),
  meta: [{ name: 'description', content: () => t('meta.description') }],
})
</script>

<template>
  <div>
    <!-- The Labyrinth is kept alive: back on it, its 3D scenes are already built (pages/ascendances.vue). -->
    <NuxtPage :keepalive="{ include: ['LabyrinthPage'], max: 1 }" />
  </div>
</template>
