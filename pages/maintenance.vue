<script setup lang="ts">
if (!useRuntimeConfig().public.cardSets) throw createError({ statusCode: 404 })
</script>

<template>
  <NuxtLayout>
    <div class="page-container">
      <RunicHeader title="Maintenance" />
      <RunicBox padding="lg">
        <p>Le royaume est fermé temporairement. Reviens dans quelques instants.</p>
        <RunicButton to="/" size="sm">Revenir à l’accueil</RunicButton>
      </RunicBox>
    </div>
  </NuxtLayout>
</template>
