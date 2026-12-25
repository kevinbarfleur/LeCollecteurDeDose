<script setup lang="ts">
import gsap from 'gsap'
import GameCard from '~/components/card/GameCard.vue'
import RunicButton from '~/components/ui/RunicButton.vue'
import RunicOrnament from '~/components/ui/RunicOrnament.vue'
import RunicWear from '~/components/ui/RunicWear.vue'
import type { Card, EventFinish } from '~/types/card'
import type { GiftChoice } from '~/utils/eventCards'
import { startGiftWalls, WALL, wallLayout, type WallState } from '~/utils/giftWalls'

// The gift of an event: the card is there, and one decision with it, take it as it is or Vaal it.
// Daring is the whole game: the Vaal always gives the other version (the sacrifice), and the screen
// never says so. There is no way to put it off: whoever leaves without choosing finds it again on the
// next visit. `claim` records the choice and answers the one kept. `step` opens the screen on one of its moments (the atelier).
export type GiftStep = 'offer' | 'vaaling' | 'kept' | 'vaaled'
const props = withDefaults(defineProps<{ card: Card, vaaledCard: Card, step?: GiftStep, claim?: (choice: GiftChoice) => Promise<GiftChoice> }>(), { step: 'offer', claim: undefined })
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const step = ref<GiftStep>(props.step)
const root = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const titleId = useId()
const finish = computed<EventFinish>(() => step.value === 'vaaled' ? 'sacrifice' : 'offering')
const shown = computed(() => step.value === 'vaaled' ? props.vaaledCard : props.card)
const over = computed(() => step.value === 'kept' || step.value === 'vaaled')

// The side the hand leans to: it gains ground, the other goes out
const lean = ref<'keep' | 'vaal' | null>(null)
const hand = { x: 0, y: 0 }
const REST = { rift: .5, gold: .42, blood: .42 }
const ENDS = { kept: { rift: 1.15, gold: 1, blood: 0 }, vaaled: { rift: -.15, gold: 0, blood: 1 } }
const walls: WallState = { shake: 0, dark: 0, words: 0, ...REST, ...(step.value === 'kept' || step.value === 'vaaled' ? ENDS[step.value] : {}) }
watch(lean, side => {
  if (step.value !== 'offer') return
  const to = side === 'keep' ? { rift: .565, gold: 1, blood: 0 } : side === 'vaal' ? { rift: .435, gold: 0, blood: 1 } : REST
  gsap.to(walls, { ...to, duration: .9, ease: 'power3.out', overwrite: true })
})
function onMove(event: PointerEvent) {
  hand.x = event.clientX / innerWidth * 2 - 1
  hand.y = event.clientY / innerHeight * 2 - 1
  if (step.value !== 'offer' || event.pointerType === 'touch') return
  lean.value = Math.abs(hand.x) < .12 ? null : hand.x < 0 ? 'keep' : 'vaal'
}
function onLeave() {
  hand.x = hand.y = 0
  lean.value = null
}

// The words and the orb are set on the walls: they follow the way the walls lie on the screen
const place = ref<Record<string, string>>({})
const tall = ref(false)
const small = ref(false)
// A phone on its side: hardly any height, the words keep to the bottom edge
const low = ref(false)
function measure() {
  const box = root.value
  if (!box) return
  const { unit, left, top, ...shape } = wallLayout(box.clientWidth, box.clientHeight)
  tall.value = shape.tall
  small.value = shape.small
  low.value = !shape.tall && box.clientHeight < 480
  place.value = {
    '--unit': `${unit}px`, '--axis': `${(WALL.axis - left) * unit}px`, '--plate-top': `${(WALL.plateTop - top) * unit}px`,
    '--plate-height': `${(WALL.plateBottom - WALL.plateTop) * unit}px`, '--plate-width': `${WALL.plateHalf * 2 * unit}px`,
    '--mouth': `${(WALL.mouth - top) * unit}px`, '--orb': `${WALL.mouthSize * unit}px`,
  }
  void engrave()
}

// The titles are letters of metal in the wall: the page keeps their text and their place, the room draws them
type Room = NonNullable<Awaited<ReturnType<typeof startGiftWalls>>>
let room: Room | null = null
async function engrave() {
  await nextTick()
  if (room && root.value) room.engrave([...root.value.querySelectorAll<HTMLElement>('[data-relief]')])
}

