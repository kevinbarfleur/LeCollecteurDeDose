<script setup lang="ts">
// Atelier (development only): the proposal for the bot in the administration, in the admin's own frame.
//   ?etat=ici | ailleurs | demarrage | reconnexion | arret | arrete | echec | web
//   ?nav=avant : the sidebar as it is today (labels not centred on their emblems), to compare
// - the sidebar opens on the bot's box (BotCockpit): its state, where it runs, start and stop;
// - the bot's tab opens on one banner (BotHero) instead of the app's panel and « Connexion Twitch »;
// - the labels of the sidebar sit on the centre of their emblems (the display font set them 2 px high).
import SeasonAdminNavigation from '~/components/admin/SeasonAdminNavigation.vue'
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import BotCockpit from '~/components/atelier/bot/BotCockpit.vue'
import BotHero from '~/components/atelier/bot/BotHero.vue'
import { BOT_VIEWS, type BotState } from '~/components/atelier/bot/botStates'

if (!import.meta.dev) throw createError({ statusCode: 404 })
definePageMeta({ layout: false })
const route = useRoute()
const router = useRouter()

const NAMES: Record<string, BotState> = {
  ici: 'here', ailleurs: 'elsewhere', demarrage: 'starting', reconnexion: 'reconnecting', arret: 'stopping', arrete: 'stopped', echec: 'failed', web: 'web',
}
const LABELS: [string, string][] = [['ici', 'En ligne ici'], ['ailleurs', 'Autre PC'], ['demarrage', 'Démarrage'], ['reconnexion', 'Reconnexion'], ['arret', 'Arrêt'], ['arrete', 'Arrêté'], ['echec', 'Échec'], ['web', 'Site web']]
const state = ref<BotState>(NAMES[String(route.query.etat)] ?? 'here')
watch(() => route.query.etat, value => { state.value = NAMES[String(value)] ?? 'here' })
const view = computed(() => BOT_VIEWS[state.value])
const navBefore = computed(() => route.query.nav === 'avant')

// The buttons answer as the real ones would: starting, then online; stopping, then stopped.
let timer: ReturnType<typeof setTimeout> | undefined
function press() {
  clearTimeout(timer)
  if (state.value === 'here' || state.value === 'reconnecting') {
    state.value = 'stopping'
    timer = setTimeout(() => { state.value = 'stopped' }, 1400)
  } else if (state.value === 'stopped' || state.value === 'failed') {
    state.value = 'starting'
    timer = setTimeout(() => { state.value = 'here' }, 2200)
  }
}
onBeforeUnmount(() => clearTimeout(timer))
const go = (key: string) => router.replace({ query: { ...route.query, etat: key } })

const stats = computed(() => {
  const on = view.value.tone === 'ok' || view.value.tone === 'away'
  return [
    { label: 'Dernier signe', value: on ? 'il y a 4 s' : '-', small: on ? 'un signe de vie toutes les 10 s' : 'aucun bot en ligne', icon: 'bot' as const },
    { label: 'Écoutes de la base', value: on ? '4 / 4' : '-', small: 'événements, Temple, ouvertures, réglages', icon: 'events' as const },
    { label: 'Messages Twitch', value: on ? '2' : '-', small: 'envoyés sur les 30 dernières secondes', icon: 'lines' as const },
    { label: 'Erreurs sur 24 h', value: '3', small: 'bot, Twitch', icon: 'audit' as const },
  ]
})
const journal = [
  ['05:12:44.102', 'info', 'Twitch', '!boosters : 2 boosters, lien envoyé'],
  ['05:10:03.551', 'info', 'Temple', 'annonce : le Temple est ouvert'],
  ['04:41:21.009', 'info', 'Bot', 'verrou repris après 1 essai'],
  ['04:41:17.430', 'warn', 'Bot', 'connexion du verrou coupée (ECONNRESET) : le bot reste dans le chat et la reprend'],
  ['03:59:05.802', 'info', 'Twitch', 'connecté à #les_doseurs'],
  ['03:59:05.624', 'info', 'Bot', 'démarrage sur le PC « Purifying-desktop », application 0.4.17'],
]
</script>

