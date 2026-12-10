import { seasonOwnerTwitchId } from '~/server/utils/seasonAdmin'

// Development only: sign in as the season owner or as test players, without Twitch.
// Cookies belong to a host name, so every account lives on its own *.localhost address
// (Chrome resolves them to this machine): one tab per account, side by side, never mixed up.
const accounts = [
  { id: seasonOwnerTwitchId, login: 'proprietaire', host: 'streamer', label: 'Le streamer (propriétaire, admin)' },
  { id: '900000001', login: 'joueur_test_1', host: 'joueur1', label: 'Joueur de test 1' },
  { id: '900000002', login: 'joueur_test_2', host: 'joueur2', label: 'Joueur de test 2' },
  { id: '900000003', login: 'joueur_test_3', host: 'joueur3', label: 'Joueur de test 3' },
  // The accounts of the end-to-end tests (tests/e2e): reset before each scenario, never listed.
  ...Array.from({ length: 10 }, (_, index) => ({
    id: `9000001${String(index + 1).padStart(2, '0')}`, login: `e2e_${index + 1}`, host: `e2e${index + 1}`, label: '', hidden: true,
  })),
]

export default defineEventHandler(async event => {
  // Development; and the build of the end-to-end tests, for their own accounts only (never deployed:
  // `import.meta.e2e` is false in any other build, and this code is removed from it).
  if (!import.meta.dev && !import.meta.e2e) throw createError({ statusCode: 404 })
  if (!import.meta.dev && !accounts.some(account => account.id === getQuery(event).as && 'hidden' in account)) throw createError({ statusCode: 404 })
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const url = getRequestURL(event)
  const query = getQuery(event)
  const target = String(query.to ?? '')
  const to = /^\/(?!\/)[\w\-/?=&]*$/.test(target) ? target : '/temple'
  const address = (account: typeof accounts[number]) => `${url.protocol}//${account.host}.localhost:${url.port || 3000}`
  const chosen = accounts.find(account => account.id === query.as)

  if (!chosen) {
    setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8')
    return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Connexion de développement</title>
      <body style="font:16px system-ui;background:#0b0b0d;color:#ece3d3;padding:40px;max-width:640px;margin:auto">
      <h1 style="font-weight:600">Connexion de développement</h1>
      <p style="color:#b7ad9e">Local uniquement. Chaque compte a sa propre adresse, donc ses propres cookies :
      ouvre-les dans des onglets différents, côte à côte, sans fenêtre privée.</p>
      ${accounts.filter(account => !('hidden' in account)).map(account => `<p><a style="color:#e8a764" target="_blank"
        href="${address(account)}/auth/dev?as=${account.id}&to=${encodeURIComponent(to)}">${account.label}</a>
        <small style="color:#8f8576"> · ${account.host}.localhost</small></p>`).join('')}
      </body></html>`
  }
  // Always sign in on the account's own address, whatever tab the link was opened from.
  if (url.hostname !== `${chosen.host}.localhost`) {
    return sendRedirect(event, `${address(chosen)}/auth/dev?as=${chosen.id}&to=${encodeURIComponent(to)}`)
  }
  await recordSeasonTwitchAccount(chosen)
  await seasonDb().query(`INSERT INTO collector.players(twitch_id,login,login_observed_at) VALUES ($1,$2,now())
    ON CONFLICT (twitch_id) DO NOTHING`, [chosen.id, chosen.login])
  await setUserSession(event, {
    user: { id: chosen.id, login: chosen.login, displayName: chosen.login, email: null, avatar: null },
    loggedInAt: Date.now(),
  })
  return sendRedirect(event, to)
})