let motion: gsap.core.Timeline | undefined
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
// The choice is recorded first, then played
const failed = ref(false)
let busy = false
async function choose(side: GiftChoice) {
  if (busy || step.value !== 'offer') return
  busy = true
  failed.value = false
  lean.value = side
  try {
    const kept = props.claim ? await props.claim(side) : side
    await (kept === 'vaal' ? vaal() : keep())
  } catch { failed.value = true } finally { busy = false }
}
async function keep() {
  step.value = 'kept'
  root.value?.focus({ preventScroll: true })
  if (reduced()) { Object.assign(walls, ENDS.kept); void engrave(); return }
  await nextTick()
  const at = gsap.utils.selector(root.value)
  gsap.killTweensOf(walls)
  // The gold closes the rift and takes the whole room
  motion = gsap.timeline()
    .to(walls, { ...ENDS.kept, duration: 1.7, ease: 'power2.inOut' }, 0)
    .to(walls, { words: 0, duration: .35, ease: 'none' }, 0)
    .fromTo(at('.gift__card'), { y: 0 }, { keyframes: { y: [0, -14, 0] }, duration: 1.6, ease: 'sine.inOut' }, 0)
    .call(() => { void engrave() }, undefined, .45)
    .to(walls, { words: 1, duration: 1.3, ease: 'none' }, .85)
    .fromTo(at('.gift__under, .gift__foot'), { opacity: 0 }, { opacity: 1, duration: .8, ease: 'power2.out' }, 1.1)
}
async function vaal() {
  step.value = 'vaaling'
  // (its button goes: the keyboard stays in the screen)
  root.value?.focus({ preventScroll: true })
  if (reduced()) { step.value = 'vaaled'; Object.assign(walls, ENDS.vaaled); void engrave(); return }
  await nextTick()
  const at = gsap.utils.selector(root.value)
  const card = at('.gift__card')[0]!.getBoundingClientRect(), orb = at('.gift__orb')[0]!.getBoundingClientRect()
  const dx = card.left + card.width / 2 - orb.left - orb.width / 2, dy = card.top + card.height * .42 - orb.top - orb.height / 2
  gsap.killTweensOf(walls)
  motion = gsap.timeline()
    // The jaws let go of the orb: it rises, hesitates, then falls on the card
    .to(walls, { rift: .42, blood: 1, gold: 0, duration: .6, ease: 'power2.out' }, 0)
    .to(walls, { words: 0, duration: .45, ease: 'none' }, 0)
    .to(at('.gift__orb'), { y: -orb.height * .55, scale: 1.35, duration: .62, ease: 'back.out(2)' }, 0)
    .to(at('.gift__orb'), { x: dx, y: dy, scale: 1.05, duration: .42, ease: 'power3.in' })
    .to(at('.gift__orb'), { scale: 0, opacity: 0, duration: .10, ease: 'none' })
    .fromTo(walls, { shake: 1 }, { shake: 0, duration: 1.5, ease: 'power2.out' }, '<')
    .fromTo(at('.gift__card'), { x: -5 }, { x: 5, duration: .045, repeat: 25, yoyo: true, ease: 'none' }, '<')
    .to(walls, { dark: .97, duration: 1.0, ease: 'power2.in' }, '<')
    .to(at('.gift__card'), { x: 0, scale: .93, filter: 'brightness(.08) saturate(.2)', duration: .8, ease: 'power2.in' }, '<.2')
    // Two beats in the dark
    .set(walls, { rift: -.15 })
    .fromTo(at('.gift__pulse'), { opacity: 0, scale: .55 }, { keyframes: { opacity: [0, .55, 0], scale: [.55, .8, .9] }, duration: .55, ease: 'sine.inOut' }, '+=.15')
    .fromTo(at('.gift__pulse'), { opacity: 0, scale: .6 }, { keyframes: { opacity: [0, .8, 0], scale: [.6, .95, 1.05] }, duration: .55, ease: 'sine.inOut' }, '+=.12')
    .set(at('.gift__flash'), { opacity: 1, scale: .1 }, '+=.18')
    .call(() => { step.value = 'vaaled'; void engrave() })
    .to(walls, { words: 1, duration: 1.2, ease: 'none' }, '<.35')
    .set(walls, { shake: .55 }, '<-.35')
    .to(walls, { shake: 0, duration: 1.1, ease: 'power2.out' }, '<')
    .to(walls, { dark: 0, duration: 1.0, ease: 'power2.out' }, '<')
    .to(at('.gift__flash'), { scale: 3.6, opacity: 0, duration: 1.1, ease: 'expo.out' }, '<')
    .to(at('.gift__card'), { scale: 1, filter: 'brightness(1) saturate(1)', duration: 1, ease: 'expo.out' }, '<')
}

