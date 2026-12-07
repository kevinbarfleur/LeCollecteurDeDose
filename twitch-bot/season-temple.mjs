// Chat announcements of the Temple: the link when a session opens, the verdict when it ends.
export const templeSite = (process.env.SEASON_SITE_URL || 'https://le-collecteur-de-dose.vercel.app').replace(/\/$/, '')

const verdicts = {
  nothing: ['Le Temple a parlé : rien ne bouge. {count} carte(s) repartent telles qu’elles sont venues.',
    'L’Autel de @{host} garde le silence. Les {count} offrande(s) restent intactes.'],
  foil: ['Le Temple a parlé : tout monte d’un cran ! {count} carte(s) repartent plus brillantes.',
    'La Vaal de @{host} éclaire le Temple : chaque offrande gagne en éclat.'],
  synthesised: ['La synthèse s’empare du Temple : chaque offrande monte d’un cran. {count} carte(s) transformées en mieux.',
    'La carte de @{host} est synthétisée, et le Temple entier suit : {count} carte(s) montent d’un cran.'],
  lose_foil: ['Le Temple ternit : les foils posées redeviennent standard. Les autres n’avaient rien à perdre.',
    'La Vaal de @{host} éteint l’éclat du Temple. Les foils s’en souviendront.'],
  destroyed: ['Le Temple brûle. {count} carte(s) réduites en cendres avec celle de @{host}. Personne n’était protégé.',
    'Cendres et silence : l’Autel de @{host} a tout pris. {count} offrande(s) perdues.'],
  transform: ['Le Temple déforme tout : chaque offrande devient une autre carte. {count} surprise(s) à découvrir.',
    'La corruption de @{host} remodèle le Temple : {count} carte(s) changent de visage.'],
  duplicate: ['Le Temple multiplie ! Chaque offrande revient en double. {count} carte(s) de plus en circulation.',
    'La Vaal de @{host} fait écho dans le Temple : chaque carte posée se dédouble.'],
}

/**
 * Every line the bot says for the Temple, with its variables and its default variants. The admin
 * may replace the variants of any slot (collector.admin_event_messages, scenario 'temple').
 * The link of the session is added at the end of a line that does not place {url} itself.
 */
export const templeLineSlots = {
  open: { label: 'Ouverture du Temple', tokens: ['host', 'url'],
    defaults: ['⛩️ Le Temple est ouvert ! Pose une de tes cartes sur l’Autel du streamer, ce que subira sa carte, la tienne le subira : {url}'] },
  cancelled: { label: 'Session annulée', tokens: ['host'],
    defaults: ['La session du Temple est annulée : toutes les cartes sont revenues à leurs propriétaires.'], link: false },
  ...Object.fromEntries(Object.entries(verdicts).map(([outcome, defaults]) => [`verdict_${outcome}`, {
    label: `Verdict · ${{ nothing: 'rien', foil: 'foil', synthesised: 'synthétisée', lose_foil: 'perd sa brillance', destroyed: 'détruite', transform: 'transformée', duplicate: 'dupliquée' }[outcome]}`,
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
  const slot = event === 'open' ? 'open' : event === 'cancelled' ? 'cancelled' : event === 'resolved' && view?.host ? `verdict_${view.host.outcome}` : undefined
  if (!slot) return undefined
  const definition = templeLineSlots[slot] ?? templeLineSlots.verdict_nothing
  const variants = custom[slot]?.length ? custom[slot] : definition.defaults
  const template = variants[Math.floor(random() * variants.length)] ?? definition.defaults[0]
  const count = (view?.entries ?? []).filter(entry => entry.status === 'resolved').length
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
