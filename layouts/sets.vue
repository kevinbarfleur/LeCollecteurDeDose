<script setup lang="ts">
const config = useRuntimeConfig()
const { t } = useI18n()
</script>

<template>
  <div class="min-h-screen forged-metal">
    <header class="app-header">
      <div class="max-w-[1400px] mx-auto px-4 py-3 flex items-center justify-between">
        <NuxtLink to="/collection">{{ t('app.name') }}</NuxtLink>
        <TwitchLoginBtn v-if="config.public.setsTwitchLogin" />
      </div>
    </header>
    <main><slot /></main>
  </div>
</template>
