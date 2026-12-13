<script setup lang="ts">
// Working page: the chat's events made recognizable (December 13, 2026). ?scene=panneau (default): the
// Twitch tab of the panel of activity, each event with its sigil, the colour of its tone, its name, and
// its cards coloured by tier, from real summaries of production. ?scene=chat: the bot's lines in the
// Twitch chat, today's beside the proposed ones. Development only.
import { seasonCards } from '~/utils/staticCardCatalog'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Événements du chat · Atelier' })
const route = useRoute()
const scene = computed(() => String(route.query.scene ?? 'panneau'))

type Tone = 'bonus' | 'malus' | 'mixed'
type Effect = 'gain_orb' | 'lose_orb' | 'gift' | 'foil' | 'dull' | 'remove' | 'copy' | 'transfer' | 'swap' | 'atlas'
const SCENARIOS: Record<string, { title: string, tone: Tone, effect: Effect, sign: string }> = {
  blessing_rngesus: { title: 'Blessing of RNGesus', tone: 'bonus', effect: 'gain_orb', sign: '✨' },
  cartographer_gift: { title: "Cartographer's Gift", tone: 'bonus', effect: 'gift', sign: '🗺️' },
  einhar_approved: { title: 'Einhar Approved', tone: 'bonus', effect: 'foil', sign: '🐾' },
  heist_tax: { title: 'Heist Tax', tone: 'malus', effect: 'lose_orb', sign: '💸' },
  alch_misclick: { title: 'Alch & Go Misclick', tone: 'mixed', effect: 'swap', sign: '🧪' },
  atlas_influence: { title: 'Atlas Influence', tone: 'bonus', effect: 'atlas', sign: '🌐' },
  mirror_moment: { title: 'Mirror-tier Moment', tone: 'bonus', effect: 'copy', sign: '🪞' },
  trade_scam: { title: 'Trade Scam', tone: 'malus', effect: 'transfer', sign: '🤝' },
  chris_wilson: { title: "Chris Wilson's Vision", tone: 'malus', effect: 'dull', sign: '👁️' },
  sirus: { title: 'Sirus Voice Line', tone: 'malus', effect: 'remove', sign: '🌀' },
}
const events: Array<{ scenario: string, summary: string, ago: string }> = [
  { scenario: 'sirus', summary: '@les_doseurs perd Palm of the Dreamer (normal)', ago: 'il y a 4 min' },
  { scenario: 'chris_wilson', summary: '@quasssss · Lycosidae devient standard', ago: 'il y a 12 min' },
  { scenario: 'cartographer_gift', summary: '@shugotsr reçoit Wulfsbane', ago: 'il y a 19 min' },
  { scenario: 'blessing_rngesus', summary: '@shyhna gagne une orbe de Vaal', ago: 'il y a 26 min' },
  { scenario: 'einhar_approved', summary: '@hazu_sc · Byrnabas devient foil', ago: 'il y a 33 min' },
  { scenario: 'trade_scam', summary: 'Keeper of the Arc (normal) passe de @dolorki à @ixvpn26', ago: 'il y a 41 min' },
  { scenario: 'heist_tax', summary: '@seiknz perd une orbe de Vaal', ago: 'il y a 48 min' },
  { scenario: 'mirror_moment', summary: '@tarann_ reçoit une copie standard de The Vile Knight', ago: 'il y a 1 h' },
  { scenario: 'alch_misclick', summary: '@trimson · Ab Aeterno devient Tidebreaker (normal)', ago: 'il y a 1 h' },
  { scenario: 'atlas_influence', summary: '@masao_ours gagne un bonus foil sur sa prochaine Vaal d’une carte standard', ago: 'il y a 2 h' },
]

// The summary in pieces: the players, the cards (coloured by tier), the rest; « (normal) » is noise
const cards = [...seasonCards].sort((a, b) => b.name.length - a.name.length)
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const pattern = new RegExp(`(@[\\w]+)|(${cards.map(card => escape(card.name)).join('|')})`, 'g')
const tierOf = new Map(cards.map(card => [card.name, card.tier]))
function pieces(summary: string) {
  const text = summary.replace(/ \(normal\)/g, '').replace(/ \(foil\)/g, ' ✦')
  const out: Array<{ kind: 'text' | 'player' | 'card', text: string, tier?: string }> = []
  let last = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index! > last) out.push({ kind: 'text', text: text.slice(last, match.index) })
    out.push(match[1] ? { kind: 'player', text: match[1] } : { kind: 'card', text: match[2]!, tier: tierOf.get(match[2]!) })
    last = match.index! + match[0].length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  return out
}
const filter = ref<'all' | Tone>('all')
const shown = computed(() => events.filter(event => filter.value === 'all' || SCENARIOS[event.scenario]!.tone === filter.value))
const TONES: Record<Tone, string> = { bonus: 'Bonus', malus: 'Malus', mixed: 'Mixte' }

