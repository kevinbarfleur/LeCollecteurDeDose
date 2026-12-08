<script setup lang="ts">
// The navigation of the phone and the tablet (under 1024 px), in the language of the top bar:
// four tabs under the thumb, and « Jouer » letting up a sheet with the three windows of the
// triptych, smaller, side by side (design/navigation.design, frame 09).
import AltarArt from '~/components/nav/art/AltarArt.vue'
import TempleArt from '~/components/nav/art/TempleArt.vue'
import LabyrinthArt from '~/components/nav/art/LabyrinthArt.vue'

const { t } = useI18n()
const route = useRoute()
const { state } = useNavState()
const { places, playOpen, closePlay, entryOf } = useNavPlaces()
const active = computed(() => entryOf(route.path))
const single = computed(() => places.value.length < 2)
</script>

<template>
  <div class="tabbar-zone">
    <Transition name="sheet-veil">
      <div v-if="playOpen" class="sheet-veil" aria-hidden="true" @click="closePlay" />
    </Transition>
    <Transition name="sheet">
      <div v-if="playOpen && !single" id="tabbar-places" class="sheet" role="group" :aria-label="t('nav.places.label')">
        <span class="sheet__grip" aria-hidden="true" />
        <p class="sheet__title">{{ t('nav.play') }}</p>
        <div class="sheet__windows">
          <NuxtLink v-for="place in places" :key="place.id" :to="place.to" class="mini" :class="{ 'is-live': place.live }">
            <span class="mini__arch" aria-hidden="true">
              <AltarArt v-if="place.id === 'altar'" />
              <TempleArt v-else-if="place.id === 'temple'" :live="place.live" />
              <LabyrinthArt v-else :worn="state?.player?.ascendancy ?? null" />
              <span class="mini__shade" />
              <svg class="mini__frame" viewBox="0 0 104 140" preserveAspectRatio="none"><path d="M1.5 140V52C1.5 24 24 1.5 52 1.5S102.5 24 102.5 52v88" /></svg>
            </span>
            <b>{{ place.name }}</b>
            <em v-if="place.state"><i v-if="place.live" />{{ place.state }}</em>
          </NuxtLink>
        </div>
      </div>
    </Transition>

    <!-- .app-tabbar: the Vaal's glitch shakes it (utils/vaalScreenGlitch.ts) -->
    <nav class="tabbar app-tabbar" :aria-label="t('nav.label')">
      <NuxtLink to="/collection" class="tabbar__item" :class="{ 'is-active': active === 'vault' && !playOpen }" :aria-current="active === 'vault' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 5 6h14l2 4.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /><path d="M3 10.5h18M10 10.5v3h4v-3" /></svg>
        <span>{{ t('nav.vaultShort') }}</span>
      </NuxtLink>
      <NuxtLink v-if="single" to="/altar" class="tabbar__item" :class="{ 'is-active': active === 'play' }" :aria-current="active === 'play' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c2.5 3 4 5.2 4 7.5a4 4 0 0 1-8 0C8 8.2 9.5 6 12 3z" /><path d="M5 17h14M7 17v4M17 17v4M4 21h16" /></svg>
        <span>{{ t('nav.play') }}</span>
      </NuxtLink>
      <button v-else type="button" class="tabbar__item" :class="{ 'is-active': playOpen || active === 'play' }" :aria-expanded="playOpen" aria-controls="tabbar-places" @click="playOpen = !playOpen">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c2.5 3 4 5.2 4 7.5a4 4 0 0 1-8 0C8 8.2 9.5 6 12 3z" /><path d="M5 17h14M7 17v4M17 17v4M4 21h16" /></svg>
        <span>{{ t('nav.play') }}</span>
        <i v-if="state?.templeLive" class="tabbar__live" :title="t('nav.templeLive')" />
      </button>
      <NuxtLink to="/ladder" class="tabbar__item" :class="{ 'is-active': active === 'ladder' && !playOpen }" :aria-current="active === 'ladder' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7l-1-3h-5z" /></svg>
        <span>{{ t('nav.ladder') }}</span>
      </NuxtLink>
      <NuxtLink to="/guide" class="tabbar__item" :class="{ 'is-active': active === 'guide' && !playOpen }" :aria-current="active === 'guide' ? 'page' : undefined">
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
  grid-template-columns: repeat(4, minmax(0, 1fr));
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
.tabbar__live { position: absolute; top: 10px; right: calc(50% - 16px); width: 6px; height: 6px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }

/* The sheet of « Jouer », let up above the tabs */
/* Above the activity panel (z-index 100): the sheet covers the whole width */
.sheet-veil { position: fixed; inset: 0; z-index: 110; background: rgba(5, 4, 3, 0.7); }
.sheet {
  position: fixed;
  right: 0;
  bottom: calc(64px + env(safe-area-inset-bottom));
  left: 0;
  z-index: 111;
  padding: 10px 14px 18px;
  border-top: 1px solid rgba(201, 122, 58, 0.5);
  border-radius: 16px 16px 0 0;
  background: linear-gradient(180deg, #1c1814, #0e0c0a);
  box-shadow: 0 -24px 60px rgba(0, 0, 0, 0.8);
}
.sheet__grip { display: block; width: 44px; height: 4px; margin: 0 auto 10px; border-radius: 2px; background: #4a4036; }
.sheet__title { margin: 0 0 12px; color: #c97a3a; font: 700 0.72rem "Cinzel", serif; letter-spacing: 0.24em; text-align: center; text-transform: uppercase; }
.sheet__windows { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; max-width: 420px; margin: 0 auto; }
.mini { display: grid; justify-items: center; gap: 5px; color: inherit; text-align: center; text-decoration: none; }
.mini__arch { position: relative; width: 100%; max-width: 120px; aspect-ratio: 104 / 140; clip-path: inset(0 round 50% 50% 0 0 / 37% 37% 0 0); background: #0b0908; }
.mini__arch > :first-child { position: absolute; inset: 0; }
.mini__shade { position: absolute; inset: 0; background: radial-gradient(ellipse 85% 70% at 50% 45%, transparent 45%, rgba(8, 6, 5, 0.7)); }
.mini__frame { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke: #c9a26b; stroke-width: 2.5; }
.mini.is-live .mini__frame { stroke: #e7895f; }
.mini:focus-visible { outline: none; }
.mini:focus-visible .mini__frame { stroke: #ffd793; }
.mini b { color: #f1e2cc; font: 700 clamp(0.66rem, 3.1vw, 0.8rem) / 1.15 "Cinzel", serif; letter-spacing: 0.02em; }
.mini em { display: flex; align-items: center; gap: 5px; color: #c9a26b; font: normal 600 0.58rem "Cinzel", serif; letter-spacing: 0.1em; text-transform: uppercase; }
.mini.is-live em { color: #f08a72; }
.mini em i { width: 6px; height: 6px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }

.sheet-enter-active, .sheet-leave-active { transition: transform 0.28s cubic-bezier(0.2, 0.8, 0.3, 1); }
.sheet-enter-from, .sheet-leave-to { transform: translateY(110%); }
.sheet-veil-enter-active, .sheet-veil-leave-active { transition: opacity 0.2s ease; }
.sheet-veil-enter-from, .sheet-veil-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .sheet-enter-active, .sheet-leave-active { transition: none; }
}
</style>
