<script setup lang="ts">
// Atelier (development only): the proposal for the navigation, the Coffre without the Registre and
// the Guide, shown scene by scene for the Hideout design (design/navigation.design).
//   ?scene=nav-a | nav-b | compte | coffre | guide | mobile
import ProtoTopBar from '~/components/atelier/nav/ProtoTopBar.vue'
import ProtoVault from '~/components/atelier/nav/ProtoVault.vue'
import ProtoGuide from '~/components/atelier/nav/ProtoGuide.vue'
import ProtoMobile from '~/components/atelier/nav/ProtoMobile.vue'

if (!import.meta.dev) throw createError({ statusCode: 404 })
definePageMeta({ layout: false })
const route = useRoute()
const scene = computed(() => String(route.query.scene ?? 'nav-a'))
</script>

<template>
  <div class="proto" :class="`proto--${scene}`">
    <ProtoMobile v-if="scene === 'mobile'" />
    <template v-else>
      <ProtoTopBar
        :variant="scene === 'nav-b' ? 'b' : 'a'"
        :open="scene === 'nav-a' || scene === 'nav-b' ? 'play' : scene === 'compte' ? 'account' : null"
        :active="scene === 'guide' ? 'guide' : 'vault'" />
      <ProtoGuide v-if="scene === 'guide'" />
      <ProtoVault v-else :missing="true" :hint="scene === 'coffre'" />
    </template>
  </div>
</template>

<style scoped>
.proto { min-height: 100vh; background: radial-gradient(ellipse at 50% -10%, rgba(80, 40, 20, .18), transparent 60%), #0a0a0c; }
.proto--mobile { display: grid; place-items: center; min-height: 844px; background: #050505; }
.proto--nav-a :deep(.vault), .proto--nav-b :deep(.vault), .proto--compte :deep(.vault) { filter: brightness(.55); }
</style>
