// Chat announcements of the Temple: the link when a session opens, the doors when they close, the
// verdict when it ends, the cards given back when it is cancelled.
export const templeSite = (process.env.SEASON_SITE_URL || 'https://collecteur.lesdoseurs.com').replace(/\/$/, '')

const verdicts = {
  nothing: ['Verdict du Temple : rien. {count} carte(s) repartent comme elles sont venues.',
    'La Vaal de @{host} n’a rien fait. Les {count} carte(s) posées non plus.'],
  foil: ['Verdict du Temple : foil ! {count} carte(s) montent d’un cran.',
    'La carte de @{host} passe foil, et tout le Temple suit. GG.'],
  synthesised: ['Verdict du Temple : synthèse. {count} carte(s) montent d’un cran.',
    'La carte de @{host} est synthétisée, et le Temple suit : {count} carte(s) montent d’un cran.'],
  lose_foil: ['Verdict du Temple : foil perdu. Les foils posées redeviennent standard, les autres ne perdent rien.',
    'La carte de @{host} perd son foil, et tout le Temple avec. RIP les foils.'],
  destroyed: ['Verdict du Temple : brick. {count} carte(s) détruites avec celle de @{host}.',
    'La carte de @{host} part en fumée, et les {count} autre(s) avec. Personne n’était protégé.'],
  transform: ['Verdict du Temple : tout se transforme. {count} carte(s) deviennent une autre carte.',
    'La Vaal de @{host} remélange le Temple : {count} carte(s) changent.'],
  duplicate: ['Verdict du Temple : double ! Chaque carte posée revient en deux exemplaires.',
    'La Vaal de @{host} duplique tout le Temple. {count} carte(s) de plus.'],
}

/**
 * Every line the bot says for the Temple, with its variables and its default variants. The admin
 * may replace the variants of any slot (collector.admin_event_messages, scenario 'temple').
 * The link of the session is added at the end of a line that does not place {url} itself.
 */
export const templeLineSlots = {
  open: { label: 'Ouverture du Temple', tokens: ['host', 'url'],
    defaults: ['⛩️ Le Temple est ouvert ! Pose une carte : ce qui arrive à celle du streamer arrivera à la tienne. {url}'] },
  // {count}: the cards placed when the doors close, waiting for the verdict.
  closed: { label: 'Portes fermées', tokens: ['host', 'count', 'url'],
    defaults: ['🔒 Les portes du Temple sont fermées : plus personne n’entre. {count} carte(s) attendent le verdict.'] },
  cancelled: { label: 'Session annulée', tokens: ['host'],
    defaults: ['La session du Temple est annulée : toutes les cartes sont revenues à leurs propriétaires.'], link: false },
  ...Object.fromEntries(Object.entries(verdicts).map(([outcome, defaults]) => [`verdict_${outcome}`, {
    label: `Verdict · ${{ nothing: 'rien', foil: 'foil', synthesised: 'synthétisée', lose_foil: 'foil perdu', destroyed: 'détruite', transform: 'transformée', duplicate: 'dupliquée' }[outcome]}`,
    tokens: ['host', 'count', 'url'], defaults,
  }])),
}

export function validTempleTemplate(slot, template) {
  const definition = Object.hasOwn(templeLineSlots, slot) ? templeLineSlots[slot] : undefined
  if (!definition || typeof template !== 'string' || !template.trim() || Array.from(template).length > 260 ||
    /[\x00-\x1f\x7f]/.test(template)) return false
  const rest = template.replace(/\{([A-Za-z]+)\}/g, (match, key) => definition.tokens.includes(key) ? '' : match)
  return !/[{}]/.test(rest)
}

/** The line for an event of a session, from the custom variants (by slot) or the defaults. */
export function templeMessage(event, view, random = Math.random, custom = {}) {
  const url = `${templeSite}/temple/${view?.id ?? ''}`
  const slot = event === 'open' || event === 'closed' || event === 'cancelled' ? event
    : event === 'resolved' && view?.host ? `verdict_${view.host.outcome}` : undefined
  if (!slot) return undefined
  const definition = templeLineSlots[slot] ?? templeLineSlots.verdict_nothing
  const variants = custom[slot]?.length ? custom[slot] : definition.defaults
  const template = variants[Math.floor(random() * variants.length)] ?? definition.defaults[0]
  // The cards in play: waiting while the doors close, judged once the verdict falls.
  const counted = slot === 'closed' ? 'placed' : 'resolved'
  const count = (view?.entries ?? []).filter(entry => entry.status === counted).length
  const host = view?.host?.login ?? view?.openedBy ?? 'le streamer'
  const line = template.replaceAll('{count}', String(count)).replaceAll('{host}', host).replaceAll('{url}', url)
  return definition.link === false || template.includes('{url}') ? line : `${line} · ${url}`
}

/** Reads the session behind a notification and says the matching line in the chat. */
export function createTempleAnnouncer({ pool, say, canRun = () => true }) {
  return async payload => {
    let notice
    try { notice = JSON.parse(payload) } catch { return }
    if (!/^[a-z0-9]{10}$/.test(notice?.id ?? '') || !canRun()) return
    try {
      const { rows: [{ view }] } = await pool.query('SELECT collector.temple_view($1) AS view', [notice.id])
      // The admin's own variants, if any, for the lines of the Temple.
      const { rows } = await pool.query("SELECT slot,variants FROM collector.admin_event_messages WHERE scenario='temple'")
        .catch(() => ({ rows: [] }))
      const line = templeMessage(notice.event, view, Math.random, Object.fromEntries(rows.map(row => [row.slot, row.variants])))
      if (line) await say(line)
    } catch (error) {
      console.warn('Annonce du Temple indisponible :', error.code ?? error.name)
    }
  }
}
