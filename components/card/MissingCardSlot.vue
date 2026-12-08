<script setup lang="ts">
// A card of the set the player does not own yet, in its place in the Coffre (the « Cartes
// manquantes » switch): an empty slot, not a card back. Its tier and its kind of item show; a click
// gives its hint, the card's flavour text. Only one hint is open at a time.
import type { Card } from '~/types/card'

const props = defineProps<{ card: Card }>()
const { t } = useI18n()

const openHint = useState<string | null>('missing-card-hint', () => null)
const key = computed(() => `${props.card.id}-${props.card.uid}`)
const open = computed(() => openHint.value === key.value)
const flavour = computed(() => props.card.flavourText?.trim())
const tier = computed(() => props.card.tier.toLowerCase())

const slot = ref<HTMLElement | null>(null)
const side = ref<'right' | 'left' | 'below'>('right')
const WIDTH = 260

function toggle() {
  if (open.value) {
    openHint.value = null
    return
  }
  const box = slot.value?.getBoundingClientRect()
  if (box) {
    side.value = box.right + WIDTH - 24 < window.innerWidth ? 'right' : box.left - WIDTH + 24 > 0 ? 'left' : 'below'
  }
  openHint.value = key.value
}

function onPointer(event: PointerEvent) {
  if (event.target instanceof Node && slot.value?.parentElement?.contains(event.target)) return
  if (open.value) openHint.value = null
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) openHint.value = null
}
watch(open, (value, _, onCleanup) => {
  if (!value || import.meta.server) return
  document.addEventListener('pointerdown', onPointer)
  document.addEventListener('keydown', onKey)
  onCleanup(() => {
    document.removeEventListener('pointerdown', onPointer)
    document.removeEventListener('keydown', onKey)
  })
})
onBeforeUnmount(() => { if (open.value) openHint.value = null })
</script>

<template>
  <div class="missing-card">
    <button
      ref="slot"
      type="button"
      class="missing-card__slot"
      :class="[`missing-card__slot--${tier}`, { 'is-open': open }]"
      :aria-expanded="open"
      :aria-label="t('collection.missing.slotLabel', { tier: card.tier, itemClass: card.itemClass })"
      @click="toggle"
    >
      <span class="missing-card__gem" aria-hidden="true" />
      <span class="missing-card__mark" aria-hidden="true">?</span>
      <span class="missing-card__tier" aria-hidden="true">{{ card.tier }}</span>
      <span class="missing-card__class" aria-hidden="true">{{ card.itemClass }}</span>
    </button>

    <Transition name="missing-hint">
      <div v-if="open" class="missing-card__hint" :class="`missing-card__hint--${side}`" role="note">
        <p class="missing-card__kicker">{{ t('collection.missing.kicker') }}</p>
        <p class="missing-card__line"><b :class="`missing-card__tier-name--${tier}`">{{ card.tier }}</b> · {{ card.itemClass }}</p>
        <p v-if="flavour" class="missing-card__flavour">« {{ flavour }} »</p>
        <p v-else class="missing-card__flavour missing-card__flavour--none">{{ t('collection.missing.noHint') }}</p>
        <p class="missing-card__fine">{{ t('collection.missing.drop') }}</p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.missing-card { position: relative; width: 100%; }
.missing-card:has(.is-open) { z-index: 40; }

.missing-card__slot {
  --tier-color: #8f877b;
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 2.5 / 3.5;
  padding: 0;
  border: 1px dashed rgba(120, 100, 80, 0.35);
  border-radius: var(--card-border-radius, 8px);
  background:
    radial-gradient(ellipse at 50% 40%, rgba(60, 50, 40, 0.25), transparent 70%),
    repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.012) 0 6px, transparent 6px 12px),
    #0b0a09;
  box-shadow: inset 0 0 24px rgba(0, 0, 0, 0.6);
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.missing-card__slot--t0 { --tier-color: #e0b65c; }
.missing-card__slot--t1 { --tier-color: #b89cff; }
.missing-card__slot--t2 { --tier-color: #7fb2e5; }
.missing-card__slot:hover { border-color: rgba(200, 160, 110, 0.55); }
.missing-card__slot:focus-visible { outline: 2px solid rgba(240, 176, 106, 0.8); outline-offset: 3px; }
.missing-card__slot.is-open {
  border-style: solid;
  border-color: rgba(240, 176, 106, 0.7);
  box-shadow: 0 0 0 1px rgba(240, 176, 106, 0.25), 0 0 28px rgba(201, 122, 58, 0.25), inset 0 0 24px rgba(0, 0, 0, 0.6);
}
.missing-card__gem { position: absolute; top: 7%; width: 12px; height: 12px; transform: rotate(45deg); background: var(--tier-color); opacity: 0.55; box-shadow: 0 0 8px var(--tier-color); }
.missing-card__mark { color: rgba(200, 180, 150, 0.16); font: 700 clamp(3rem, 9vw, 5rem) "Cinzel", serif; line-height: 1; }
.missing-card__tier { position: absolute; bottom: 15%; color: var(--tier-color); font: 700 0.8rem "Cinzel", serif; letter-spacing: 0.14em; opacity: 0.8; }
.missing-card__class { position: absolute; right: 8px; bottom: 6%; left: 8px; overflow: hidden; color: #7d7263; font: italic 0.95rem "Crimson Text", serif; text-overflow: ellipsis; white-space: nowrap; }

.missing-card__hint {
  position: absolute;
  top: 22%;
  z-index: 30;
  width: 250px;
  padding: 14px 16px;
  border: 1px solid rgba(201, 122, 58, 0.55);
  border-radius: 3px;
  background: linear-gradient(180deg, #1c1814, #100e0c);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.7);
  text-align: left;
}
.missing-card__hint--right { left: calc(100% - 24px); }
.missing-card__hint--left { right: calc(100% - 24px); }
.missing-card__hint--below { top: calc(100% - 30px); left: 50%; width: min(250px, 86vw); transform: translateX(-50%); }
.missing-card__kicker { margin: 0; color: #c97a3a; font: 700 0.68rem "Cinzel", serif; letter-spacing: 0.2em; text-transform: uppercase; }
.missing-card__line { margin: 6px 0 4px; color: #f1e2cc; font: 600 1rem "Cinzel", serif; }
.missing-card__tier-name--t0 { color: #e0b65c; }
.missing-card__tier-name--t1 { color: #b89cff; }
.missing-card__tier-name--t2 { color: #7fb2e5; }
.missing-card__tier-name--t3 { color: #a8a094; }
.missing-card__flavour { margin: 0; color: #d8c8ad; font: italic 1.02rem/1.3 "Crimson Text", serif; }
.missing-card__flavour--none { color: #a99a84; font-style: normal; }
.missing-card__fine { margin: 8px 0 0; color: #8f8270; font: italic 0.92rem "Crimson Text", serif; }

.missing-hint-enter-active, .missing-hint-leave-active { transition: opacity 0.16s ease; }
.missing-hint-enter-from, .missing-hint-leave-to { opacity: 0; }
</style>
