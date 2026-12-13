import { scenarios } from './season-scenarios.mjs'

/**
 * Who an event may land on. A player touched in the last 4 hours is protected, except when an admin
 * names them: the admin's choice wins over the protection.
 */
export function eligibleCandidates(candidates, historyById, target) {
  return candidates.filter(candidate => (target && candidate.login === target) || !historyById.get(candidate.id)?.protected)
}

export function rankParticipants(players, random = Math.random) {
  return players.map(player => ({ player, tie: random() }))
    .sort((a, b) => a.player.recent - b.player.recent || b.player.spoken - a.player.spoken || a.tie - b.tie)
    .map(({ player }) => player)
}

/**
 * The cards a plan takes from a player: those they lose for good (their collection shrinks) and
 * the foils that lose their shine. A swap or a new foil is not a threat.
 */
export function threatenedCards(plan, player) {
  const mine = plan.changes.filter(change => change.player.id === player.id)
  const shrinks = mine.reduce((total, change) => total + change.delta, 0) < 0
  const threatened = new Set()
  for (const change of mine) {
    if (change.delta >= 0) continue
    const dulled = change.stack.variant === 'foil' && mine.some(other =>
      other.delta > 0 && other.stack.uid === change.stack.uid && other.stack.variant === 'normal')
    if (shrinks || dulled) threatened.add(change.stack.uid)
  }
  const losesOrb = (plan.orbs ?? 0) < 0 && plan.players[0]?.id === player.id
  return { threatened, losesOrb }
}

/**
 * The cards a plan destroys or takes from a player for good: an Explorer's ward can save them.
 * Losing the shine is not a destruction, and a synthesised card cannot be warded.
 */
export function lostCards(plan, player) {
  const { threatened } = threatenedCards(plan, player)
  const mine = plan.changes.filter(change => change.player.id === player.id)
  return mine.filter(change => change.delta < 0 && threatened.has(change.stack.uid) && change.stack.variant !== 'synthesised'
    && !mine.some(other => other.delta > 0 && other.stack.uid === change.stack.uid))
    .map(change => ({ uid: change.stack.uid, foil: change.stack.variant === 'foil' }))
}

function speak(plan, line, player) {
  const text = line.replaceAll('{username}', player.login)
  plan.text = text
  plan.notices = [{ slot: 'shield', text, values: { username: player.login } }]
}

/**
 * A warded card stays with its owner; then a Karui with a shield keeps everything else a plan
 * threatened. Either way the ancestors (or the runes) speak instead of the event.
 */
async function shieldPlans(db, plans, scenario) {
  for (const plan of plans) {
    for (const player of plan.players) {
      for (const { uid, foil } of lostCards(plan, player)) {
        const { rows: [{ line }] } = await db.query('SELECT collector.ward_absorb($1,$2,$3,$4) AS line', [player.id, uid, foil, 'event:' + scenario])
        if (!line) continue
        plan.changes = plan.changes.filter(change => change.stack.uid !== uid)
        speak(plan, line, player)
      }
      const { threatened, losesOrb } = threatenedCards(plan, player)
      if (!threatened.size && !losesOrb) continue
      const { rows: [{ line }] } = await db.query('SELECT collector.karui_absorb($1,$2) AS line', [player.id, 'event:' + scenario])
      if (!line) continue
      plan.changes = plan.changes.filter(change => !threatened.has(change.stack.uid))
      if (losesOrb) plan.orbs = 0
      speak(plan, line, player)
    }
  }
}

async function applyChanges(db, plan) {
  for (const { player, stack, delta } of plan.changes) {
    const synthesised = stack.variant === 'synthesised'
    if (delta > 0) {
      if (synthesised) {
        await db.query(`INSERT INTO collector.synthesised_inventory VALUES($1,$2,1)
          ON CONFLICT (player_id,uid) DO UPDATE SET quantity=collector.synthesised_inventory.quantity+1`, [player.id, stack.uid])
      } else {
        await db.query(`INSERT INTO collector.inventory(player_id,uid,foil,quantity) VALUES($1,$2,$3,1)
          ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1`, [player.id, stack.uid, stack.variant === 'foil'])
      }
      continue
    }
    // Delete the last copy in one step so the variant's positive-quantity constraint holds.
    const table = synthesised ? 'synthesised_inventory' : 'inventory'
    const variant = synthesised ? '' : ' AND foil=$3'
    const args = synthesised ? [player.id, stack.uid] : [player.id, stack.uid, stack.variant === 'foil']
    const deleted = await db.query(`DELETE FROM collector.${table} WHERE player_id=$1 AND uid=$2${variant} AND quantity=1`, args)
    if (!deleted.rowCount) {
      const updated = await db.query(`UPDATE collector.${table} SET quantity=quantity-1
        WHERE player_id=$1 AND uid=$2${variant} AND quantity>1`, args)
      if (!updated.rowCount) throw Error('Event card no longer available')
    }
  }
  if (plan.orbs || plan.atlas) {
    await db.query(`UPDATE collector.players SET vaal_orbs=vaal_orbs+$2,
      atlas_influence=atlas_influence OR $3 WHERE twitch_id=$1`,
    [plan.players[0].id, plan.orbs ?? 0, plan.atlas ?? false])
  }
}

