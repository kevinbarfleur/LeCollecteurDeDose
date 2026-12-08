<script setup lang="ts">
import LegacyAltar from '~/components/altar/LegacyAltar.vue'
import type { AltarTestCard } from '~/types/altarTest'

const { t } = useI18n()
if (import.meta.server) useResponseHeader('Cache-Control').value = 'private, no-store'
const { data, status, error, refresh } = useFetch<{ cards: AltarTestCard[] }>('/api/sets/admin/altar', {
  lazy: true, server: false, deep: false,
})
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
  <RunicBox v-else-if="failed" padding="md" variant="error">
    <p role="alert">{{ t('adminBalance.altarTest.loadFailed') }}</p>
    <RunicButton size="sm" @click="refresh()">{{ t('adminBalance.altarTest.retry') }}</RunicButton>
  </RunicBox>
  <p v-else role="status">{{ t('adminBalance.altarTest.loading') }}</p>
</template>
