import { cancelTestTemples, closeDb, query, resetPlayer } from './db'
import { ADMIN, READER } from './accounts'

// Before any scenario: the site answers, the database is the development one, and the pages are
// compiled once (the development server builds a page on its first visit, which can take long).
export default async function globalSetup() {
  const port = Number(process.env.E2E_PORT ?? 3100)
  const { rows: [season] } = await query<{ active_set: string }>('SELECT active_set FROM collector.season')
  if (!season) throw Error('La base de développement n’a pas de saison active')
  // A run that stopped half way may have left a Temple session open.
  await cancelTestTemples()
  await resetPlayer(READER.id, { login: READER.login, orbs: 30, registry: .3, ascendancy: 'karui_guardian' })
  await resetPlayer(ADMIN.id, { login: ADMIN.login, orbs: 30, registry: .3, admin: true })
  await closeDb()
  // The site may be restarting (a new file of the dictionary restarts it): wait for it.
  const until = Date.now() + 300_000
  for (;;) {
    const status = await fetch(`http://127.0.0.1:${port}/about`, { signal: AbortSignal.timeout(120_000) }).then(r => r.status, () => 0)
    if (status === 200) break
    if (Date.now() > until) throw Error(`Le site ne répond pas sur le port ${port} (HTTP ${status}) : lance npm run dev:sets`)
    await new Promise(resolve => setTimeout(resolve, 3000))
  }
  for (const path of ['/', '/collection', '/catalogue', '/altar', '/temple', '/ascendances', '/ladder', '/about', '/admin']) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(180_000) })
    if (response.status >= 500) throw Error(`${path} répond ${response.status} avant même les tests`)
  }
}
