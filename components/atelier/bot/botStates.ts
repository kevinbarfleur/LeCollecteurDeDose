// Atelier (development only): the states of the bot, as the admin sees them, for the proposal of the
// bot's cockpit (pages/atelier-bot.vue). The wording is the product's; the data is made up.

export type BotState = 'here' | 'elsewhere' | 'starting' | 'reconnecting' | 'stopping' | 'stopped' | 'failed' | 'web'

export type BotView = {
  state: BotState
  /** The colour of the state: what the eye reads before the words */
  tone: 'ok' | 'busy' | 'off' | 'alarm' | 'away'
  badge: string
  headline: string
  detail: string
  /** The main action of this PC, if it has one */
  action: { label: string, kind: 'start' | 'stop' | 'wait' } | null
  /** Why the action is not there (another PC, the website) */
  note?: string
  /** What went wrong, said plainly */
  problem?: { text: string, fix: string }
  checks: { label: string, ok: boolean | null, detail: string }[]
}

const checksOnline = [
  { label: 'Chat Twitch', ok: true, detail: '#les_doseurs' },
  { label: 'Base de données', ok: true, detail: '4 écoutes sur 4' },
  { label: 'Événements', ok: true, detail: 'prêts' },
]
const checksOff = [
  { label: 'Chat Twitch', ok: null, detail: 'non connecté' },
  { label: 'Base de données', ok: null, detail: '-' },
  { label: 'Événements', ok: null, detail: '-' },
]

export const BOT_VIEWS: Record<BotState, BotView> = {
  here: {
    state: 'here', tone: 'ok', badge: 'En ligne', headline: 'En ligne sur ce PC',
    detail: 'Depuis 03:59, il y a 2 h 14', action: { label: 'Arrêter le bot', kind: 'stop' }, checks: checksOnline,
  },
  elsewhere: {
    state: 'elsewhere', tone: 'away', badge: 'En ligne', headline: 'En ligne sur le PC « BUREAU-MAXIME »',
    detail: 'Depuis 21:12, il y a 38 min', action: null,
    note: 'Il tourne sur un autre PC : pour le reprendre ici, arrête-le sur ce PC-là.', checks: checksOnline,
  },
  starting: {
    state: 'starting', tone: 'busy', badge: 'Démarrage', headline: 'Démarrage du bot',
    detail: 'Connexion à la base, puis au chat Twitch', action: { label: 'Démarrage…', kind: 'wait' },
    checks: [
      { label: 'Chat Twitch', ok: null, detail: 'connexion…' },
      { label: 'Base de données', ok: true, detail: 'verrou pris' },
      { label: 'Événements', ok: null, detail: '-' },
    ],
  },
  reconnecting: {
    state: 'reconnecting', tone: 'busy', badge: 'Reconnexion', headline: 'Reconnexion en cours',
    detail: 'La connexion a été coupée il y a 12 s : le bot la reprend seul et ne fait rien en attendant',
    action: { label: 'Arrêter le bot', kind: 'stop' },
    checks: [
      { label: 'Chat Twitch', ok: true, detail: '#les_doseurs' },
      { label: 'Base de données', ok: false, detail: 'reprise, essai 2' },
      { label: 'Événements', ok: null, detail: 'en pause' },
    ],
  },
  stopping: {
    state: 'stopping', tone: 'busy', badge: 'Arrêt', headline: 'Arrêt du bot',
    detail: 'Il finit ce qu’il était en train de faire', action: { label: 'Arrêt…', kind: 'wait' }, checks: checksOff,
  },
  stopped: {
    state: 'stopped', tone: 'off', badge: 'Arrêté', headline: 'Le bot est arrêté',
    detail: 'Dernier arrêt à 02:15, depuis ce PC', action: { label: 'Démarrer le bot', kind: 'start' }, checks: checksOff,
  },
  failed: {
    state: 'failed', tone: 'alarm', badge: 'Échec', headline: 'Le bot n’a pas pu démarrer',
    detail: 'Tentative à 04:02, sur ce PC', action: { label: 'Réessayer', kind: 'start' }, checks: checksOff,
    problem: { text: 'Réglage manquant dans la configuration : jeton du bot Twitch.', fix: 'Ouvrir la configuration' },
  },
  web: {
    state: 'web', tone: 'ok', badge: 'En ligne', headline: 'En ligne sur le PC « Purifying-desktop »',
    detail: 'Depuis 03:59, il y a 2 h 14', action: null,
    note: 'Démarrer ou arrêter le bot se fait depuis l’application de bureau.', checks: checksOnline,
  },
}

/** What the bot's process said on this PC: kept for when it does not start. */
export const CONSOLE_LINES = [
  { at: '03:59:01', level: 'info', text: 'Démarrage du bot local.' },
  { at: '03:59:02', level: 'info', text: 'Verrou pris : le bot tient la chaîne #les_doseurs.' },
  { at: '03:59:05', level: 'info', text: 'Chat Twitch connecté · lecollecteurdedose a rejoint #les_doseurs' },
  { at: '03:59:06', level: 'info', text: 'File des récompenses de chaîne prête.' },
  { at: '04:41:17', level: 'warning', text: 'Connexion du verrou coupée (ECONNRESET) : le bot la reprend.' },
  { at: '04:41:21', level: 'info', text: 'Verrou repris après 1 essai.' },
] as const
