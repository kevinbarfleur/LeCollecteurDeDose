// Opens a session of the Temple with test participants, each having placed one of their cards, on
// the database of .env.neon.local only. Reuses the session already open if there is one.
// Usage: COLLECTEUR_ALLOW_TEST_PLAYERS=1 npm run db:test-temple [-- <participants>]
// Never run it against the production branch.
import pg from 'pg'
import { randomUUID } from 'node:crypto'

const connectionString = process.env.DATABASE_URL_UNPOOLED
if (!connectionString) throw Error('DATABASE_URL_UNPOOLED is required (.env.neon.local)')
if (process.env.COLLECTEUR_ALLOW_TEST_PLAYERS !== '1') throw Error('Set COLLECTEUR_ALLOW_TEST_PLAYERS=1 to confirm this is a development database')
const wanted = Math.max(1, Math.min(80, Number(process.argv[2] ?? 20)))
const owner = '263566677'
const names = ['joueur_test_1', 'joueur_test_2', 'joueur_test_3', 'mamie_vaal', 'Zephyr_TV', 'ExileDuDimanche', 'krokmou', 'NoBallsNoGlory',
  'Sirus_en_short', 'la_carotte', 'Tukohama_fan', 'Brumeuse', 'dose_quotidienne', 'Oriath77', 'petit_kalguur', 'VaalOuPas', 'Izaro_le_vrai',
  'Frost', 'Navali_mood', 'Oshabi_jr', 'tisane_de_kitava', 'Doryani42', 'Hinekora', 'le_vrai_Zana', 'Atziri_fanclub', 'Einhar_ok', 'baran_bleu']
const players = Array.from({ length: wanted }, (_, index) => [String(900000001 + index), names[index] ?? `exile_${index + 1}`])

const db = new pg.Client({ connectionString })
await db.connect()
try {
  let { rows: [session] } = await db.query("SELECT id FROM collector.temples WHERE status IN ('open','closed') ORDER BY opened_at DESC LIMIT 1")
  if (!session) ({ rows: [session] } = await db.query('SELECT collector.temple_open($1,$2) AS id', [owner, randomUUID()]))
  for (const [id, login] of players) {
    const { rows: [placed] } = await db.query("SELECT 1 FROM collector.temple_entries WHERE temple_id=$1 AND player_id=$2 AND status='placed'", [session.id, id])
    if (placed) continue
    const { rows: [known] } = await db.query('SELECT 1 FROM collector.owned_cards WHERE player_id=$1 LIMIT 1', [id])
    if (!known) await db.query('SELECT * FROM collector.open_packs_at($1,$2,$3,3,$4)', ['test-' + randomUUID(), id, login, new Date()])
    const { rows: [card] } = await db.query(`SELECT o.uid, o.foil FROM collector.owned_cards o
      WHERE o.player_id=$1 AND o.quantity>o.reserved ORDER BY md5(o.uid::text || $1) LIMIT 1`, [id])
    if (!card) { console.warn(login, 'has no card'); continue }
    await db.query('SELECT collector.temple_place($1,$2,$3,$4)', [id, session.id, card.uid, card.foil])
      .catch(error => console.warn(login, error.message))
  }
  const { rows: [{ count }] } = await db.query("SELECT count(*)::int AS count FROM collector.temple_entries WHERE temple_id=$1 AND status='placed'", [session.id])
  console.log(`Temple ${session.id}: ${count} cartes posées · http://streamer.localhost:3000/temple/${session.id}`)
} finally {
  await db.end()
}