const live = ref(false)
let gone = false
let sizes: ResizeObserver | undefined
onMounted(async () => {
  measure()
  sizes = new ResizeObserver(measure)
  if (root.value) sizes.observe(root.value)
  root.value?.focus({ preventScroll: true })
  // No hand hovers over a phone: both sides take turns by themselves until the choice
  if (step.value === 'offer' && !reduced() && matchMedia('(hover: none)').matches) {
    gsap.timeline({ repeat: -1, defaults: { duration: 2.6, ease: 'sine.inOut' } })
      .to(walls, { rift: .53, gold: .95, blood: 0 }, 1.2).to(walls, { rift: .47, gold: 0, blood: .95 }, '+=1')
      .to(walls, { ...REST }, '+=1')
  }
  // Without WebGL, or if a picture is missing, the still walls of the stylesheet stay
  try { room = canvas.value ? await startGiftWalls(canvas.value, walls, hand) : null } catch (error) { console.error('[gift]', error) }
  if (gone) { room?.stop(); return }
  if (!room) return
  await document.fonts.load('700 40px Cinzel').catch(() => {})
  live.value = true
  await engrave()
  if (reduced()) walls.words = 1
  else gsap.to(walls, { words: 1, duration: 1.6, delay: .5, ease: 'none' })
})
onBeforeUnmount(() => {
  gone = true
  motion?.kill()
  gsap.killTweensOf(walls)
  sizes?.disconnect()
  room?.stop()
})
</script>

<template>
  <section ref="root" class="gift" :class="[`gift--${step}`, lean && step === 'offer' ? `gift--to-${lean}` : null, { 'gift--live': live, 'gift--tall': tall, 'gift--small': small, 'gift--low': low }]" :style="place" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1" @pointermove="onMove" @pointerleave="onLeave">
    <div class="gift__walls" aria-hidden="true"><i /><i /></div>
    <canvas ref="canvas" class="gift__scene" :class="{ 'is-live': live }" aria-hidden="true" />

    <header class="gift__head">
      <h1 :id="titleId" data-relief="always">{{ step === 'kept' ? t('gift.kept.title') : step === 'vaaled' ? t('gift.vaaled.title') : t('gift.title') }}</h1>
      <div v-if="over || !tall" class="gift__under">
        <RunicOrnament variant="fleuron" seed="gift" class="gift__fleuron" />
        <p>{{ step === 'kept' ? t('gift.kept.text') : step === 'vaaled' ? t('gift.vaaled.text') : t('gift.subtitle') }}</p>
      </div>
    </header>

    <div class="gift__card" data-event-live>
      <span class="gift__pulse" aria-hidden="true"></span>
      <span class="gift__flash" aria-hidden="true"></span>
      <GameCard :key="finish" :card="shown" owned view-only :finish="finish" :show-flavour="false" />
    </div>

    <template v-if="!over">
      <span class="gift__orb" aria-hidden="true"><img src="/images/vaal-risitas.png" alt=""></span>
      <div class="gift__choice gift__choice--keep">
        <h2 data-relief>{{ t('gift.keep.title') }}</h2>
        <p>{{ t('gift.keep.text') }}</p>
        <span class="gift__seat" @focusin="lean = 'keep'"><RunicButton @click="choose('keep')">{{ t('gift.keep.button') }}</RunicButton></span>
      </div>
      <div class="gift__choice gift__choice--vaal">
        <h2 data-relief>{{ t('gift.vaal.title') }}</h2>
        <p>{{ t('gift.vaal.text') }}</p>
        <span class="gift__seat" @focusin="lean = 'vaal'"><RunicButton variant="danger" @click="choose('vaal')">{{ t('gift.vaal.button') }}</RunicButton></span>
      </div>
      <!-- A plate of iron riveted across the rift: what it says cannot be missed -->
      <p class="gift__oath" role="status">
        <RunicWear seed="gift-oath" :frame="false" :intensity=".5" />
        <RunicOrnament v-for="corner in (['tl', 'tr', 'bl', 'br'] as const)" :key="corner" :position="corner" :seed="`gift-oath-${corner}`" class="gift__corner" :class="`gift__corner--${corner}`" />
        <strong>{{ failed ? t('gift.failed.title') : t('gift.final.title') }}</strong>
        <em>{{ failed ? t('gift.failed.text') : t('gift.final.text') }}</em>
      </p>
    </template>

    <!-- The choice made, the plates bear the name of the event -->
    <div v-if="over && !tall" class="gift__carved" aria-hidden="true"><span v-for="word in shown.itemClass.split(' ')" :key="word" data-relief>{{ word }}</span></div>

    <footer v-if="over" class="gift__foot">
      <span class="gift__seat"><RunicButton size="lg" :variant="step === 'vaaled' ? 'danger' : 'primary'" @click="emit('close')">{{ t('gift.toVault') }}</RunicButton></span>
    </footer>
  </section>
