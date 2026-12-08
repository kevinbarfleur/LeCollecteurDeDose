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
    <NuxtPage />
  </div>
</template>
