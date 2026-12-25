<script setup lang="ts">
// The title and the description of a page that sets none of its own, from the dictionary.
const { t } = useI18n()
useHead({
  title: () => t('app.name'),
  meta: [{ name: 'description', content: () => t('meta.description') }],
})

// On a phone or a tablet, a place that is played (`definePageMeta({ desktopOnly: true })`) is not
// even mounted: a notice takes its place (composables/useHandheld.ts).
// The router's own route: Nuxt's useRoute() follows what <NuxtPage> rendered, and it is not
// rendered while the notice stands.
const route = useRouter().currentRoute
const handheld = watchHandheld()
const desktopOnly = computed(() => Boolean(route.value.meta.desktopOnly) && handheld.value)
</script>

<template>
  <div>
    <NuxtLayout v-if="desktopOnly">
      <DesktopOnlyNotice />
    </NuxtLayout>
    <!-- The Labyrinth is kept alive: back on it, its 3D scenes are already built (pages/ascendances.vue). -->
    <NuxtPage v-else :keepalive="{ include: ['LabyrinthPage'], max: 1 }" />
    <!-- Some pages may lag on some machines: said once, closed for good (components/ui/LagNotice.vue). -->
    <LagNotice />
    <!-- The gift of an event, until the player has chosen (components/event/EventGift.vue) -->
    <ClientOnly><EventGift /></ClientOnly>
  </div>
</template>
