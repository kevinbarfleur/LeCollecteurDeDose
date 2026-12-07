// End-to-end test of the Temple, against the local site (npm run dev:sets) and its development
// database (.env.neon.local). Several accounts at once: the streamer and three test players,
// signed in through /auth/dev. It plays a whole session as it would go on stream:
//   open (no test crowd) → the players place, change, withdraw → the doors close (a late
//   placement is refused) → a rehearsal (forced outcome, nothing recorded) → the real sacrifice →
//   every placed card undergoes the transposed movement, the streamer spends one orb, the
//   players none → the bot's notifications arrive and its lines are written → the archive lists
//   it and its pages answer.
// Usage: npm run e2e:temple   (any live session of the development database is cancelled first)
import http from 'node:http'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { templeMessage } from '../../twitch-bot/season-temple.mjs'

const PORT = Number(process.env.E2E_PORT ?? 3000)
const connectionString = process.env.DATABASE_URL_UNPOOLED
if (!connectionString) throw Error('DATABASE_URL_UNPOOLED is required (.env.neon.local)')

const accounts = {
  streamer: { id: '263566677', host: 'streamer' },
  p1: { id: '900000001', host: 'joueur1' },
  p2: { id: '900000002', host: 'joueur2' },
  p3: { id: '900000003', host: 'joueur3' },
}
const cookies = new Map()
let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}${detail ? ` · ${detail}` : ''}`)
  return ok
}

/** A request as one account, on its own *.localhost address (cookies are per host). */
function request(account, method, path, body) {
  const host = `${accounts[account].host}.localhost:${PORT}`
  const payload = body === undefined ? undefined : JSON.stringify(body)
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port: PORT, method, path,
      headers: {
        host, origin: `http://${host}`, accept: 'application/json',
        ...(cookies.has(account) ? { cookie: cookies.get(account) } : {}),
        ...(payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}),
      },
    }, res => {
      let text = ''
      res.setEncoding('utf8')
      res.on('data', chunk => { text += chunk })
      res.on('end', () => {
        const set = res.headers['set-cookie']
        if (set) cookies.set(account, set.map(cookie => cookie.split(';')[0]).join('; '))
        let json
        try { json = JSON.parse(text) } catch { json = undefined }
        resolve({ status: res.statusCode, json, text })
      })
    })
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}
const api = (account, method, path, body) => request(account, method, `/api/sets${path}`, body)

// What a placed card undergoes when the streamer's undergoes `outcome` (docs/TEMPLE.md).
function transposed(outcome, foil) {
  if (outcome === 'foil' || outcome === 'synthesised') return foil ? 'synthesised' : 'foil'
  if (outcome === 'lose_foil') return foil ? 'lose_foil' : 'nothing'
  return outcome
}

const db = new pg.Client({ connectionString })
await db.connect()
const notices = []
db.on('notification', message => { if (message.channel === 'collector_temple') notices.push(JSON.parse(message.payload)) })
await db.query('LISTEN collector_temple')

