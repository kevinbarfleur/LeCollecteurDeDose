<script setup lang="ts">
import BoosterOpening from '~/components/collection/BoosterOpening.vue'
import type { Card, CardTier } from '~/types/card'

// The page of one opening, where the bot's link leads (/o/<code>): straight to the opening, with
// nothing in between. The opening's cards come with the page (fetched on the server); the screen
// is the opening's dark from the first paint, and the 3D starts loading at once. Signed out, the
// page asks for Twitch and brings the player back here afterwards (the sign-in returns to the
// Coffre, which sends them on). Closing it leads to the Coffre.
definePageMeta({ layout: false })
const { t } = useI18n()
useHead({ title: t('collection.opening.title') })

type Opening = { code: string, openedAt: string, packs: { uid: number, foil: boolean, tier: CardTier, descriptor: Card | null }[][] }
const route = useRoute()
const code = computed(() => String(route.params.code ?? ''))
const { loggedIn } = useUserSession()
const fetcher = useRequestFetch()
const { data: opening, error } = await useAsyncData(`opening-${code.value}`,
  () => loggedIn.value ? fetcher<Opening>(`/api/sets/openings/${encodeURIComponent(code.value)}`) : Promise.resolve(null))
const failure = computed(() => (error.value as { data?: { statusMessage?: string } } | null)?.data?.statusMessage ?? (error.value ? t('collection.opening.unavailable') : ''))

onMounted(() => {
  // The 3D, fetched while the rest arrives
  void import('~/utils/boosterPack/scene')
  if (!loggedIn.value) sessionStorage.setItem('collecteur:opening', code.value)
})
const close = () => navigateTo('/collection')
</script>

<template>
  <div class="opening-page">
    <!-- The cards' SVG filters (their nebula backgrounds), which the site's layout gives every other page -->
    <CardEffectsFilters />
    <ClientOnly v-if="opening">
      <BoosterOpening :packs="opening.packs" :opened-at="opening.openedAt" :code="opening.code" @close="close" />
      <template #fallback>
        <p class="opening-page__wait">{{ t('collection.opening.arriving') }}</p>
      </template>
    </ClientOnly>
    <main v-else class="opening-page__panel">
      <h1>{{ t('collection.opening.title') }}</h1>
      <template v-if="!loggedIn">
        <p>{{ t('collection.opening.signIn') }}</p>
        <RunicButton href="/auth/twitch/start" :external="false" variant="twitch" icon="twitch">{{ t('collection.opening.signInButton') }}</RunicButton>
      </template>
      <template v-else>
        <p role="alert">{{ failure }}</p>
        <RunicButton to="/collection" :external="false">{{ t('collection.opening.toVault') }}</RunicButton>
      </template>
    </main>
  </div>
</template>

<style scoped>
/* The opening's dark from the first paint, so that nothing else shows before it */
.opening-page {
  position: fixed; inset: 0; display: grid; place-items: center; color: #ede0c4; font-family: "Crimson Text", Georgia, serif;
  background: radial-gradient(ellipse at 50% 45%, #1c0b0b, #070404 70%);
}
.opening-page__wait { margin: 0; color: #a89478; font-style: italic; font-size: 1.1rem; animation: breathe 1.6s ease-in-out infinite alternate; }
@keyframes breathe { from { opacity: .35; } to { opacity: .9; } }
.opening-page__panel { display: grid; gap: 16px; justify-items: center; max-width: 460px; padding: 24px; text-align: center; }
.opening-page__panel h1 { margin: 0; font: 700 1.6rem/1.2 Cinzel, Georgia, serif; letter-spacing: .06em; }
.opening-page__panel p { margin: 0; color: #cdb89a; font-size: 1.1rem; }
</style>
