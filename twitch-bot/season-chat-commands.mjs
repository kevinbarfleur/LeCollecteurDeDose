import { claimDailyChatBoosters } from './chat-boosters.mjs'
import { claimChatVaals } from './chat-vaals.mjs'

const site = 'https://le-collecteur-de-dose.vercel.app'
const publicCommands = new Set(['booster', 'vaals', 'vaal', 'collection', 'stats', 'ping', 'ladder', 'classement', 'vaalorb', 'aide'])

export function parseSeasonCommand(message) {
  const match = /^!([a-z]+)(?:\s+(.+))?$/i.exec(message.trim())
  const name = match?.[1].toLowerCase()
  if (name && publicCommands.has(name)) return { name, args: match[2]?.trim() ?? '' }
}

async function playerSummary(db, tags, args, command) {
  const lookup = args.toLowerCase().replace(/^@/, '')
  if (args && !/^[a-z0-9_]{1,25}$/.test(lookup)) return `Usage : !${command} [pseudo Twitch].`
  const { rows: [player] } = await db.query(`
    SELECT twitch_id,login,vaal_orbs FROM collector.players
    WHERE CASE WHEN $1::text IS NULL THEN login=$2 ELSE twitch_id=$1 END
    ORDER BY login_observed_at DESC,twitch_id LIMIT 1
  `, [args ? null : tags['user-id'], lookup])
  if (!player) return args ? 'Aucun joueur trouvé pour ce pseudo.' : `Ta réserve contient 0 orbe de Vaal. Utilise !booster pour commencer ta collection.`
  if (command === 'vaal') {
    return `${player.login} a ${player.vaal_orbs} orbe${player.vaal_orbs === 1 ? '' : 's'} de Vaal en réserve.`
  }
  const { rows: [stats] } = await db.query(`
    WITH active AS (SELECT active_set FROM collector.season WHERE singleton), quantities AS (
      SELECT uid,quantity,foil FROM collector.inventory WHERE player_id=$1 AND quantity>0
      UNION ALL SELECT uid,quantity,false FROM collector.synthesised_inventory WHERE player_id=$1
    )
    SELECT COALESCE(sum(q.quantity),0)::int AS cards,
      COALESCE(sum(q.quantity) FILTER (WHERE q.foil),0)::int AS foils,
      (SELECT COALESCE(sum(o.packs),0)::int FROM collector.openings o JOIN active a ON a.active_set=o.set_id WHERE o.player_id=$1) AS packs
    FROM quantities q JOIN collector.cards c USING (uid) JOIN collector.sets s ON s.id=c.set_id
    JOIN active a ON s.shared OR c.set_id=a.active_set
  `, [player.twitch_id])
  const packs = command === 'stats' ? ` · ${stats.packs} boosters ouverts` : ''
  return `${player.login} · ${stats.cards} cartes, dont ${stats.foils} brillantes${packs} · ${player.vaal_orbs} orbes de Vaal.`
}

async function answer(db, names, tags, { name, args }, settings) {
  const prefix = '@' + tags.username + ' '
  if (name === 'booster') {
    if (!settings.boosters) return prefix + 'La commande !booster est désactivée.'
    if (args && args.toLowerCase() !== 'all') return prefix + 'Tape !booster pour ouvrir tous tes boosters restants.'
    return claimDailyChatBoosters(db, names, tags, '!booster')
  }
  if (name === 'vaals') {
    if (!settings.vaals) return prefix + 'La commande !vaals est désactivée. !vaal affiche ta réserve.'
    if (args && !/^([1-5]|all)$/i.test(args)) return prefix + 'Usage : !vaals [1 à 5 ou all].'
    return claimChatVaals(db, tags, args ? '!vaals ' + args : '!vaals')
  }
  if (name === 'vaal' || name === 'collection' || name === 'stats') {
    return prefix + await playerSummary(db, tags, args, name)
  }
  if (name === 'ping') return 'Pong !'
  if (name === 'ladder' || name === 'classement') return '🏛️ Classement : ' + site + '/ladder'
  if (name === 'vaalorb') return prefix + 'Pour appliquer un orbe à une carte, ouvre l’Autel : ' + site + '/altar'
  return prefix + '!booster · !vaals [1–5 ou all] · !vaal [pseudo] · !collection [pseudo] · !stats [pseudo] · !classement · !ping'
}

export async function runSeasonChatCommand(pool, names, tags, command, settings) {
  if (!/^[\w-]{1,128}$/.test(tags.id ?? '') || !/^\d+$/.test(tags['user-id'] ?? '') || !/^[a-z\d_]{1,25}$/i.test(tags.username ?? '')) return
  if (settings.maintenance) return
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const receipt = await db.query(`
      INSERT INTO collector.chat_command_receipts(message_id)
      SELECT $1 WHERE CASE $2
        WHEN 'booster' THEN NOT EXISTS (SELECT 1 FROM collector.openings WHERE event_id=$1)
        WHEN 'vaals' THEN NOT EXISTS (SELECT 1 FROM collector.vaal_claims WHERE event_id='chat:' || $1)
        ELSE true
      END ON CONFLICT DO NOTHING
    `, [tags.id, command.name])
    let reply
    if (receipt.rowCount) reply = await answer(db, names, tags, command, settings)
    await db.query('COMMIT')
    return reply
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    db.release()
  }
}