// The chat: today's lines beside the proposed ones
const chat: Array<{ before: string, after: string }> = [
  { before: 'Heist Tax · @seiknz perd une orbe de Vaal', after: '💸 Heist Tax · @seiknz se fait taxer une orbe de Vaal. Pas de reçu.' },
  { before: 'Einhar Approved · @hazu_sc · Byrnabas devient foil', after: '🐾 Einhar Approved · Byrnabas de @hazu_sc devient foil. « Ha ha ! You are captured ! »' },
  { before: 'Trade Scam · Keeper of the Arc (normal) passe de @dolorki à @ixvpn26', after: '🤝 Trade Scam · @ixvpn26 repart avec Keeper of the Arc de @dolorki. Toujours relire la fenêtre d’échange.' },
  { before: "Chris Wilson's Vision · @quasssss · Lycosidae devient standard", after: "👁️ Chris Wilson's Vision · @quasssss : Lycosidae redevient standard. Nerf prévu, nerf livré." },
  { before: 'Blessing of RNGesus · @shyhna gagne une orbe de Vaal', after: '✨ Blessing of RNGesus · +1 orbe de Vaal pour @shyhna. Va brick quelque chose avec.' },
  { before: 'Sirus Voice Line · @les_doseurs perd Palm of the Dreamer (normal)', after: '🌀 Sirus Voice Line · « Die. » Palm of the Dreamer de @les_doseurs part en fumée.' },
  { before: 'Alch & Go Misclick · @trimson · Ab Aeterno devient Tidebreaker (normal)', after: '🧪 Alch & Go Misclick · @trimson : Ab Aeterno devient Tidebreaker. Mauvais clic, bonne pioche ?' },
  { before: "Cartographer's Gift · @shugotsr reçoit Wulfsbane", after: "🗺️ Cartographer's Gift · Wulfsbane tombe dans le Coffre de @shugotsr. Loot gratuit, GG." },
]
const colours = ['#ff7f50', '#9acd32', '#1e90ff', '#daa520', '#ff69b4', '#00ced1']
const viewers = ['seiknz', 'hazu_sc', 'dolorki', 'quasssss', 'shyhna', 'trimson']
</script>

