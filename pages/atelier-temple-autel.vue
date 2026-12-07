<script setup lang="ts">
// Development prototype of the Altar room of the Temple, for the design document
// (design/temple-autel.design). Left: you (your offering; for the streamer, his Vaal orbs too).
// Centre: the Altar. Right: the assembly, every participant and their card, small.
// Proposal B: the participants are small Altars orbiting the main one (TempleSatellites).
// ?proposition=a|b  ?vue=joueur|streamer  ?etat=ouvert|ferme  ?inspecter=<index>  ?ouvrir=<index>
// ?n=<participants>  ?arrivee=1 (a newcomer joins after four seconds)
import LegacyAltar from '~/components/altar/LegacyAltar.vue'
import TempleAssembly, { type AssemblyEntry } from '~/components/temple/TempleAssembly.vue'
import TempleSatellites from '~/components/temple/TempleSatellites.vue'
import { cardByUid, seasonCards } from '~/utils/staticCardCatalog'
import { templeStatusLabels } from '~/utils/templeOutcomes'
import type { Card } from '~/types/card'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Le Temple · salle de l’Autel · atelier' })

const route = useRoute()
const host = computed(() => route.query.vue === 'streamer')
const status = computed(() => route.query.etat === 'ferme' ? 'closed' as const : 'open' as const)
const inspect = computed(() => route.query.inspecter === undefined ? undefined : Number(route.query.inspecter))
const reveal = computed(() => route.query.ouvrir === undefined ? undefined : Number(route.query.ouvrir))
const orbit = computed(() => route.query.proposition === 'b')
const count = computed(() => Number(route.query.n ?? 17))
const newcomer = ref(false)
onMounted(() => {
  if (route.query.arrivee) setTimeout(() => { newcomer.value = true }, 4000)
  ;(window as { __templeArrive?: () => void }).__templeArrive = () => { newcomer.value = true }
})

const samples = [1214720421, 632870568, 1843623271].flatMap(uid => {
  const card = cardByUid.get(uid)
  return card ? [{ ...card, foil: false }, { ...card, uid: uid + .5, foil: true }] : []
})
const mine = samples[host.value ? 2 : 0]!

const logins = ['Kerzhal', 'mamie_vaal', 'Zéphyr_TV', 'ExileDuDimanche', 'krokmou', 'NoBallsNoGlory', 'Sirus_en_short', 'la_carotte',
  'Tukohama_fan', 'Brumeuse', 'dose_quotidienne', 'Oriath77', 'petit_kalguur', 'VaalOuPas', 'Izaro_le_vrai', 'Frost', 'Navali_mood']
const more = ['Oshabi_jr', 'tisane_de_kitava', 'Doryani42', 'Hinekora', 'le_vrai_Zana', 'Atziri_fanclub', 'Einhar_ok', 'baran_bleu', 'Veritania', 'drox_drox',
  'Kirac_sur', 'Jun_Ortoi', 'Niko_le_mineur', 'Alva_V', 'Sister_Cassia', 'Tujen_deal', 'Rog_le_forgeron', 'Gwennen_bet', 'Dannig', 'Kalguur_77',
  'Maven_watch', 'Uber_Elder', 'Shaper_doux', 'Cortex_run', 'Chayula_tv', 'Esh_blitz', 'Tul_froid', 'Xoph_feu', 'Uul_netol']
const pool = seasonCards.filter((card: Card) => card.gameData?.img).slice(0, 80)
const entries = computed<AssemblyEntry[]>(() => [...logins, ...more].slice(0, count.value + (newcomer.value ? 1 : 0)).map((login, index) => {
  const card = pool[(index * 7 + 3) % pool.length]
  if (!host.value && index === 4) return { login, card: mine, foil: false, mine: true }
  return { login, card, foil: index % 5 === 2, fresh: status.value === 'open' && index === logins.length - 1 }
}))

const statusLine = computed(() => status.value === 'open'
  ? (host.value ? 'Ouverte à 21 h 04 · le lien est dans le chat' : 'Ouverte à 21 h 04 · le streamer ferme quand il veut')
  : (host.value ? 'Fermée à 21 h 19 · tes orbes s’éveillent : glisse-en une sur ta carte' : 'Fermée à 21 h 19 · plus personne ne peut entrer'))
const hint = computed(() => host.value
  ? 'Ferme les portes quand tu as assez attendu, puis glisse une orbe sur ta carte : toutes les cartes posées subiront son sort.'
  : status.value === 'open'
    ? 'Ta carte est dans le Temple. Tu peux en changer ou la retirer tant que les portes sont ouvertes.'
    : 'Les portes sont fermées : ta carte est scellée sur l’Autel. Elle attend la Vaal du streamer.')
</script>

