<script setup lang="ts">
if (!useRuntimeConfig().public.cardSets) throw createError({ statusCode: 404 })
const { t } = useI18n()
</script>

<template>
  <NuxtLayout>
    <div class="page-container">
      <RunicHeader :title="t('maintenance.title')" />
      <RunicBox padding="lg">
        <p>{{ t('maintenance.text') }}</p>
        <RunicButton to="/" size="sm">{{ t('maintenance.back') }}</RunicButton>
      </RunicBox>
    </div>
  </NuxtLayout>
</template>