</template>

<style scoped>
.gift { --title: clamp(1.95rem, calc(var(--unit) * .068), 5rem); --said: clamp(1.06rem, calc(var(--unit) * .0265), 1.9rem); --oath: max(58px, calc(var(--unit) * .098)); --card: min(calc(var(--unit, 50vw) * .56), 43vh); position: fixed; inset: 0; z-index: 950; overflow: hidden; color: #e9e2d2; background: #070605; font-family: "Crimson Text", Georgia, serif; text-align: center; isolation: isolate; outline: none; user-select: none; }
/* The walls without WebGL */
.gift__walls { position: absolute; inset: 0; z-index: -2; display: grid; grid-template-columns: 1fr 1fr; filter: brightness(.7); }
.gift__walls i { background: url("/images/event/wall-left.webp") left 70% / cover; }
.gift__walls i + i { background-image: url("/images/event/wall-right.webp"); transform: scaleX(-1); }
.gift--kept .gift__walls i + i { background-image: url("/images/event/wall-left.webp"); }
.gift--vaaled .gift__walls i:first-child { background-image: url("/images/event/wall-right.webp"); }
.gift__scene { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; opacity: 0; }
.gift__scene.is-live { opacity: 1; transition: opacity .5s ease; }

/* The titles: metal without WebGL, and only their place once the room draws them */
.gift:not(.gift--live) [data-relief] { color: #e9b45e; background: linear-gradient(180deg, #ffe7b3 0%, #e0a95c 48%, #8f5a22 100%); background-clip: text; -webkit-text-fill-color: transparent; filter: drop-shadow(0 2px 1px #000); }
.gift--vaaled:not(.gift--live) [data-relief], .gift:not(.gift--live) .gift__choice--vaal [data-relief] { background-image: linear-gradient(180deg, #ffb199 0%, #d8432b 48%, #6d100b 100%); }
.gift--live [data-relief] { color: transparent; }

.gift__head { position: absolute; top: 3.4vh; left: 50%; width: min(calc(var(--unit) * .80), 94vw); transform: translateX(-50%); }
.gift__head h1 { margin: 0; font: 700 var(--title)/1.12 Cinzel, Georgia, serif; letter-spacing: .035em; text-wrap: balance; }
.gift__fleuron { --orn-width: calc(var(--unit) * .24); --orn-metal: #d59a56; margin: calc(var(--title) * .10) auto 0; }
.gift--vaaled .gift__fleuron { --orn-metal: #c4553c; }
/* The words said in passing: the site's italic, in the warmth of their side */
.gift__under p, .gift__choice p { margin: 0; color: #ecd9b4; font: italic 400 var(--said)/1.2 "Crimson Text", Georgia, serif; text-shadow: 0 1px 0 #000, 0 1px 3px #000, 0 0 12px #000, 0 0 22px #000; text-wrap: balance; }
.gift__under { position: relative; }
.gift__under::before { position: absolute; inset: -30% 2% -45%; z-index: -1; background: radial-gradient(closest-side, rgba(4, 3, 2, .86), rgba(4, 3, 2, .62) 55%, transparent); content: ""; }
.gift__under p { margin-top: calc(var(--title) * .06); }
.gift__choice--vaal p, .gift--vaaled .gift__under p { color: #f3c4b2; }

/* The card, in the rift: gold on one side of it, blood on the other */
.gift__card { position: absolute; top: 53%; left: 50%; width: var(--card); aspect-ratio: 5 / 7; margin: calc(var(--card) * -.7) 0 0 calc(var(--card) * -.5); --card-width: 100%; --card-height: 100%; --card-border-radius: 12px; }
.gift__card::before { position: absolute; inset: 2%; z-index: -1; border-radius: 14px; box-shadow: calc(var(--card) * -.10) 0 calc(var(--card) * .20) rgba(255, 170, 70, .42), calc(var(--card) * .10) 0 calc(var(--card) * .20) rgba(230, 30, 14, .46); content: ""; transition: box-shadow .8s ease; }
.gift--to-keep .gift__card::before { box-shadow: calc(var(--card) * -.10) 0 calc(var(--card) * .28) rgba(255, 180, 80, .72), calc(var(--card) * .06) 0 calc(var(--card) * .12) rgba(230, 30, 14, .14); }
.gift--to-vaal .gift__card::before { box-shadow: calc(var(--card) * -.06) 0 calc(var(--card) * .12) rgba(255, 170, 70, .12), calc(var(--card) * .10) 0 calc(var(--card) * .28) rgba(255, 34, 16, .80); }
.gift--kept .gift__card::before { box-shadow: 0 0 calc(var(--card) * .30) rgba(255, 178, 78, .55); }
.gift--vaaled .gift__card::before { box-shadow: 0 0 calc(var(--card) * .32) rgba(240, 32, 16, .60); }
.gift__card :deep(.game-card__name) { font-size: calc(var(--card) * .066); }
.gift__card :deep(.game-card__class) { font-size: calc(var(--card) * .031); }
.gift--to-vaal .gift__card { animation: gift-shiver .16s linear infinite alternate; }
.gift__flash, .gift__pulse { position: absolute; inset: -30%; z-index: 5; border-radius: 50%; opacity: 0; pointer-events: none; }
.gift__flash { background: radial-gradient(circle, #ffe9dc 0 9%, rgba(255, 92, 54, .8) 26%, rgba(140, 10, 8, .35) 50%, transparent 68%); }
.gift__pulse { background: radial-gradient(circle, rgba(220, 26, 12, .75), rgba(120, 6, 6, .3) 40%, transparent 66%); }

/* The Vaal orb between the teeth, bare, as on the Altar */
.gift__orb { position: absolute; top: calc(var(--mouth) - var(--orb) / 2); right: calc(var(--axis) - var(--orb) / 2); z-index: 4; width: var(--orb); height: var(--orb); filter: drop-shadow(0 3px 5px rgba(0, 0, 0, .8)); transition: filter .6s ease; pointer-events: none; }
.gift__orb img { position: absolute; inset: -8%; width: 116%; max-width: none; height: 116%; object-fit: contain; }
.gift--to-vaal .gift__orb, .gift--vaaling .gift__orb { filter: brightness(1.25) drop-shadow(0 0 16px rgba(255, 50, 24, .8)); }

/* The words, cut in the plates under the heads */
.gift__choice { position: absolute; top: var(--plate-top); left: calc(var(--axis) - var(--plate-width) / 2); display: grid; align-content: center; justify-items: center; gap: calc(var(--unit) * .008); width: var(--plate-width); min-height: var(--plate-height); padding: 0 calc(var(--unit) * .03); box-sizing: border-box; transition: opacity .6s ease; }
.gift__choice--vaal { right: calc(var(--axis) - var(--plate-width) / 2); left: auto; }
.gift__choice h2 { margin: 0; font: 700 calc(var(--unit) * .054)/1.1 Cinzel, Georgia, serif; letter-spacing: .04em; }
/* The site's plates of metal (RunicButton), each in the slot the stone was cut for */
.gift__seat { display: inline-block; margin-top: calc(var(--unit) * .010); padding: 5px; border-radius: 7px; background: rgba(3, 2, 2, .88); box-shadow: inset 0 3px 7px #000, inset 0 0 0 1px rgba(0, 0, 0, .9), 0 1px 0 rgba(255, 224, 176, .20), 0 -1px 0 rgba(0, 0, 0, .8); transition: box-shadow .5s ease; }
.gift__seat :deep(.runic-button) { --b-h: max(44px, calc(var(--unit) * .062)); --b-px: calc(var(--unit) * .034); --b-fs: max(.8125rem, calc(var(--unit) * .0185)); }
.gift__choice--vaal, .gift--vaaled { --bronze-glow: #ff7a55; --ember: rgba(255, 44, 20, .75); --mat-rim-hover: #ff7a55; --mat-danger-face: linear-gradient(180deg, #a3301f 0%, #751b10 22%, #4d0e08 50%, #3b0906 54%, #641710 100%); --mat-danger-rim: rgba(240, 116, 88, .85); --mat-danger-text: #ffe0d4; }
.gift--to-keep .gift__choice--keep .gift__seat { box-shadow: inset 0 3px 7px #000, inset 0 0 0 1px rgba(0, 0, 0, .9), 0 1px 0 rgba(255, 224, 176, .3), 0 0 calc(var(--unit) * .045) rgba(255, 170, 70, .55); }
.gift--to-vaal .gift__choice--vaal .gift__seat { box-shadow: inset 0 3px 7px #000, inset 0 0 0 1px rgba(0, 0, 0, .9), 0 1px 0 rgba(255, 160, 130, .3), 0 0 calc(var(--unit) * .045) rgba(255, 40, 20, .65); }
.gift--to-keep .gift__choice--vaal, .gift--to-vaal .gift__choice--keep { opacity: .62; }
.gift--vaaling :is(.gift__choice, .gift__head, .gift__oath) { opacity: 0; transition: opacity .35s ease; pointer-events: none; }

.gift__carved span { position: absolute; top: var(--plate-top); left: calc(var(--axis) - var(--plate-width) / 2); display: grid; place-items: center; width: var(--plate-width); height: var(--plate-height); font: 700 calc(var(--unit) * .092)/1 Cinzel, Georgia, serif; letter-spacing: .10em; text-indent: .10em; }
.gift__carved span + span { right: calc(var(--axis) - var(--plate-width) / 2); left: auto; }

.gift__foot { position: absolute; bottom: 3vh; left: 50%; transform: translateX(-50%); }

/* The plate across the rift */
.gift__oath { position: absolute; bottom: calc((50% - 3vh - var(--card) * .7) / 2 - var(--oath) / 2); left: 50%; z-index: 2; display: grid; align-content: center; justify-items: center; gap: .1em; box-sizing: border-box; min-width: calc(var(--unit) * .50); height: var(--oath); margin: 0; padding: 0 calc(var(--unit) * .062); transform: translateX(-50%); border: 1px solid #050404; border-radius: 5px; background: radial-gradient(ellipse 60% 130% at 50% 0%, rgba(214, 140, 66, .20), transparent 72%), linear-gradient(180deg, #2a2621 0%, #191613 48%, #100e0c 100%); box-shadow: inset 0 0 0 1px rgba(176, 124, 70, .85), inset 0 2px 0 rgba(255, 236, 212, .16), inset 0 -2px 0 rgba(0, 0, 0, .7), 0 3px 0 rgba(0, 0, 0, .6), 0 12px 26px -6px #000, -26px 0 46px -20px rgba(255, 170, 70, .75), 26px 0 46px -20px rgba(255, 40, 20, .85); isolation: isolate; }
.gift__oath::before { position: absolute; inset: 0; z-index: -1; border-radius: inherit; background: var(--mat-texture) 0 0 / 256px; mix-blend-mode: overlay; opacity: .5; content: ""; }
.gift__oath :is(strong, em) { position: relative; z-index: 1; }
.gift__oath strong { color: #f0c98a; font: 700 calc(var(--said) * 1.02)/1.2 Cinzel, Georgia, serif; letter-spacing: .14em; text-transform: uppercase; text-shadow: 0 1px 0 #000, 0 0 14px rgba(240, 176, 106, .35); white-space: nowrap; }
.gift__oath em { color: #e6dac4; font: italic 400 calc(var(--said) * 1.02)/1.15 "Crimson Text", Georgia, serif; text-shadow: 0 1px 0 #000; white-space: nowrap; }
.gift__corner { position: absolute; --orn-size: calc(var(--oath) * .46); --orn-metal: #c98a4a; pointer-events: none; }
.gift__corner--tl { top: 3px; left: 3px; }
.gift__corner--tr { top: 3px; right: 3px; }
.gift__corner--bl { bottom: 3px; left: 3px; }
.gift__corner--br { right: 3px; bottom: 3px; }

.gift--kept, .gift--vaaled { --card: min(calc(var(--unit, 50vw) * .60), 47vh); }

@keyframes gift-shiver { from { transform: translate(-.7px, .4px) rotate(-.15deg); } to { transform: translate(.7px, -.4px) rotate(.15deg); } }

/* Upright (a phone): the card above, both heads under it, each with its words */
.gift--tall { --head: calc(2dvh + var(--title) * 1.12 + var(--oath) + 26px); --room: calc(var(--plate-top) - var(--unit) * .66 - var(--head)); --card: min(56vw, calc(var(--room) / 1.4)); }
.gift--tall .gift__head { top: 2dvh; width: 94vw; }
.gift--tall .gift__oath { top: calc(2dvh + var(--title) * 1.12 + 8px); bottom: auto; }
.gift--small { --oath: 38px; --said: 1.06rem; }
.gift--small .gift__oath { display: flex; align-items: center; justify-content: center; gap: .5em; min-width: 0; padding: 0 22px; }
.gift--small .gift__oath strong { font-size: .84rem; letter-spacing: .08em; }
.gift--tall .gift__card { top: calc(var(--head) + var(--card) * .7 + (var(--room) - var(--card) * 1.4) * .4); }
.gift--small .gift__choice { display: block; justify-items: stretch; padding: 0 calc(var(--unit) * .012); }
.gift--small .gift__choice h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.gift--small .gift__choice p { display: grid; align-content: center; height: var(--plate-height); font-size: calc(var(--unit) * .050); line-height: 1.14; }
.gift--small .gift__choice .gift__seat { display: block; margin: 7px 0 0; padding: 4px; }
.gift--small .gift__choice :deep(.runic-button) { --b-h: 48px; --b-px: 2px; --b-fs: calc(var(--unit) * .0375); width: 100%; letter-spacing: .02em; }
.gift--small .gift__choice :deep(.runic-button__rune) { display: none; }
.gift--tall.gift--kept, .gift--tall.gift--vaaled { --card: min(74vw, 50vh); }
.gift--tall:is(.gift--kept, .gift--vaaled) .gift__card { top: 46%; }
.gift--low { --said: 1rem; --oath: 40px; --title: 1.6rem; }
.gift--low .gift__fleuron { display: none; }
.gift--low .gift__head { top: 1.5vh; }
.gift--low .gift__choice { --plate-width: max(196px, calc(var(--unit) * .57)); top: auto; bottom: 6px; min-height: 0; padding: 0; gap: 2px; }
.gift--low .gift__choice h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.gift--low .gift__seat { margin-top: 2px; }
.gift--low .gift__seat :deep(.runic-button) { --b-px: 12px; --b-fs: .75rem; letter-spacing: .03em; }
.gift--low .gift__seat :deep(.runic-button__rune) { display: none; }
.gift--low .gift__card { top: 51%; }
.gift--low .gift__oath { bottom: 6px; gap: 0; min-width: 0; padding: 0 14px; }
.gift--low .gift__oath strong { font-size: .7rem; letter-spacing: .04em; }
.gift--low .gift__oath em { font-size: .9rem; }
.gift--low:is(.gift--kept, .gift--vaaled) .gift__card { --card: 34vh; top: 49%; }
.gift--low .gift__foot { bottom: 6px; }
@media (prefers-reduced-motion: reduce) { .gift__card { animation: none !important; } }
</style>
