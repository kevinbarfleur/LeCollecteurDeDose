<script setup lang="ts">
import VaalOrb from '~/components/event/VaalOrb.vue'
import { eventCard, siteEvents } from '~/utils/eventCards'
import { startGiftWalls, WALL, wallLayout, type WallState } from '~/utils/giftWalls'

// The address of an event, to share: /event/merry-vaalmas. Its link shows the event's own picture, and
// it leads to the gift, which comes over this page (components/event/EventGift.vue). Signed out, it
// asks for Twitch, whose sign-in returns to the Coffre, where the gift comes too. Without a gift to
// choose (already chosen, or the event is over), it leads to the Coffre. Before the launch, it does
// not exist.
definePageMeta({ layout: false })
const { t } = useI18n()
const route = useRoute()
const { loggedIn } = useUserSession()
const found = siteEvents[String(route.params.slug)]
const notFound = () => createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true }) // wording-ignore
if (!found) throw notFound()

const fetcher = useRequestFetch()
const { data: gift, error } = await useAsyncData(`event-${found.gift}`, () => fetcher(`/api/sets/gift/${found.gift}`))
if (error.value?.statusCode === 404) throw notFound()
if (gift.value && !gift.value.waiting && (loggedIn.value || gift.value.state === 'over')) await navigateTo(loggedIn.value ? '/collection' : '/', { replace: true })

const origin = useRequestURL().origin
const title = computed(() => t('gift.share.title', { name: found.name }))
useSeoMeta({
  title, ogTitle: title, twitterTitle: title,
  description: () => t('gift.share.description'), ogDescription: () => t('gift.share.description'), twitterDescription: () => t('gift.share.description'),
  ogType: 'website', ogLocale: 'fr_FR', ogSiteName: () => t('app.name'), ogUrl: origin + route.path,
  ogImage: origin + found.picture, ogImageWidth: 1200, ogImageHeight: 630, ogImageType: 'image/jpeg', ogImageAlt: () => t('gift.share.alt', { name: found.name }),
  twitterCard: 'summary_large_image', twitterImage: origin + found.picture, themeColor: '#c9862f',
})

// Signed out, the room of the gift is already there, both sides awake, with the casket in its rift.
// (Signed in, the gift's own screen brings it.)
const casket = eventCard(found.gift, 'keep')!.gameData.img
const folder = casket.replace(/[^/]+$/, '')
const root = ref<HTMLElement>(), canvas = ref<HTMLCanvasElement>(), live = ref(false), tall = ref(false)
const place = ref<Record<string, string>>({})
const walls: WallState = { rift: .5, gold: .8, blood: .8, shake: 0, dark: 0, words: 0 }
const hand = { x: 0, y: 0 }
let room: Awaited<ReturnType<typeof startGiftWalls>> = null, sizes: ResizeObserver | undefined, gone = false
async function measure() {
  if (!root.value) return
  const { unit, left, top, tall: upright } = wallLayout(root.value.clientWidth, root.value.clientHeight)
  tall.value = upright
  place.value = { '--unit': `${unit}px`, '--axis': `${(WALL.axis - left) * unit}px`, '--mouth': `${(WALL.mouth - top) * unit}px`, '--orb': `${WALL.mouthSize * unit}px`, '--wall': `${-top * unit}px` }
  await nextTick()
  if (room && root.value) room.engrave([...root.value.querySelectorAll<HTMLElement>('[data-relief]')])
}
function onMove(event: PointerEvent) {
  hand.x = event.clientX / innerWidth * 2 - 1
  hand.y = event.clientY / innerHeight * 2 - 1
}
onMounted(async () => {
  // A booster waits to be opened: it comes first, and the Coffre leads to it (pages/collection.vue)
  if (loggedIn.value) {
    if (sessionStorage.getItem('collecteur:opening')) void navigateTo('/collection', { replace: true })
    return
  }
  void measure()
  sizes = new ResizeObserver(() => void measure())
  sizes.observe(root.value!)
  // Without WebGL, or if a picture is missing, the still walls of the stylesheet stay
  try { room = await startGiftWalls(canvas.value!, walls, hand, folder) } catch (error) { console.error('[event]', error) }
  if (gone) { room?.stop(); return }
  if (!room) return
  await document.fonts.load('700 40px Cinzel').catch(() => {})
  live.value = true
  walls.words = 1
  await measure()
})
onBeforeUnmount(() => { gone = true; sizes?.disconnect(); room?.stop() })
</script>

<template>
  <main ref="root" class="event-door" :class="{ 'event-door--live': live, 'event-door--tall': tall }" :style="[place, { '--wall-left': `url(${folder}still-left.webp)`, '--wall-right': `url(${folder}still-right.webp)` }]" @pointermove="onMove">
    <i class="event-door__wall" aria-hidden="true" /><i class="event-door__wall event-door__wall--blood" aria-hidden="true" />
    <template v-if="!loggedIn">
      <canvas ref="canvas" class="event-door__room" aria-hidden="true" />
      <span class="event-door__orb" aria-hidden="true"><VaalOrb :art="casket" /></span>
      <h1 data-relief="always">{{ t('gift.title') }}</h1>
      <img class="event-door__casket" :src="casket" alt="">
      <div class="event-door__foot">
        <p>{{ t('gift.door.text') }}</p>
        <span class="event-door__seat"><RunicButton href="/auth/twitch/start" :external="false" variant="twitch" icon="twitch">{{ t('gift.door.signIn') }}</RunicButton></span>
      </div>
    </template>
    <!-- Signed in, the gift comes over this page; should it not, this leads on -->
    <RunicButton v-else to="/collection" :external="false" class="event-door__on">{{ t('gift.toVault') }}</RunicButton>
  </main>
