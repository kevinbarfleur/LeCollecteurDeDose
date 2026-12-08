<script setup lang="ts">
// Development prototype of the Altar room of the Temple, for the design document
// (design/temple-autel.design). Left: you (your offering; for the streamer, his Vaal orbs too).
// Centre: the Altar. Right: the assembly, every participant and their card, small.
// Proposal B: the participants are small Altars orbiting the main one (TempleSatellites).
// ?proposition=a|b  ?vue=joueur|streamer  ?etat=ouvert|ferme  ?inspecter=<index>  ?ouvrir=<index>
// ?n=<participants>  ?foil=1 (every placed card foil)  ?arrivee=1 (a newcomer joins after four seconds)
// ?verdict=<outcome of the streamer> (closed doors, then the verdict after six seconds; also
// window.__templeVerdict('destroyed') at any time): the main Altar and every satellite play it.
import LegacyAltar from '~/components/altar/LegacyAltar.vue'
import TempleAssembly, { type AssemblyEntry } from '~/components/temple/TempleAssembly.vue'
import TempleSatellites from '~/components/temple/TempleSatellites.vue'
import { cardByUid, seasonCards } from '~/utils/staticCardCatalog'
import { templeStatusName } from '~/utils/templeOutcomes'
import '~/assets/css/temple-room.css'
import type { Card } from '~/types/card'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Le Temple · salle de l’Autel · atelier' })

const route = useRoute()
const { t } = useI18n()
const host = computed(() => route.query.vue === 'streamer')
const verdict = ref<string>()
const status = computed(() => verdict.value ? 'resolved' as const : route.query.etat === 'ferme' || route.query.verdict ? 'closed' as const : 'open' as const)
const altar = ref<InstanceType<typeof LegacyAltar>>()
/** What a placed card undergoes when the streamer's undergoes `outcome` (as collector.temple_outcome). */
function follow(outcome: string, foil: boolean) {
  if (outcome === 'foil' || outcome === 'synthesised') return foil ? 'synthesised' : 'foil'
  if (outcome === 'lose_foil') return foil ? 'lose_foil' : 'nothing'
  return outcome
}
async function play(outcome: string) {
  verdict.value = outcome
  await altar.value?.templePlay(outcome as never, outcome === 'transform' ? (() => {
    const card = pool[7]!
    return { uid: card.uid, id: card.id, name: card.name, tier: card.tier, game_data: card.gameData }
  })() : undefined)
}
const inspect = computed(() => route.query.inspecter === undefined ? undefined : Number(route.query.inspecter))
const reveal = computed(() => route.query.ouvrir === undefined ? undefined : Number(route.query.ouvrir))
const orbit = computed(() => route.query.proposition === 'b')
const count = computed(() => Number(route.query.n ?? 17))
const newcomer = ref(false)
onMounted(() => {
  if (route.query.arrivee) setTimeout(() => { newcomer.value = true }, 4000)
  ;(window as { __templeArrive?: () => void }).__templeArrive = () => { newcomer.value = true }
  ;(window as { __templeVerdict?: (outcome: string) => void }).__templeVerdict = outcome => void play(outcome)
  if (route.query.verdict) setTimeout(() => play(String(route.query.verdict)), 6000)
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
  const foil = route.query.foil === '1' || index % 5 === 2
  const outcome = verdict.value ? follow(verdict.value, foil) : undefined
  const result = outcome === 'transform' ? pool[(index * 11 + 5) % pool.length] : undefined
  if (!host.value && index === 4) return { login, card: mine, foil: false, mine: true, outcome }
  return { login, card, foil, outcome, result, fresh: status.value === 'open' && index === logins.length - 1 }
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
  <div :class="orbit ? ['temple-room', host ? 'temple-room--host' : 'temple-room--guest'] : ['temple-room-a', host ? 'temple-room-a--host' : '']">
    <LegacyAltar ref="altar" season-practice carved-socket :seal3d="route.query.relief !== '2d'" header-title="Le Temple"
      header-subtitle="Pose ta carte sur l’Autel du streamer. Ce que subit la sienne, la tienne le subira."
      :offering-hint="hint" :season-cards="samples" :season-catalogue="seasonCards"
      :season-live="host" :season-balance="9" :season-hide-orbs="!host"
      :season-orbs-locked="status !== 'closed'" :season-locked="!host && status !== 'open'"
      :season-initial="{ uid: mine.uid, foil: Boolean(mine.foil) }">
      <template #banner>
        <div class="temple-room__bar">
          <h1 class="temple-room__title">Le Temple</h1>
          <span class="temple-room__chip" :class="`temple-room__chip--${status}`">{{ templeStatusName(t, status) }}</span>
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
        <TempleSatellites :entries="entries.filter(entry => !entry.mine)" :status="status" :inspect="inspect" :reveal="reveal"
          :host="host ? undefined : { login: 'LeCollecteurDeDose' }" />
      </template>
    </LegacyAltar>
  </div>
</template>

<style>
/* Proposal B is the real layout (assets/css/temple-room.css). Proposal A, kept for the mockup:
   left you, centre the Altar, right the assembly; the streamer's orbs under his offering. */
@media (min-width: 1280px) {
  .temple-room-a .altar-workbench { grid-template-columns: 300px minmax(0, 1fr) 390px; grid-template-areas: "offering altar assembly"; }
  .temple-room-a--host .altar-workbench {
    grid-template-rows: auto auto 1fr;
    grid-template-areas: "offering altar assembly" "orbs-head altar assembly" "orbs altar assembly";
    row-gap: 0;
  }
  .temple-room-a .altar-workbench .vaal-orbs-section { display: contents; }
  .temple-room-a .altar-workbench .assembly { grid-area: assembly; position: sticky; top: 114px; }
  .temple-room-a--host .altar-offering { position: static; margin-bottom: 1rem; }
  .temple-room-a--host .altar-offering__hint, .temple-room-a--host .vaal-header__subtitle, .temple-room-a--host .vaal-info-link { display: none; }
  .temple-room-a--host .vaal-header-wrapper { grid-area: orbs-head; }
  .temple-room-a--host .vaal-orbs-box { grid-area: orbs; align-self: start; }
  .temple-room-a--host .altar-workbench .vaal-orbs-physics-container { height: 220px; min-height: 220px; }
  .temple-room-a--host .altar-workbench > .altar-area { grid-row: 1 / span 3; }
}
.temple-room-a .altar-page { gap: 1.2rem; }
.temple-room-a .altar-selector-section, .temple-room-a .altar-chronicle { display: none; }
.temple-room-a .altar-offering a[href="/auth/twitch/start"] { display: none; }
</style>
