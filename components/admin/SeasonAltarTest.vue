<script setup lang="ts">
import LegacyAltar from '~/components/altar/LegacyAltar.vue'
import type { AltarTestCard } from '~/types/altarTest'

if (import.meta.server) useResponseHeader('Cache-Control').value = 'private, no-store'
const { data, status, error, refresh } = await useFetch<{ cards: AltarTestCard[] }>('/api/sets/admin/altar')
const revision = ref(0)
const cards = computed(() => status.value === 'success' ? data.value?.cards : undefined)
const failed = computed(() => Boolean(error.value) || (status.value === 'success' && !cards.value?.length))
</script>

<template>
  <LegacyAltar
    v-if="cards?.length"
    :key="revision"
    :admin-test-cards="cards"
    carved-socket
    @restart="revision++"
  />
  <NuxtLayout v-else>
    <div class="page-container">
      <RunicHeader title="Autel de test" />
      <RunicBox v-if="failed" padding="md" variant="error">
        <p role="alert">Impossible de charger le catalogue de test.</p>
        <RunicButton size="sm" @click="refresh()">Réessayer</RunicButton>
      </RunicBox>
      <p v-else role="status">Chargement des cartes de test…</p>
    </div>
  </NuxtLayout>
</template>
