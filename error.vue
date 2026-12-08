<script setup lang="ts">
import type { NuxtError } from '#app'

// The page shown when a page cannot be served (a wrong link, a closed door, a failure): in the
// site's own look and words (i18n/locales/fr/errorPage.json), never Nuxt's English default.
const props = defineProps<{ error: NuxtError }>()
const { t } = useI18n()
const code = computed(() => props.error.statusCode ?? 500)
const text = computed(() => {
  if (code.value === 404) return t('errorPage.notFound')
  if (code.value === 401) return t('errorPage.signIn')
  if (code.value === 403) return t('errorPage.forbidden')
  if (code.value === 503) return t('errorPage.unavailable')
  return t('errorPage.generic')
})
useHead({ title: () => `${t('errorPage.title')} · ${t('app.name')}` })
const home = () => clearError({ redirect: '/' })
const retry = () => reloadNuxtApp({ persistState: false })
</script>

<template>
  <NuxtLayout>
    <main class="error-page" data-testid="error-page">
      <RunicHeader :title="t('errorPage.title')" :subtitle="t('errorPage.code', { code })" />
      <RunicBox padding="lg" class="error-page__box">
        <p class="error-page__text">{{ text }}</p>
        <div class="error-page__actions">
          <RunicButton @click="home">{{ t('errorPage.home') }}</RunicButton>
          <RunicButton v-if="code >= 500" variant="secondary" @click="retry">{{ t('errorPage.retry') }}</RunicButton>
        </div>
      </RunicBox>
    </main>
  </NuxtLayout>
</template>

<style scoped>
.error-page { display: grid; gap: 24px; width: min(640px, 100% - 32px); margin: 48px auto 96px; }
.error-page__box :deep(.runic-box__content) { display: grid; gap: 20px; justify-items: center; text-align: center; }
.error-page__text { margin: 0; color: #d8c8ad; font: 1.15rem/1.5 "Crimson Text", Georgia, serif; }
.error-page__actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
</style>
