<script setup lang="ts">
// The detail of the seal: level, gauge, effect on boosters, next step, and what to do about it.
import type { NoBallsStatus } from '~/types/noBalls'
import NoBallsGauge from '~/components/noBalls/NoBallsGauge.vue'
import { boosterFoil, fullGaugeLines, levelName, nextStep, percent, shownPoints } from '~/utils/noBalls'

const props = defineProps<{ status: NoBallsStatus, ritual?: { before: number, after: number } | null, onAltar?: boolean }>()
const emit = defineEmits<{ close: [] }>()

const foil = computed(() => boosterFoil(props.status))
const full = computed(() => props.status.started && props.status.open && props.status.nextThreshold === null)
const troll = fullGaugeLines[Math.floor(Math.random() * fullGaugeLines.length)]
const rate = computed(() => props.status.pointsPerHour === 1 ? 'd’un point par heure' : `de ${props.status.pointsPerHour} points par heure`)
const text = computed(() => {
  if (!props.status.started) return `La jauge démarre à ton premier booster. Ensuite, elle monte ${rate.value}, et chaque Vaal posée à l’Autel en retire ${props.status.vaalDebit}. Plus elle monte, moins tes boosters donnent de foils.`
  if (!props.status.open) return 'L’Autel est fermé : la jauge est en pause, et aucun malus ne touche tes boosters. Elle reprend à la réouverture, là où elle s’était arrêtée.'
  if (props.ritual) {
    const drop = shownPoints(props.ritual.before) - shownPoints(props.ritual.after)
    return drop > 0 ? `Le rituel a retiré ${drop} point${drop > 1 ? 's' : ''}. Même détruite, ton offrande compte.`
      : 'Ta jauge était déjà à zéro : le rituel n’avait rien à retirer.'
  }
  if (full.value) return `${troll} Une Vaal à l’Autel en retire ${props.status.vaalDebit}, même si la carte est détruite.`
  return `La jauge monte ${rate.value}. Risque une carte à l’Autel pour en retirer ${props.status.vaalDebit}, même si elle est détruite.`
})
</script>

<template>
  <div class="nb-detail" role="dialog" aria-labelledby="nb-detail-title">
    <header class="nb-detail__head">
      <span class="nb-detail__gem" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M12 2 19 10 12 22 5 10Z" /><path d="M12 2v20M5 10h14" /></svg>
      </span>
      <div>
        <p class="nb-detail__eyebrow">Effet de saison</p>
        <h2 id="nb-detail-title" class="nb-detail__title">Vaal or No Balls</h2>
      </div>
      <button type="button" class="nb-detail__close" aria-label="Fermer le détail" @click="emit('close')">×</button>
    </header>

    <div class="nb-detail__level">
      <strong>{{ status.started ? levelName(status.level) : 'En attente' }}</strong>
      <span><b>{{ shownPoints(status.points) }}</b> / 100</span>
    </div>
    <NoBallsGauge :points="status.points" :thresholds="status.thresholds" scale :paused="!status.open || !status.started" />

    <dl class="nb-detail__facts">
      <div>
        <dt>Foil d’un booster T2</dt>
        <dd v-if="!status.started || !status.open || !foil.reduced">{{ percent(foil.base) }}</dd>
        <dd v-else>{{ percent(foil.base) }} → {{ percent(foil.now) }}</dd>
      </div>
      <div>
        <dt>Prochain palier</dt>
        <dd>{{ status.started ? nextStep(status) : 'Au premier booster' }}</dd>
      </div>
    </dl>

    <p class="nb-detail__text">{{ text }}</p>

    <button v-if="ritual || onAltar" type="button" class="nb-detail__cta" @click="emit('close')">
      {{ onAltar ? 'Revenir à l’Autel' : 'Revenir au Coffre' }} <span aria-hidden="true">⟶</span>
    </button>
    <NuxtLink v-else-if="status.open" to="/altar" class="nb-detail__cta">
      Choisir une offrande <span aria-hidden="true">⟶</span>
    </NuxtLink>
  </div>
</template>

<style scoped>
.nb-detail {
  display: grid; gap: 14px; width: min(392px, 100%); padding: 22px 24px 20px;
  color: #d9c9b2; background: linear-gradient(180deg, #221a15, #17120f); border: 1px solid #6e5134; border-radius: 4px;
  box-shadow: 0 0 0 1px #0c0907, 0 18px 40px rgba(0, 0, 0, .6);
}
.nb-detail__head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 14px; align-items: center; }
.nb-detail__gem {
  display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%;
  background: radial-gradient(circle, #3a1f17, #1a110d); border: 1px solid #7a5638;
}
.nb-detail__gem svg { width: 22px; height: 22px; fill: #c4644a; stroke: #f0b394; stroke-width: .8; stroke-linejoin: round; }
.nb-detail__eyebrow { margin: 0; color: #c48a5a; font: 600 .7rem/1 "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.nb-detail__title { margin: 4px 0 0; color: #f1e2cc; font: 700 clamp(1.1rem, 5.2vw, 1.45rem)/1.1 "Cinzel", serif; white-space: nowrap; }
.nb-detail__close {
  align-self: start; width: 28px; height: 28px; color: #c9b39a; background: none; border: 0; font-size: 1.3rem; cursor: pointer;
}
.nb-detail__level { display: flex; justify-content: space-between; align-items: baseline; padding-top: 4px; }
.nb-detail__level strong { color: #f1e2cc; font: 600 1rem/1 "Cinzel", serif; }
.nb-detail__level span { color: #b8a68e; font-size: .85rem; }
.nb-detail__level b { color: #f1e2cc; font-size: 1.05rem; }
.nb-detail__facts { display: grid; gap: 8px; margin: 0; padding: 14px 0; border-block: 1px solid #3d2e22; }
.nb-detail__facts div { display: flex; justify-content: space-between; gap: 12px; }
.nb-detail__facts dt { color: #d9c9b2; }
.nb-detail__facts dd { margin: 0; color: #f1e2cc; font-weight: 700; text-align: right; }
.nb-detail__text { margin: 0; color: #cdbca5; font-size: .92rem; line-height: 1.5; }
.nb-detail__cta {
  display: flex; justify-content: space-between; align-items: center; padding: 6px 0 0;
  color: #e0a46c; background: none; border: 0; font: 700 .86rem/1 "Cinzel", serif; letter-spacing: .06em;
  text-transform: uppercase; text-decoration: none; cursor: pointer;
}
.nb-detail__cta:hover { color: #ffc690; }
</style>