</template>

<style scoped>
/* (over the notice about slow machines, which waits for the next page: components/ui/LagNotice.vue) */
.event-door { --unit: 50vw; --title: clamp(1.95rem, calc(var(--unit) * .068), 5rem); --casket: min(calc(var(--unit) * .82), 66vh); position: fixed; inset: 0; z-index: 901; overflow: hidden; background: #070605; color: #ecd9b4; font-family: "Crimson Text", Georgia, serif; text-align: center; isolation: isolate; }
.event-door__wall { position: absolute; top: 0; bottom: 0; left: 0; z-index: -2; width: 50%; background: var(--wall-left) 40% 45% / cover; filter: brightness(.7); }
.event-door__wall--blood { right: 0; left: auto; background-image: var(--wall-right); transform: scaleX(-1); }
.event-door__room { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; opacity: 0; transition: opacity .5s ease; }
.event-door--live .event-door__room { opacity: 1; }
.event-door h1 { position: absolute; top: 3.4vh; left: 50%; width: 94vw; margin: 0; transform: translateX(-50%); font: 700 var(--title)/1.12 Cinzel, Georgia, serif; letter-spacing: .035em; color: transparent; }
.event-door:not(.event-door--live) h1 { background: linear-gradient(90deg, #f0c47a 49%, #e0452c 51%); background-clip: text; }
.event-door__orb { position: absolute; top: calc(var(--mouth) - var(--orb) / 2); right: calc(var(--axis) - var(--orb) / 2); width: var(--orb); height: var(--orb); opacity: 0; filter: drop-shadow(0 3px 5px rgba(0, 0, 0, .8)); }
.event-door--live .event-door__orb { opacity: 1; }
.event-door__casket { position: absolute; top: 46%; left: 50%; width: var(--casket); transform: translate(-50%, -50%); filter: drop-shadow(-20px 0 34px rgba(255, 170, 70, .5)) drop-shadow(20px 0 34px rgba(255, 34, 16, .55)) drop-shadow(0 16px 14px rgba(0, 0, 0, .85)); }
.event-door__foot { position: absolute; bottom: 5vh; left: 50%; display: grid; gap: 12px; justify-items: center; width: min(calc(var(--unit) * .68), 94vw); transform: translateX(-50%); }
.event-door__foot::before { position: absolute; inset: -34px -8% -40px; z-index: -1; background: radial-gradient(closest-side, rgba(4, 3, 2, .92), rgba(4, 3, 2, .72) 60%, transparent); content: ""; }
.event-door__foot p { margin: 0; font-size: clamp(1.15rem, calc(var(--unit) * .0275), 1.9rem); font-style: italic; line-height: 1.2; text-shadow: 0 1px 0 #000, 0 1px 3px #000, 0 0 12px #000; text-wrap: balance; }
/* The slot cut in the stone for the site's plate of metal, as in the gift's screen */
.event-door__seat { display: inline-block; padding: 5px; border-radius: 7px; background: rgba(3, 2, 2, .88); box-shadow: inset 0 3px 7px #000, inset 0 0 0 1px rgba(0, 0, 0, .9), 0 1px 0 rgba(255, 224, 176, .2), -14px 0 40px -10px rgba(255, 170, 70, .6), 14px 0 40px -10px rgba(255, 40, 20, .65); }
.event-door__seat :deep(.runic-button) { --b-h: max(48px, calc(var(--unit) * .062)); --b-fs: max(.84rem, calc(var(--unit) * .0185)); }
/* Upright: the casket over both heads, the words over their plates */
.event-door--tall h1 { top: 3dvh; }
.event-door--tall .event-door__casket { --room: calc(var(--wall) + var(--unit) * .24 - 3dvh - var(--title) * 1.2); top: calc(3dvh + var(--title) * 1.2 + var(--room) / 2); width: min(74vw, calc(var(--room) * 1.02)); }
.event-door--tall .event-door__foot { bottom: 3dvh; width: 94vw; }
.event-door--tall .event-door__foot p { font-size: max(1.2rem, calc(var(--unit) * .04)); }
@media (max-width: 480px) { .event-door__seat :deep(.runic-button) { --b-px: 14px; --b-fs: .8rem; letter-spacing: .04em; } }
@media (max-height: 479px) and (orientation: landscape) {
  .event-door { --title: 1.6rem; --casket: 46vh; }
  .event-door h1 { top: 1.5vh; }
  .event-door__casket { top: 42%; }
  .event-door__foot { bottom: 6px; gap: 4px; }
}
.event-door__on { position: absolute; top: 50%; left: 50%; translate: -50% -50%; animation: event-door-late .6s ease 6s both; }
@keyframes event-door-late { from { opacity: 0; visibility: hidden; } to { opacity: 1; visibility: visible; } }
</style>
