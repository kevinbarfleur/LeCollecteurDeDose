<script setup lang="ts">
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
// Vaal Priest, on the Altar: the Vaal has just destroyed one of the player's cards, and the spiral
// holds it a moment. Two answers: let it go (the destruction is final), or save it for a price;
// it then comes back onto the Altar, and it alone may go under the Vaal until it has.
const props = defineProps<{
  name: string
  foil: boolean
  cost: number
  orbs: number
  expiresAt: string
  busy?: boolean
  error?: string
}>()
const emit = defineEmits<{ save: [], release: [] }>()

const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => { clock = setInterval(() => { now.value = Date.now() }, 1000) })
onBeforeUnmount(() => clearInterval(clock))
const left = computed(() => Math.max(0, Date.parse(props.expiresAt) - now.value))
const timer = computed(() => `${Math.floor(left.value / 60000)}:${String(Math.floor(left.value / 1000) % 60).padStart(2, '0')}`)
// The price, and one orb still owed to the Vaal the card goes back under.
const affordable = computed(() => props.orbs >= props.cost + 1)
</script>

<template>
  <Teleport to="body">
    <div class="spiral" role="dialog" aria-modal="true" aria-labelledby="spiral-title">
      <div class="spiral__veil" />
      <RunicBox padding="lg" class="spiral__card">
        <header class="spiral__head">
          <AscendancyEmblem id="vaal_priest" :size="84" class="spiral__emblem" />
          <p class="spiral__eyebrow">La spirale du Vaal Priest</p>
          <h2 id="spiral-title" class="spiral__name">{{ name }}<span v-if="foil"> · foil</span></h2>
          <p class="spiral__epithet">vient d’être détruite… mais la spirale la retient encore.</p>
        </header>
        <RunicDivider variant="accent" />
        <p class="spiral__text">Sauve-la : elle revient sur l’Autel et retourne sous la Vaal. D’ici là, elle sera la seule carte que tu pourras vaaler, même si tu quittes la page. Si la Vaal la détruit encore, la spirale te la proposera de nouveau.</p>

        <dl class="spiral__ledger">
          <div class="spiral__entry">
            <dt>Prix</dt>
            <dd><i class="spiral__gem" aria-hidden="true" /><b>{{ cost }} orbes</b><small>et une orbe pour la nouvelle Vaal · il t’en reste {{ orbs }}</small></dd>
          </div>
          <div class="spiral__entry">
            <dt>Sursis</dt>
            <dd><b class="spiral__timer" :class="{ 'is-urgent': left < 60000 }">{{ timer }}</b><small>ensuite, la destruction est définitive</small></dd>
          </div>
        </dl>

        <p v-if="error" class="spiral__error" role="alert">{{ error }}</p>
        <p v-else-if="!affordable" class="spiral__error">Il te faut {{ cost + 1 }} orbes pour la sauver.</p>
        <div class="spiral__actions">
          <RunicButton variant="secondary" :disabled="busy" @click="emit('release')">La laisser partir</RunicButton>
          <RunicButton :disabled="busy || !affordable || left === 0" @click="emit('save')">{{ busy ? 'La spirale tourne…' : `La sauver · ${cost} orbes` }}</RunicButton>
        </div>
      </RunicBox>
    </div>
  </Teleport>
</template>

<style scoped>
.spiral { position: fixed; inset: 0; z-index: 1200; display: grid; place-items: center; padding: 20px; font-family: "Crimson Text", Georgia, serif; }
.spiral__veil { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 40%, rgba(40, 6, 5, .55), rgba(4, 2, 2, .9)); backdrop-filter: blur(3px); animation: spiral-fade .4s ease both; }
.spiral__card { width: min(560px, 100%) !important; animation: spiral-rise .55s cubic-bezier(.2, .8, .2, 1) both; }
.spiral__card :deep(.runic-box__content) { display: grid; justify-items: center; text-align: center; }
.spiral__emblem { margin-bottom: 10px; filter: drop-shadow(0 0 22px rgba(196, 71, 58, .45)); }
.spiral__head { display: grid; justify-items: center; gap: 2px; }
.spiral__eyebrow { margin: 0; color: #e0806a; font: 700 .72rem/1 "Cinzel", serif; letter-spacing: .24em; text-transform: uppercase; }
.spiral__name { margin: 10px 0 0; color: #f6e8d2; font: 700 clamp(1.5rem, 4vw, 2rem)/1.15 "Cinzel", serif; letter-spacing: .04em; text-shadow: 0 0 22px rgba(196, 71, 58, .45), 0 2px 4px #000; }
.spiral__name span { color: #f0cf9a; font-size: .7em; }
.spiral__epithet { margin: 6px 0 0; color: #c9a898; font: italic 1.1rem/1.3 "Crimson Text", Georgia, serif; }
.spiral__card :deep(.runic-divider) { width: 72%; margin: 18px auto 16px; }
.spiral__text { margin: 0; max-width: 44ch; color: #e6d6bf; font: 1.08rem/1.5 "Crimson Text", Georgia, serif; }
.spiral__ledger { display: grid; width: 100%; margin: 22px 0 22px; padding: 0; border-top: 1px solid rgba(120, 90, 60, .25); }
.spiral__entry { display: grid; grid-template-columns: 96px 1fr; align-items: baseline; gap: 16px; padding: 12px 4px; border-bottom: 1px solid rgba(120, 90, 60, .25); text-align: left; }
.spiral__entry dt { color: #9a8670; font: 700 .68rem/1.6 "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.spiral__entry dd { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 0; }
.spiral__entry b { color: #f1e2cc; font: 700 1rem/1.3 "Cinzel", serif; letter-spacing: .03em; }
.spiral__entry small { color: #a8977f; font: italic .98rem/1.3 "Crimson Text", Georgia, serif; }
.spiral__timer { font-variant-numeric: tabular-nums; }
.spiral__timer.is-urgent { color: #ff8c70 !important; animation: spiral-pulse 1s ease-in-out infinite; }
.spiral__gem { width: 10px; height: 10px; transform: rotate(45deg); background: radial-gradient(circle at 35% 35%, #ff8a6a, #a0141a 60%, #3a0608); box-shadow: 0 0 10px rgba(255, 60, 40, .6); }
.spiral__error { margin: 0 0 14px; color: #f0b4a2; font: italic 1rem/1.3 "Crimson Text", Georgia, serif; }
.spiral__actions { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; width: 100%; }
.spiral__actions :deep(.runic-button) { width: 100%; justify-content: center; }
@keyframes spiral-fade { from { opacity: 0; } }
@keyframes spiral-rise { from { opacity: 0; transform: translateY(14px) scale(.97); } }
@keyframes spiral-pulse { 50% { opacity: .55; } }
@media (max-width: 480px) { .spiral__entry { grid-template-columns: 1fr; gap: 2px; } .spiral__actions { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .spiral__card, .spiral__veil { animation: none; } .spiral__timer.is-urgent { animation: none; } }
</style>
