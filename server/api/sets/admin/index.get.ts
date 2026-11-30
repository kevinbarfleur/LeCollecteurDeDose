import { scenarios } from '~/twitch-bot/season-scenarios.mjs'
import { cardByUid } from '~/utils/staticCardCatalog'
import type { Card, CardTier } from '~/types/card'

export default defineEventHandler(async event => {
  await requireSeasonAdmin(event)
  const db = seasonDb()
  const query = getQuery(event)
  if (typeof query.player === 'string') {
    const login = query.player.trim().replace(/^@/, '').toLowerCase()
    if (!/^[a-z0-9_]{1,25}$/.test(login)) throw createError({ statusCode: 400, statusMessage: 'Pseudo ou identifiant Twitch invalide' })
    const { rows } = await db.query('SELECT collector.admin_player($1) AS players', [login])
    return { players: rows[0]?.players ?? [] }
  }
  if (typeof query.backup === 'string') {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(query.backup)) throw createError({ statusCode: 400 })
    const { rows } = await db.query('SELECT collector.admin_backup($1) AS backup', [query.backup])
    if (!rows[0]?.backup) throw createError({ statusCode: 404 })
    return { backup: rows[0].backup }
  }
  const { rows } = await db.query('SELECT collector.admin_summary() AS state')
  const state = rows[0].state
  if (query.view === 'overview') return { state }
  const cards = await db.query<{ uid: number, setId: string, tier: CardTier, weight: string, enabled: boolean, descriptor: Card | null }>(
    'SELECT c.uid,c.set_id AS "setId",c.tier,c.weight,c.enabled,d.data AS descriptor FROM collector.cards c LEFT JOIN collector.card_descriptors d USING(uid) WHERE c.set_id=$1 OR c.set_id IN (SELECT id FROM collector.sets WHERE shared) ORDER BY c.uid',
    [state.setId],
  )
  return {
    state,
    scenarios: Object.entries(scenarios as Record<string, { title: string }>).map(([id, value]) => ({ id, title: value.title })),
    cards: cards.rows.flatMap(row => {
      const card = row.descriptor ?? cardByUid.get(row.uid)
      return card ? [{ ...row, descriptor: undefined, ...card, tier: row.tier, enabled: row.enabled, weight: Number(row.weight) }] : []
    }),
  }
})
