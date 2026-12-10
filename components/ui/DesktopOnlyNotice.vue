<script setup lang="ts">
// On a phone or a tablet, in place of a place that is played (the Altar, the Temple, the Labyrinth,
// the Marché): it is played on a computer; here, the Coffre, the Guide and the Ladder are open.
const { t } = useI18n()
</script>

<template>
  <div class="desktop-only">
    <RunicHeader :title="t('nav.desktopOnly.title')" :subtitle="t('nav.desktopOnly.subtitle')" />
    <RunicBox padding="lg" class="desktop-only__box">
      <svg class="desktop-only__icon" viewBox="0 0 56 48" aria-hidden="true">
        <rect x="3" y="7" width="36" height="24" rx="2" />
        <path d="M15 39h12M21 31v8" />
        <rect x="44" y="24" width="9" height="15" rx="4.5" />
        <path d="M48.5 24v5" />
      </svg>
      <p>{{ t('nav.desktopOnly.text') }}</p>
      <div class="desktop-only__links">
        <RunicButton to="/collection" icon="collection">{{ t('nav.desktopOnly.vault') }}</RunicButton>
        <RunicButton to="/guide" variant="secondary" icon="document">{{ t('nav.desktopOnly.guide') }}</RunicButton>
        <RunicButton to="/ladder" variant="secondary">{{ t('nav.desktopOnly.ladder') }}</RunicButton>
      </div>
    </RunicBox>
  </div>
</template>

<style scoped>
.desktop-only { width: min(560px, 100% - 32px); margin: 0 auto; padding: 8px 0 48px; }
.desktop-only__box { margin-top: 18px; }
.desktop-only__box :deep(.runic-box__content) { display: grid; gap: 18px; justify-items: center; text-align: center; }
.desktop-only__icon { width: 56px; height: 56px; fill: none; stroke: #f0b06a; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round;
  filter: drop-shadow(0 0 10px rgba(240, 176, 106, .35)); }
.desktop-only__box p { margin: 0; color: #d8c8ad; font: 1.12rem/1.5 "Crimson Text", Georgia, serif; }
.desktop-only__links { display: grid; gap: 10px; width: 100%; }
.desktop-only__links :deep(.runic-button) { width: 100%; justify-content: center; }
</style>
