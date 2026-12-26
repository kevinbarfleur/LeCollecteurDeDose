<script setup lang="ts">
// Atelier (development only): the picture a shared link shows, 1200 x 630, made of the room of the gift
// itself: both heads, the rift, the casket between them and the name in metal. Captured as it stands into
// public/images/event/engraved/<event>-share.jpg by tools/event-art/share.mjs.
import VaalOrb from '~/components/event/VaalOrb.vue'
import { startGiftWalls, WALL, wallLayout, type WallState } from '~/utils/giftWalls'

const props = defineProps<{ name: string, picture: string }>()
const WIDTH = 1200, HEIGHT = 630
const { unit, left, top } = wallLayout(WIDTH, HEIGHT)
const orb = { width: `${WALL.mouthSize * 1.16 * unit}px`, right: `${(WALL.axis - left - WALL.mouthSize * .58) * unit}px`, top: `${(WALL.mouth - top - WALL.mouthSize * .58) * unit}px` }
const root = ref<HTMLElement>(), canvas = ref<HTMLCanvasElement>(), ready = ref(false)
const walls: WallState = { rift: .5, gold: .92, blood: .92, shake: 0, dark: 0, words: 1 }
let room: Awaited<ReturnType<typeof startGiftWalls>> = null
onMounted(async () => {
  room = await startGiftWalls(canvas.value!, walls, { x: 0, y: -.15 }, props.picture.replace(/[^/]+$/, ''))
  await document.fonts.load('700 40px Cinzel')
  room?.engrave([...root.value!.querySelectorAll<HTMLElement>('[data-relief]')])
  setTimeout(() => { ready.value = true }, 6000)
})
onBeforeUnmount(() => room?.stop())
</script>

<template>
  <div ref="root" class="share" :class="{ 'is-ready': ready }">
    <canvas ref="canvas" />
    <span class="share__orb" :style="orb"><VaalOrb :art="picture" /></span>
    <img class="share__gift" :src="picture" alt="">
    <h1 data-relief="always">{{ name }}</h1>
  </div>
</template>

<style scoped>
.share { position: fixed; top: 0; left: 0; width: 1200px; height: 630px; overflow: hidden; background: #070605; }
.share canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.share__orb { position: absolute; aspect-ratio: 1; filter: drop-shadow(0 3px 5px rgba(0, 0, 0, .8)); }
.share__gift { position: absolute; top: -34px; left: 50%; width: 560px; transform: translateX(-50%); filter: drop-shadow(-22px 0 34px rgba(255, 170, 70, .5)) drop-shadow(22px 0 34px rgba(255, 34, 16, .55)) drop-shadow(0 16px 14px rgba(0, 0, 0, .85)); }
.share h1 { position: absolute; bottom: 26px; left: 0; width: 100%; margin: 0; color: transparent; font: 700 118px/1.1 Cinzel, Georgia, serif; letter-spacing: .02em; text-align: center; white-space: nowrap; }
</style>
