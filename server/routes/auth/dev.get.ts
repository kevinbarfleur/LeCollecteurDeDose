import { seasonOwnerTwitchId } from '~/server/utils/seasonAdmin'

// Development only: sign in as the season owner or as test players, without Twitch.
// Lets one person play several accounts locally (the Temple needs several players).
const accounts = [
  { id: seasonOwnerTwitchId, login: 'proprietaire', label: 'Propriétaire de la saison (admin)' },
  { id: '900000001', login: 'joueur_test_1', label: 'Joueur de test 1' },
  { id: '900000002', login: 'joueur_test_2', label: 'Joueur de test 2' },
  { id: '900000003', login: 'joueur_test_3', label: 'Joueur de test 3' },
]

export default defineEventHandler(async event => {
  if (!import.meta.dev) throw createError({ statusCode: 404 })
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const chosen = accounts.find(account => account.id === getQuery(event).as)
  if (!chosen) {
    setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8')
    return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Connexion de développement</title>
      <body style="font:16px system-ui;background:#0b0b0d;color:#ece3d3;padding:40px;max-width:560px;margin:auto">
      <h1 style="font-weight:600">Connexion de développement</h1>
      <p style="color:#b7ad9e">Local uniquement. Choisis un compte : tu arriveras sur le Temple. Ouvre un autre compte dans une fenêtre privée pour jouer à plusieurs.</p>
      ${accounts.map(account => `<p><a style="color:#e8a764" href="/auth/dev?as=${account.id}&to=${encodeURIComponent(String(getQuery(event).to ?? '/temple'))}">${account.label}</a>
        <small style="color:#8f8576"> · ${account.login}</small></p>`).join('')}
      <p><a style="color:#b7ad9e" href="/auth/dev/logout">Se déconnecter</a></p></body></html>`
  }
  await recordSeasonTwitchAccount(chosen)
  await seasonDb().query(`INSERT INTO collector.players(twitch_id,login,login_observed_at) VALUES ($1,$2,now())
    ON CONFLICT (twitch_id) DO NOTHING`, [chosen.id, chosen.login])
  await setUserSession(event, {
    user: { id: chosen.id, login: chosen.login, displayName: chosen.login, email: null, avatar: null },
    loggedInAt: Date.now(),
  })
  // Back to where the test started, the Temple by default.
  const target = String(getQuery(event).to ?? '')
  return sendRedirect(event, /^\/(?!\/)[\w\-/?=&]*$/.test(target) ? target : '/temple')
})