<template>
  <div class="season-admin proto" :class="{ 'proto--nav-fixed': !navBefore }">
    <header class="admin-shell__bar">
      <p class="admin-shell__label">Admin Collecteur de Dose</p>
    </header>

    <aside class="admin-sidebar">
      <div class="admin-sidebar__inner">
        <div class="proto__side">
          <BotCockpit :view="view" :current="true" @press="press" />
          <SeasonAdminNavigation active="bot" :pending="0" />
        </div>
      </div>
    </aside>

    <main class="admin-workspace proto__main">
      <header class="admin-view-heading"><div><h1>Bot</h1></div></header>
      <BotHero :view="view" @press="press" />

      <dl class="admin-overview__stats">
        <div v-for="stat in stats" :key="stat.label" class="admin-stat">
          <dt>{{ stat.label }}</dt>
          <dd>{{ stat.value }}</dd>
          <small>{{ stat.small }}</small>
          <AdminEmblem :id="stat.icon" :size="46" class="admin-stat__emblem" :dim="stat.value === '-'" />
        </div>
      </dl>

      <RunicBox padding="md" :wear="false" class="admin-panel">
        <div class="admin-panel__heading"><div><h2>Journal du bot</h2><p class="admin-muted">le journal détaillé, tel qu’aujourd’hui</p></div></div>
        <table class="proto__log">
          <tbody>
            <tr v-for="row in journal" :key="row[0]" :data-level="row[1]">
              <td>{{ row[0] }}</td><td><span>{{ row[1] }}</span></td><td>{{ row[2] }}</td><td>{{ row[3] }}</td>
            </tr>
          </tbody>
        </table>
      </RunicBox>
    </main>

    <nav class="proto__switch" aria-label="États du bot (atelier)">
      <button v-for="[key, label] in LABELS" :key="key" type="button" :aria-pressed="NAMES[key] === state" @click="go(key)">{{ label }}</button>
      <button type="button" :aria-pressed="navBefore" @click="router.replace({ query: { ...route.query, nav: navBefore ? undefined : 'avant' } })">Menu d’avant</button>
    </nav>
  </div>
</template>

<style scoped>
.proto__side { display: grid; gap: 18px; }
.proto__main { display: grid; align-content: start; gap: var(--admin-gap); padding: 22px clamp(18px, 2.4vw, 36px) 90px; }

/* The labels of the sidebar on the centre of their emblems: the display font draws its capitals high in
   its line box; trimmed to the capitals, the label centres on the emblem like the emblem on its row. */
.proto--nav-fixed :deep(.admin-nav a > span:not(.admin-nav__count)) { text-box: trim-both cap alphabetic; }

.proto__log { width: 100%; margin-top: 12px; border-collapse: collapse; font-size: .95rem; }
.proto__log td { padding: 7px 8px; border-top: 1px solid #3a2a1c88; }
.proto__log td:first-child { width: 120px; color: var(--admin-muted); font-variant-numeric: tabular-nums; }
.proto__log td:nth-child(2) span { padding: 2px 6px; border: 1px solid #4a3725; border-radius: 3px; font: 700 .58rem/1 var(--admin-display); letter-spacing: .12em; text-transform: uppercase; }
.proto__log tr[data-level="warn"] td:nth-child(2) span { border-color: #8a6a35; color: #e3b062; }
.proto__log td:nth-child(3) { width: 90px; color: var(--admin-gold); font: 700 .68rem/1 var(--admin-display); letter-spacing: .1em; text-transform: uppercase; }

.proto__switch {
  position: fixed;
  z-index: 50;
  right: 14px;
  bottom: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-width: 560px;
  padding: 6px;
  border: 1px solid #5a4029;
  border-radius: 6px;
  background: #0d0b09ee;
  font: .72rem/1 system-ui, sans-serif;
}
.proto__switch button { padding: 5px 8px; border: 1px solid #3a2a1c; border-radius: 4px; background: #1a1410; color: #cfc4b2; cursor: pointer; }
.proto__switch button[aria-pressed="true"] { border-color: #c88849; background: #3a2818; color: #ffdbb0; }
</style>

<style src="~/assets/css/season-admin.css"></style>