<template>
  <NuxtLayout>
    <div class="page-container lab">
      <!-- ===== The Twitch tab of the panel ===== -->
      <div v-if="scene === 'panneau'" class="lab__panel">
        <aside class="panel">
          <header class="panel__head">
            <p class="panel__kicker">● Saison Path of Exile 2</p>
            <h2 class="panel__title">Activité des joueurs</h2>
            <div class="panel__tabs"><span>Activité</span><span class="is-on">Twitch</span></div>
            <div class="panel__filters" role="radiogroup" aria-label="Ton">
              <button v-for="tone in (['all', 'bonus', 'malus', 'mixed'] as const)" :key="tone" type="button" class="chip" :class="[`chip--${tone}`, { 'is-on': filter === tone }]" @click="filter = tone">
                {{ tone === 'all' ? 'Tous' : TONES[tone] }}
              </button>
            </div>
          </header>
          <ol class="events">
            <li v-for="(event, index) in shown" :key="index" class="ev" :class="`ev--${SCENARIOS[event.scenario]!.tone}`">
              <span class="ev__sigil" aria-hidden="true">
                <svg viewBox="0 0 32 32">
                  <template v-if="SCENARIOS[event.scenario]!.effect === 'gain_orb'"><circle cx="16" cy="16" r="7.5" /><path d="M16 12.5v7M12.5 16h7" /></template>
                  <template v-else-if="SCENARIOS[event.scenario]!.effect === 'lose_orb'"><circle cx="16" cy="16" r="7.5" /><path d="M12.5 16h7M19 9.5l-2.5 4.5 2 2-2 4" /></template>
                  <template v-else-if="SCENARIOS[event.scenario]!.effect === 'gift'"><rect x="10.5" y="8" width="11" height="15" rx="1.5" /><path d="M16 11.5v7M13 15.5l3 3 3-3" /></template>
                  <template v-else-if="SCENARIOS[event.scenario]!.effect === 'foil'"><rect x="10.5" y="8" width="11" height="15" rx="1.5" /><path d="M16 11c.4 2.3 1.5 3.6 3.6 4-2.1.4-3.2 1.7-3.6 4-.4-2.3-1.5-3.6-3.6-4 2.1-.4 3.2-1.7 3.6-4z" /></template>
                  <template v-else-if="SCENARIOS[event.scenario]!.effect === 'dull'"><rect x="10.5" y="8" width="11" height="15" rx="1.5" /><path d="M16 11c.4 2.3 1.5 3.6 3.6 4-2.1.4-3.2 1.7-3.6 4-.4-2.3-1.5-3.6-3.6-4 2.1-.4 3.2-1.7 3.6-4zM9 24 23 7" /></template>
                  <template v-else-if="SCENARIOS[event.scenario]!.effect === 'remove'"><path d="M16 7c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2.2-4.8.2 1.6 1 2.6 2 3 .1-3.2-.5-5.6.8-8.2z" /></template>
                  <template v-else-if="SCENARIOS[event.scenario]!.effect === 'copy'"><rect x="8.5" y="10" width="10" height="13.5" rx="1.5" /><rect x="13.5" y="7.5" width="10" height="13.5" rx="1.5" /></template>
                  <template v-else-if="SCENARIOS[event.scenario]!.effect === 'transfer'"><rect x="7.5" y="9" width="9" height="13" rx="1.5" /><path d="M19 15.5h6.5M22.5 12.5l3 3-3 3" /></template>
                  <template v-else-if="SCENARIOS[event.scenario]!.effect === 'swap'"><path d="M10 12.5h11l-3-3M22 19.5H11l3 3" /></template>
                  <template v-else><circle cx="16" cy="16" r="8" /><path d="M8 16h16M16 8c-3 3.2-3 12.8 0 16M16 8c3 3.2 3 12.8 0 16" /></template>
                </svg>
              </span>
              <div class="ev__body">
                <header class="ev__head">
                  <b class="ev__title">{{ SCENARIOS[event.scenario]!.title }}</b>
                  <span class="ev__tone">{{ TONES[SCENARIOS[event.scenario]!.tone] }}</span>
                  <time class="ev__time">{{ event.ago }}</time>
                </header>
                <p class="ev__line">
                  <template v-for="(piece, p) in pieces(event.summary)" :key="p">
                    <b v-if="piece.kind === 'player'" class="ev__player">{{ piece.text }}</b>
                    <span v-else-if="piece.kind === 'card'" class="ev__card" :class="`is-${(piece.tier ?? 'T3').toLowerCase()}`">{{ piece.text }}</span>
                    <template v-else>{{ piece.text }}</template>
                  </template>
                </p>
              </div>
            </li>
          </ol>
        </aside>

        <aside class="panel panel--before">
          <p class="lab__note">Aujourd’hui</p>
          <ol class="before">
            <li v-for="(event, index) in events.slice(0, 6)" :key="index"><span>◆</span><div><p>{{ event.summary }}</p><small>{{ event.ago }}</small></div></li>
          </ol>
        </aside>
      </div>

      <!-- ===== The bot's lines in the Twitch chat ===== -->
      <div v-else class="lab__chat">
        <section v-for="side in (['before', 'after'] as const)" :key="side" class="chat">
          <p class="lab__note">{{ side === 'before' ? 'Aujourd’hui' : 'Proposé' }}</p>
          <div class="chat__frame">
            <header class="chat__head">Chat du stream</header>
            <ul class="chat__lines">
              <template v-for="(line, index) in chat" :key="index">
                <li class="chat__line"><b :style="{ color: colours[index % colours.length] }">{{ viewers[index % viewers.length] }}</b>: {{ ['gg', 'LUL', 'c’est quoi ce loot', 'vaal it', 'ez', 'KEKW'][index % 6] }}</li>
                <li class="chat__line chat__line--bot"><b class="chat__bot">LeCollecteur</b>: {{ side === 'before' ? line.before : line.after }}</li>
              </template>
            </ul>
          </div>
        </section>
      </div>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.lab { padding: 2rem 0 4rem; }