try {
  console.log('Connexion des comptes')
  for (const account of Object.keys(accounts)) {
    const res = await request(account, 'GET', `/auth/dev?as=${accounts[account].id}&to=/`)
    check(res.status === 302 && cookies.has(account), `${account} connecté`, `HTTP ${res.status}`)
  }
  // Each player needs free cards: a few boosters if their collection is empty.
  for (const account of ['p1', 'p2', 'p3']) {
    const { rows: [known] } = await db.query('SELECT 1 FROM collector.owned_cards WHERE player_id=$1 AND quantity>reserved LIMIT 1', [accounts[account].id])
    if (!known) await db.query('SELECT * FROM collector.open_packs_at($1,$2,$3,3,$4)', [`e2e-${randomUUID()}`, accounts[account].id, accounts[account].host, new Date()])
  }

  console.log('Ouverture')
  const before = await api('streamer', 'GET', '/temple')
  if (before.json?.live) {
    const cancel = await api('streamer', 'POST', `/temple/${before.json.live.id}`, { action: 'cancel' })
    check(cancel.status === 200, 'session en cours annulée d’abord', before.json.live.id)
  }
  const refusedOpen = await api('p1', 'POST', '/temple', { requestId: randomUUID(), crowd: false })
  check(refusedOpen.status === 401 || refusedOpen.status === 403, 'un joueur ne peut pas ouvrir de session', `HTTP ${refusedOpen.status}`)
  const opened = await api('streamer', 'POST', '/temple', { requestId: randomUUID(), crowd: false })
  const id = opened.json?.id
  if (!check(opened.status === 200 && /^[a-z0-9]{10}$/.test(id ?? ''), 'le streamer ouvre une session', id)) throw Error('stop')
  const again = await api('streamer', 'POST', '/temple', { requestId: randomUUID(), crowd: false })
  check(again.status === 409, 'une seule session à la fois', `HTTP ${again.status}`)

  console.log('Poses')
  const room = async account => (await api(account, 'GET', `/temple/${id}`)).json
  const setId = (await room('streamer')).temple.setId
  const placed = {}
  for (const [account, wantFoil] of [['p1', false], ['p2', false], ['p3', true]]) {
    const catalog = (await api(account, 'GET', `/catalog?set=${setId}`)).json
    const free = catalog.cards.filter(card => card.normal - (card.reservedNormal ?? 0) > 0 || card.foil - (card.reservedFoil ?? 0) > 0)
    const card = free.find(c => wantFoil ? c.foil - (c.reservedFoil ?? 0) > 0 : c.normal - (c.reservedNormal ?? 0) > 0) ?? free[0]
    if (!card) { check(false, `${account} a une carte libre`); continue }
    const foil = wantFoil ? card.foil - (card.reservedFoil ?? 0) > 0 : !(card.normal - (card.reservedNormal ?? 0) > 0)
    const res = await api(account, 'POST', `/temple/${id}`, { action: 'place', uid: card.uid, foil })
    placed[account] = { uid: card.uid, foil }
    check(res.status === 200, `${account} pose une carte`, `${card.descriptor?.name ?? card.uid} · ${foil ? 'foil' : 'standard'}`)
  }
  let view = (await room('p1')).temple
  check(view.entries.filter(entry => entry.status === 'placed').length === 3, 'trois cartes posées, vues par tous')
  check(view.openedBy === 'proprietaire' || Boolean(view.openedBy), 'la session dit qui l’a ouverte', view.openedBy)
  const withdraw = await api('p1', 'POST', `/temple/${id}`, { action: 'withdraw' })
  view = (await room('p2')).temple
  check(withdraw.status === 200 && view.entries.filter(entry => entry.status === 'placed').length === 2, 'un joueur retire sa carte')
  const back = await api('p1', 'POST', `/temple/${id}`, { action: 'place', ...placed.p1 })
  check(back.status === 200, 'et la repose')

  console.log('Fermeture des portes')
  const close = await api('streamer', 'POST', `/temple/${id}`, { action: 'close' })
  check(close.status === 200, 'le streamer ferme les portes')
  const late = await api('p2', 'POST', `/temple/${id}`, { action: 'withdraw' })
  check(late.status === 409, 'plus personne ne change sa carte après la fermeture', `HTTP ${late.status}`)
  const playerClose = await api('p1', 'POST', `/temple/${id}`, { action: 'cancel' })
  check(playerClose.status === 401 || playerClose.status === 403, 'un joueur ne peut pas annuler', `HTTP ${playerClose.status}`)

  console.log('Sacrifice')
  const hostCatalog = (await api('streamer', 'GET', `/catalog?set=${setId}`)).json
  const orbsBefore = hostCatalog.vaalOrbs
  const hostCard = hostCatalog.cards.find(card => card.normal - (card.reservedNormal ?? 0) > 0)
  if (!check(Boolean(hostCard) && orbsBefore > 0, 'le streamer a une carte et une orbe', `${orbsBefore} orbes`)) throw Error('stop')
  const rehearsal = await api('streamer', 'POST', `/temple/${id}`, { action: 'sacrifice', uid: hostCard.uid, foil: false, requestId: randomUUID(), outcome: 'duplicate' })
  view = (await room('streamer')).temple
  const orbsAfterRehearsal = (await api('streamer', 'GET', `/catalog?set=${setId}`)).json.vaalOrbs
  check(rehearsal.json?.rehearsal === true && rehearsal.json.outcome === 'duplicate' && view.status === 'closed' && orbsAfterRehearsal === orbsBefore,
    'une répétition (issue forcée) ne change rien', `${rehearsal.json?.outcome} · ${view.status} · ${orbsAfterRehearsal} orbes`)
  const requestId = randomUUID()
  const sacrifice = await api('streamer', 'POST', `/temple/${id}`, { action: 'sacrifice', uid: hostCard.uid, foil: false, requestId })
  const outcome = sacrifice.json?.outcome
  check(sacrifice.status === 200 && Boolean(outcome) && !sacrifice.json.rehearsal, 'le vrai sacrifice a lieu', outcome)
  const replay = await api('streamer', 'POST', `/temple/${id}`, { action: 'sacrifice', uid: hostCard.uid, foil: false, requestId })
  check(replay.json?.outcome === outcome, 'le même sacrifice renvoyé donne le même verdict')
  view = (await room('p3')).temple
  check(view.status === 'resolved', 'la session est jugée')
  for (const entry of view.entries.filter(e => e.status !== 'returned')) {
    const expected = transposed(outcome, entry.foil)
    const ok = entry.outcome === expected || (expected === 'transform' && entry.outcome === 'nothing')
    check(ok, `@${entry.login} (${entry.foil ? 'foil' : 'standard'}) subit le même mouvement`, `${entry.outcome} attendu ${expected}`)
  }
  const orbsAfter = (await api('streamer', 'GET', `/catalog?set=${setId}`)).json.vaalOrbs
  check(orbsAfter === orbsBefore - 1, 'le streamer a dépensé une orbe, une seule', `${orbsBefore} → ${orbsAfter}`)

  console.log('Le bot')
  await new Promise(resolve => setTimeout(resolve, 1500))
  const events = notices.filter(notice => notice.id === id).map(notice => notice.event)
  check(events.includes('open') && events.includes('resolved'), 'le bot est prévenu de l’ouverture et du verdict', events.join(', '))
  const { rows: [{ view: botView }] } = await db.query('SELECT collector.temple_view($1) AS view', [id])
  const line = templeMessage('resolved', botView, () => 0)
  check(Boolean(line?.includes(`/temple/${id}`)), 'la réplique du verdict est écrite, avec le lien', line)

  console.log('Archives et pages')
  const list = (await api('p2', 'GET', '/temple')).json
  check(list.sessions.some(session => session.id === id && session.status === 'resolved'), 'la session est dans les archives')
  for (const [account, path] of [['p1', `/temple/${id}`], ['p1', '/temple'], ['streamer', '/admin?tab=lines']]) {
    const page = await request(account, 'GET', path)
    check(page.status === 200, `la page ${path} répond`, `HTTP ${page.status}`)
  }
} catch (error) {
  if (error.message !== 'stop') { failures++; console.error(error) }
} finally {
  await db.end()
}
console.log(failures ? `\n${failures} échec(s).` : '\nTout est passé.')
process.exit(failures ? 1 : 0)
