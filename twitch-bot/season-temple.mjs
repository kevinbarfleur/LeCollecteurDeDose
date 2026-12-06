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

export function templeMessage(event, view, random = Math.random) {
  const url = `${templeSite}/temple/${view?.id ?? ''}`
  if (event === 'open') return `⛩️ Le Temple est ouvert ! Pose une de tes cartes sur l’Autel du streamer, ce que subira sa carte, la tienne le subira : ${url}`
  if (event === 'cancelled') return 'La session du Temple est annulée : toutes les cartes sont revenues à leurs propriétaires.'
  if (event !== 'resolved' || !view?.host) return undefined
  const lines = verdicts[view.host.outcome] ?? verdicts.nothing
  const count = view.entries.filter(entry => entry.status === 'resolved').length
  return lines[Math.floor(random() * lines.length)]
    .replaceAll('{count}', String(count)).replaceAll('{host}', view.host.login) + ` · ${url}`
}

/** Reads the session behind a notification and says the matching line in the chat. */
export function createTempleAnnouncer({ pool, say, canRun = () => true }) {
  return async payload => {
    let notice
    try { notice = JSON.parse(payload) } catch { return }
    if (!/^[a-z0-9]{10}$/.test(notice?.id ?? '') || !canRun()) return
    try {
      const { rows: [{ view }] } = await pool.query('SELECT collector.temple_view($1) AS view', [notice.id])
      const line = templeMessage(notice.event, view)
      if (line) await say(line)
    } catch (error) {
      console.warn('Annonce du Temple indisponible :', error.code ?? error.name)
    }
  }
}
