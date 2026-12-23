import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import pg from 'pg'
import { databaseConnection } from '../../twitch-bot/database-address.mjs'
import { installAdminSchema } from './admin-schema.mjs'

const root = new URL('../../', import.meta.url)
const cards = JSON.parse(await readFile(new URL('catalog-data/cards.json', root), 'utf8'))
const schema = await readFile(new URL('db/neon/001_sets.sql', root), 'utf8')
const altarSchema = await readFile(new URL('db/neon/002_season_altar.sql', root), 'utf8')
const reviewedRanks = JSON.parse(await readFile(new URL('tools/catalog/poe2-ranks.json', root), 'utf8'))
const rules = []
for (const card of cards) {
  for (const image of new Set([card.gameData.img, card.gameData.foilImg])) {
    if (!/^\/catalog\/(art\/[a-f0-9]{64}\.(gif|webp|png|jpg)|missing\.png)$/.test(image)) throw Error('Invalid art for ' + card.id)
    await stat(fileURLToPath(new URL('public' + image, root)))
  }
  rules.push({ uid: card.uid, slug: card.id, set_id: card.setId, tier: card.tier, weight: card.gameData.weight })
}
if (!process.env.DATABASE_URL_UNPOOLED) throw Error('Set DATABASE_URL_UNPOOLED for migrations')
const db = new pg.Client(databaseConnection(process.env.DATABASE_URL_UNPOOLED))
await db.connect()
try {
  await db.query('BEGIN')
  await db.query("SELECT pg_advisory_xact_lock(hashtext('collector:catalog-seed'))")
  await db.query(schema)
  await db.query(altarSchema)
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
  // Promote a reviewed rank only over its original, provisional settings.
  const corrections = rules.filter(rule => Object.hasOwn(reviewedRanks, rule.slug)).map(rule => {
    const percentile = createHash('sha256').update(rule.slug).digest()[4] * 100 / 256
    const old = percentile < 6 ? ['T0', .05] : percentile < 18 ? ['T1', .1] : percentile < 48 ? ['T2', .25] : ['T3', .6]
    return { ...rule, old_tier: old[0], old_weight: old[1] }
  })
  if (corrections.length !== Object.keys(reviewedRanks).length ||
    corrections.some(rule => rule.set_id !== 'poe2' || rule.tier !== reviewedRanks[rule.slug].tier)) {
    throw Error('Reviewed PoE 2 ranks do not match the catalogue snapshot')
  }
  await db.query(`UPDATE collector.cards c SET tier=r.tier, weight=r.weight
    FROM jsonb_to_recordset($1::jsonb) AS r(uid integer, tier text, weight numeric, old_tier text, old_weight numeric)
    WHERE c.uid=r.uid AND c.set_id='poe2' AND (c.tier,c.weight)=(r.old_tier,r.old_weight)
      AND (c.tier,c.weight) IS DISTINCT FROM (r.tier,r.weight)`, [JSON.stringify(corrections)])
  if (process.env.COLLECTEUR_SITE_ROLE) {
    const siteRole = db.escapeIdentifier(process.env.COLLECTEUR_SITE_ROLE)
    await db.query(`
      GRANT SELECT ON collector.season,collector.synthesised_inventory TO ${siteRole};
      GRANT SELECT(twitch_id,login,vaal_orbs) ON collector.players TO ${siteRole};
      GRANT SELECT(replay_id,player_id,set_id,uid,foil,outcome,result_uid,created_at) ON collector.corruptions TO ${siteRole};
      GRANT SELECT(id,summary,applied_at) ON collector.chat_events TO ${siteRole};
      GRANT EXECUTE ON FUNCTION collector.corrupt_card(text,uuid,integer,boolean) TO ${siteRole};
    `)
  }
  await installAdminSchema(db, { siteRole: process.env.COLLECTEUR_SITE_ROLE, botRole: process.env.COLLECTEUR_BOT_ROLE })
  await db.query('COMMIT')
  console.log('Validated and seeded', rules.length, 'cards.')
} catch (error) {
  await db.query('ROLLBACK')
  throw error
} finally {
  await db.end()
}
