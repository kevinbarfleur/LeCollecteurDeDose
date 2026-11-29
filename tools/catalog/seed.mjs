import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const root = new URL('../../', import.meta.url)
const cards = JSON.parse(await readFile(new URL('catalog-data/cards.json', root), 'utf8'))
const schema = await readFile(new URL('db/neon/001_sets.sql', root), 'utf8')
const rules = []
for (const card of cards) {
  for (const image of new Set([card.gameData.img, card.gameData.foilImg])) {
    if (!/^\/catalog\/(art\/[a-f0-9]{64}\.(gif|webp|png|jpg)|missing\.png)$/.test(image)) throw Error('Invalid art for ' + card.id)
    await stat(fileURLToPath(new URL('public' + image, root)))
  }
  rules.push({ uid: card.uid, slug: card.id, set_id: card.setId, tier: card.tier, weight: card.gameData.weight })
}
if (!process.env.DATABASE_URL_UNPOOLED) throw Error('Set DATABASE_URL_UNPOOLED for migrations')
const db = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED })
await db.connect()
try {
  await db.query('BEGIN')
  await db.query("SELECT pg_advisory_xact_lock(hashtext('collector:catalog-seed'))")
  await db.query(schema)
  await db.query(`INSERT INTO collector.sets VALUES ('poe1','Path of Exile',false),
    ('poe2','Path of Exile 2',false),('community','Easter eggs',true) ON CONFLICT DO NOTHING`)
  await db.query("INSERT INTO collector.season VALUES (true,'poe2') ON CONFLICT DO NOTHING")
  // Import new cards only. Editorial changes to weights, eligibility and tiers survive every refresh.
  const payload = [JSON.stringify(rules)]
  const incoming = 'jsonb_to_recordset($1::jsonb) AS r(uid integer, slug text, set_id text, tier text, weight numeric)'
  const clash = await db.query(`SELECT r.slug FROM ${incoming} JOIN collector.cards c ON c.uid=r.uid OR c.slug=r.slug
    WHERE (c.uid,c.slug,c.set_id) IS DISTINCT FROM (r.uid,r.slug,r.set_id) LIMIT 1`, payload)
  if (clash.rowCount) throw Error('Catalogue identity conflict: ' + clash.rows[0].slug)
  await db.query(`INSERT INTO collector.cards(uid,slug,set_id,tier,weight) SELECT * FROM ${incoming}
    ON CONFLICT (uid) DO NOTHING`, payload)
  await db.query('COMMIT')
  console.log('Validated and seeded', rules.length, 'cards.')
} catch (error) {
  await db.query('ROLLBACK')
  throw error
} finally {
  await db.end()
}