.lab__note { margin: 0 0 .6rem; color: #c9925a; font: 700 .7rem "Cinzel", serif; letter-spacing: .18em; text-transform: uppercase; }
.lab__panel { display: flex; gap: 3rem; align-items: flex-start; justify-content: center; }
.panel { width: 420px; background: linear-gradient(180deg, #1c1713, #120f0d); border: 1px solid rgba(201, 146, 90, .35); box-shadow: 0 20px 50px rgba(0, 0, 0, .6); }
.panel--before { width: 360px; padding: 1.2rem; }
.panel__head { padding: 1.1rem 1.2rem .9rem; border-bottom: 1px solid rgba(201, 146, 90, .25); }
.panel__kicker { margin: 0; color: #a89e8f; font: 700 .62rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.panel__title { margin: .2rem 0 .8rem; color: #ece3d3; font: 700 1.25rem "Cinzel", serif; }
.panel__tabs { display: grid; grid-template-columns: 1fr 1fr; padding: .25rem; background: #0e0b09; border: 1px solid rgba(201, 146, 90, .25); }
.panel__tabs span { padding: .45rem; color: #8d8170; font: 700 .68rem "Cinzel", serif; letter-spacing: .12em; text-align: center; text-transform: uppercase; }
.panel__tabs span.is-on { color: #ece3d3; background: #2a1f18; border: 1px solid #c9925a; }
.panel__filters { display: flex; gap: .4rem; margin-top: .8rem; }
.chip { padding: .2rem .7rem; color: #a89e8f; background: rgba(0, 0, 0, .3); border: 1px solid rgba(201, 146, 90, .2); border-radius: 999px; font: .92rem "Crimson Text", serif; cursor: pointer; }
.chip.is-on { color: #ece3d3; border-color: var(--tone, #c9925a); box-shadow: inset 0 0 0 1px var(--tone, #c9925a); }
.chip--bonus { --tone: #c9b45a; } .chip--malus { --tone: #d0603f; } .chip--mixed { --tone: #a38ad0; }

.ev--bonus { --tone: #d8bf66; --tone-bg: rgba(160, 130, 40, .16); }
.ev--malus { --tone: #e06a48; --tone-bg: rgba(150, 40, 20, .18); }
.ev--mixed { --tone: #ad94dc; --tone-bg: rgba(100, 70, 160, .18); }
.events { margin: 0; padding: .4rem 0; list-style: none; }
.ev { display: grid; grid-template-columns: 44px 1fr; gap: .8rem; padding: .7rem 1.2rem; border-left: 2px solid var(--tone); background: linear-gradient(90deg, var(--tone-bg), transparent 55%); }
.ev + .ev { border-top: 1px solid rgba(201, 146, 90, .08); }
.ev__sigil { display: grid; width: 40px; height: 40px; place-items: center; border: 1px solid var(--tone); border-radius: 50%; background: radial-gradient(circle, var(--tone-bg), rgba(0, 0, 0, .5)); box-shadow: 0 0 12px var(--tone-bg); }
.ev__sigil svg { width: 26px; height: 26px; fill: none; stroke: var(--tone); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.ev__head { display: flex; gap: .5rem; align-items: baseline; }
.ev__title { color: var(--tone); font: 700 .86rem "Cinzel", serif; letter-spacing: .02em; }
.ev__tone { color: #7d705f; font: 700 .55rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.ev__time { margin-left: auto; color: #7d705f; font: italic .88rem "Crimson Text", serif; white-space: nowrap; }
.ev__line { margin: .15rem 0 0; color: #b9ad99; font: 1rem/1.3 "Crimson Text", serif; }
.ev__player { color: #ece3d3; font-weight: 600; }
.ev__card { font-weight: 600; }
.ev__card.is-t0 { color: #e0b84a; } .ev__card.is-t1 { color: #b9a2d8; } .ev__card.is-t2 { color: #8fb3c8; } .ev__card.is-t3 { color: #c4c4c8; }
.before { display: grid; gap: .8rem; margin: 0; padding: 0; list-style: none; }
.before li { display: grid; grid-template-columns: auto 1fr; gap: .6rem; color: #b9ad99; font: 1rem "Crimson Text", serif; }
.before span { color: #c9925a; }
.before p { margin: 0; } .before small { color: #7d705f; font-style: italic; }

.lab__chat { display: flex; gap: 2.4rem; justify-content: center; }
.chat { width: 440px; }
.chat__frame { background: #18181b; border: 1px solid #2f2f35; border-radius: 4px; font-family: Inter, "Segoe UI", Roboto, sans-serif; }
.chat__head { padding: .7rem 1rem; color: #efeff1; border-bottom: 1px solid #2f2f35; font-size: .78rem; font-weight: 600; letter-spacing: .04em; text-align: center; text-transform: uppercase; }
.chat__lines { display: grid; gap: .45rem; margin: 0; padding: .9rem 1rem; list-style: none; }
.chat__line { color: #efeff1; font-size: .9rem; line-height: 1.4; }
.chat__line b { font-weight: 700; }
.chat__bot { color: #c9925a; }
.chat__line--bot { padding: .15rem .35rem; border-radius: 3px; background: rgba(201, 146, 90, .06); }
</style>
