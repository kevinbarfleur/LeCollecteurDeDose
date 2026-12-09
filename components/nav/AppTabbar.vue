<script setup lang="ts">
// The navigation of the phone and the tablet (under 1024 px), in the language of the top bar: three
// tabs under the thumb. Nothing is played there (composables/useHandheld.ts): the Coffre, the Ladder
// and the Guide are read; the Altar, the Temple, the Labyrinth and the Marché wait for a computer.
const { t } = useI18n()
const route = useRoute()
const { entryOf } = useNavPlaces()
const active = computed(() => entryOf(route.path))
</script>

<template>
  <div class="tabbar-zone">
    <!-- .app-tabbar: the Vaal's glitch shakes it (utils/vaalScreenGlitch.ts) -->
    <nav class="tabbar app-tabbar" :aria-label="t('nav.label')">
      <NuxtLink to="/collection" class="tabbar__item" :class="{ 'is-active': active === 'vault' }" :aria-current="active === 'vault' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 5 6h14l2 4.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /><path d="M3 10.5h18M10 10.5v3h4v-3" /></svg>
        <span>{{ t('nav.vaultShort') }}</span>
      </NuxtLink>
      <NuxtLink to="/ladder" class="tabbar__item" :class="{ 'is-active': active === 'ladder' }" :aria-current="active === 'ladder' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7l-1-3h-5z" /></svg>
        <span>{{ t('nav.ladder') }}</span>
      </NuxtLink>
      <NuxtLink to="/guide" class="tabbar__item" :class="{ 'is-active': active === 'guide' }" :aria-current="active === 'guide' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z" /><path d="M9 9h6M9 13h6" /></svg>
        <span>{{ t('nav.guide') }}</span>
      </NuxtLink>
    </nav>
  </div>
</template>

<style scoped>
.tabbar-zone { display: none; }

@media (max-width: 1023px) {
  .tabbar-zone { display: block; }
}

.tabbar {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 112;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  height: calc(64px + env(safe-area-inset-bottom));
  padding-bottom: env(safe-area-inset-bottom);
  border-top: 1px solid rgba(201, 122, 58, 0.35);
  background: linear-gradient(180deg, #171513, #0b0a09);
  box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.7);
}
.tabbar__item {
  position: relative;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 3px;
  padding: 0;
  border: 0;
  background: none;
  color: #8f8270;
  font: 600 0.62rem "Cinzel", serif;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-decoration: none;
  cursor: pointer;
}
.tabbar__item svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.tabbar__item.is-active { color: #f0b06a; }
.tabbar__item.is-active::before {
  content: "";
  position: absolute;
  top: -1px;
  left: 50%;
  width: 40px;
  height: 2px;
  transform: translateX(-50%);
  background: linear-gradient(90deg, transparent, #ffd793, transparent);
  box-shadow: 0 0 10px #f0b06a;
}
.tabbar__item:focus-visible { outline: 1px solid rgba(240, 176, 106, 0.7); outline-offset: -4px; }

</style>