<template>
  <div class="temple-room" :class="[host ? 'temple-room--host' : 'temple-room--guest', orbit ? 'temple-room--orbit' : 'temple-room--column']">
    <LegacyAltar season-practice carved-socket header-title="Le Temple"
      header-subtitle="Pose ta carte sur l’Autel du streamer. Ce que subit la sienne, la tienne le subira."
      :offering-hint="hint" :season-cards="samples" :season-catalogue="seasonCards"
      :season-live="host" :season-balance="9" :season-hide-orbs="!host"
      :season-orbs-locked="status !== 'closed'" :season-locked="!host && status !== 'open'"
      :season-initial="{ uid: mine.uid, foil: Boolean(mine.foil) }">
      <template #banner>
        <div class="temple-room__bar">
          <h1 class="temple-room__title">Le Temple</h1>
          <span class="temple-room__chip" :class="`temple-room__chip--${status}`">{{ templeStatusLabels[status] }}</span>
          <p>{{ statusLine }}</p>
          <span class="temple-room__spacer" />
          <RunicButton size="sm" variant="secondary">Copier le lien</RunicButton>
          <template v-if="host">
            <RunicButton v-if="status === 'open'" size="sm">Fermer les portes</RunicButton>
            <RunicButton size="sm" variant="secondary">Annuler la session</RunicButton>
          </template>
        </div>
      </template>
      <template v-if="!orbit" #side>
        <TempleAssembly :entries="entries" :status="status" :inspect="inspect" />
      </template>
      <template v-if="orbit" #altar-note>
        <!-- The viewer's own card is on the main Altar; the satellites are the others. -->
        <TempleSatellites :entries="entries.filter(entry => !entry.mine)" :status="status" :inspect="inspect" :reveal="reveal" />
      </template>
    </LegacyAltar>
  </div>
</template>

<style>
/* Left: you. Centre: the Altar. Right: the assembly. The streamer's orbs sit under his offering. */
@media (min-width: 1280px) {
  /* Proposal B: no right column; the Altar and its satellites take all the room. */
  .temple-room--orbit .altar-workbench { grid-template-columns: 300px minmax(0, 1fr) 0 !important; column-gap: 1rem; }
  .temple-room--orbit .altar-workbench > .altar-area { height: max(640px, calc(100vh - 215px)); min-height: 0; position: relative; top: 0; align-self: start; }
  .temple-room--orbit .altar-platform { z-index: 60; }
  /* The streamer's column: his offering, then his orbs, all on screen. */
  .temple-room--host .altar-offering__hint, .temple-room--host .vaal-header__subtitle, .temple-room--host .vaal-info-link { display: none; }
  .temple-room--host .altar-offering { margin-bottom: 1rem; }
  .temple-room--host.temple-room--orbit .altar-workbench .vaal-orbs-physics-container { height: 200px; min-height: 200px; }
  .temple-room .altar-workbench { grid-template-columns: 300px minmax(0, 1fr) 390px; grid-template-areas: "offering altar assembly"; }
  .temple-room--host .altar-workbench {
    grid-template-rows: auto auto 1fr;
    grid-template-areas: "offering altar assembly" "orbs-head altar assembly" "orbs altar assembly";
    row-gap: 0;
  }
  .temple-room .altar-workbench .vaal-orbs-section { display: contents; }
  .temple-room .altar-workbench .assembly { grid-area: assembly; position: sticky; top: 114px; }
  .temple-room--host .altar-offering { position: static; margin-bottom: 1.5rem; }
  .temple-room--host .vaal-header-wrapper { grid-area: orbs-head; }
  .temple-room--host .vaal-orbs-box { grid-area: orbs; align-self: start; }
  .temple-room--host .altar-workbench .vaal-orbs-physics-container { height: 220px; min-height: 220px; }
  .temple-room--host .altar-workbench > .altar-area { grid-row: 1 / span 3; }
}
.temple-room .altar-page { gap: 1.2rem; }
/* One line instead of the big header: the room has to fit on one screen, on stream too. */
.temple-room .altar-selector-section, .temple-room .altar-chronicle { display: none; }
.temple-room .altar-offering a[href="/auth/twitch/start"] { display: none; }
.temple-room__title { margin: 0 8px 0 0; color: #ede0c4; font: 700 1.6rem/1 "Cinzel", Georgia, serif; letter-spacing: .12em; text-transform: uppercase; }
.temple-room__bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-start; padding: 6px 0 2px; gap: 10px 18px; width: min(1360px, 100% - 32px); margin: 0 auto; }
.temple-room__spacer { flex: 1; }
.temple-room__bar p { margin: 0; color: #c9baa1; font: italic 1.05rem/1.3 "Crimson Text", Georgia, serif; }
.temple-room__chip {
  display: inline-flex; align-items: center; gap: 8px; padding: 4px 14px; border: 1px solid; border-radius: 999px;
  font: 700 .74rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .1em; text-transform: uppercase;
}
.temple-room__chip::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.temple-room__chip--open { color: #c7e09a; background: #16200f; border-color: #6f8f3f; }
.temple-room__chip--closed { color: #f2b98f; background: #241510; border-color: #9a5a35; }
.temple-room__call {
  width: min(760px, 100% - 32px); margin: 8px auto 0; padding: 8px 16px; text-align: center; color: #f2d5ae;
  background: #261b12; border: 1px solid #775735; border-radius: 4px; font: italic 1.05rem/1.3 "Crimson Text", Georgia, serif;
}
</style>