export async function applySeasonEvent(pool, catalog, { id, channel, scenario, source, candidates, early = false, target, isPresent = () => true }) {
  const definition = Object.hasOwn(scenarios, scenario) ? scenarios[scenario] : undefined
  if (!definition || !candidates.length) return
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    await db.query("SELECT pg_advisory_xact_lock(hashtext('collector:chat:' || $1))", [channel])
    if ((await db.query('SELECT 1 FROM collector.chat_events WHERE id=$1', [id])).rowCount) {
      await db.query('COMMIT')
      return
    }
    const ids = candidates.map(candidate => candidate.id).sort()
    // Every inventory writer takes the same player row lock. Order it for multi-player events.
    await db.query('SELECT twitch_id FROM collector.players WHERE twitch_id=ANY($1) ORDER BY twitch_id FOR NO KEY UPDATE', [ids])
    const { rows: [season] } = await db.query('SELECT active_set FROM collector.season WHERE singleton FOR SHARE')
    const history = await db.query(`SELECT l.player_id, count(*)::integer AS recent,
        bool_or(e.applied_at > now() - interval '4 hours') AS protected
        FROM collector.chat_event_players l JOIN collector.chat_events e ON e.id=l.event_id
        WHERE e.channel=$1 AND e.applied_at > now() - interval '7 days' AND l.player_id=ANY($2)
        GROUP BY l.player_id`, [channel, ids])
    const balances = await db.query('SELECT twitch_id,vaal_orbs,atlas_influence FROM collector.players WHERE twitch_id=ANY($1)', [ids])
    const cards = await db.query(`SELECT c.uid,c.tier,c.weight,c.enabled,d.data AS descriptor FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
        LEFT JOIN collector.card_descriptors d USING(uid)
        WHERE c.set_id=$1 OR s.shared`, [season.active_set])
    // The chat's events touch the cards of the inventory only: never a synthesised or a corrupted card,
    // final cards kept in tables of their own (.suivre/tasks/task-040, decision of December 13, 2026).
    const inventory = await db.query(`SELECT player_id,uid,quantity,CASE WHEN foil THEN 'foil' ELSE 'normal' END AS variant
        FROM collector.inventory WHERE player_id=ANY($1) AND quantity>0`, [ids])
    const historyById = new Map(history.rows.map(row => [row.player_id, row]))
    const balancesById = new Map(balances.rows.map(row => [row.twitch_id, row]))
    const rules = new Map(cards.rows.filter(row => row.descriptor || catalog.has(row.uid)).map(row => [row.uid, { ...(row.descriptor ?? catalog.get(row.uid)), ...row }]))
    const stacks = new Map()
    for (const row of inventory.rows) {
      if (!rules.has(row.uid)) continue
      const playerStacks = stacks.get(row.player_id) ?? []
      playerStacks.push({ ...rules.get(row.uid), ...row })
      stacks.set(row.player_id, playerStacks)
    }
    const players = rankParticipants(eligibleCandidates(candidates, historyById, target).map(candidate => ({
      ...candidate,
      recent: historyById.get(candidate.id)?.recent ?? 0,
      orbs: balancesById.get(candidate.id)?.vaal_orbs ?? 0,
      atlas: balancesById.get(candidate.id)?.atlas_influence ?? false,
      stacks: stacks.get(candidate.id) ?? [],
    })))
    const gifts = [...rules.values()].filter(card => card.enabled)
    const considered = target ? players.filter(player => player.login === target) : players
    const used = new Set()
    const plans = []
    for (const player of considered) {
      if (used.has(player.id)) continue
      const partner = definition.needsPartner ? players.find(other => other.id !== player.id && !used.has(other.id)) : undefined
      const plan = definition.apply(player, gifts, partner)
      if (!plan) continue
      // In a speech window only someone in the least-served group can end the wait.
      if (early && player.spoken !== 2) break
      plans.push(plan)
      plan.players.forEach(person => used.add(person.id))
      if (!definition.group || used.size >= 4 || target) break
    }
    // Automatic Einhar under No Balls: the conversion succeeds with the share of the foil chance
    // the player keeps; otherwise Einhar offers a standard copy of the chosen card.
    if (scenario === 'einhar_approved' && source === 'automatic') {
      for (const plan of plans) {
        const player = plan.players[0]
        const { rows: [{ keep }] } = await db.query('SELECT collector.no_balls_multiplier($1,now())::float8 AS keep', [player.id])
        if (Math.random() < keep) continue
        const { stack } = plan.changes.find(change => change.delta > 0)
        plan.changes = [{ player, stack: { ...stack, variant: 'normal' }, delta: 1 }]
        plan.text = `@${player.login} reçoit une copie standard de ${stack.name}`
        plan.notices = [{ slot: 'copy', text: plan.text, values: { username: player.login, card: stack.name } }]
      }
    }
    if (plans.length && plans.every(plan => plan.players.every(isPresent))) {
      await shieldPlans(db, plans, scenario)
      const summary = plans.map(plan => plan.text).join(' · ')
      await db.query('INSERT INTO collector.chat_events(id,channel,scenario,source,summary) VALUES($1,$2,$3,$4,$5)',
        [id, channel, scenario, source, summary])
      for (const plan of plans) {
        for (const participant of plan.players) {
          await db.query(`INSERT INTO collector.players(twitch_id,login,login_observed_at)
            VALUES($1,$2,statement_timestamp()) ON CONFLICT (twitch_id) DO NOTHING`, [participant.id, participant.login])
          await db.query('INSERT INTO collector.chat_event_players VALUES($1,$2)', [id, participant.id])
        }
        await applyChanges(db, plan)
      }
      await db.query('COMMIT')
      return {
        title: definition.title, summary: plans.map(plan => plan.text),
        plans: plans.map(plan => ({ players: plan.players.map(player => player.id), notices: plan.notices })),
      }
    }
    await db.query('COMMIT')
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}
