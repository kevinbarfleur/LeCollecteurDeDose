import type { GameSetting } from '~/types/seasonAdmin'

type Queryable = { query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> }

/** Every tunable number of the game, in the order of the admin view. */
export async function readGameSettings(db: Queryable) {
  const { rows } = await db.query<GameSetting>(`
    SELECT s.key,s.section,s.label,s.help,s.unit,s.total_group AS "totalGroup",s.value::float8 AS value,s.default_value::float8 AS "defaultValue",
      s.minimum::float8 AS minimum,s.maximum::float8 AS maximum,s.updated_at AS "updatedAt",s.updated_by AS "updatedBy",
      COALESCE(a.login,p.login) AS "updatedByLogin"
    FROM collector.game_settings s
    LEFT JOIN collector.season_admin_accounts a ON a.twitch_id=s.updated_by
    LEFT JOIN collector.players p ON p.twitch_id=s.updated_by
    ORDER BY s.section,s.position`)
  return rows
}

export function validGameSettingValues(values: unknown): values is Record<string, number> {
  if (!values || typeof values !== 'object' || Array.isArray(values)) return false
  const entries = Object.entries(values)
  return entries.length > 0 && entries.length <= 60 && entries.every(([key, value]) =>
    /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(key) && typeof value === 'number' && Number.isFinite(value))
}

/** Changes several settings in one audited request; a refusal becomes a readable message. */
export async function writeGameSettings(db: Queryable, actor: string, requestId: string, values: Record<string, number>) {
  try {
    const { rows } = await db.query<{ result: { updated: number, changes: Record<string, { from: number, to: number }> } }>(
      'SELECT collector.admin_set_game_settings($1,$2,$3) AS result', [actor, requestId, values])
    return rows[0]!.result
  } catch (error) {
    const { code, message = '' } = error as { code?: string, message?: string }
    if (code !== '22023') throw error
    throw createError({ statusCode: 409, statusMessage:
      message.includes('total 100') ? wording('seasonAdmin.errors.gameSettings.total')
        : message.includes('below the stake') ? wording('seasonAdmin.errors.gameSettings.stake')
        : message.includes('Atlas') ? wording('seasonAdmin.errors.gameSettings.atlas')
          : message.includes('Conflicting') ? wording('seasonAdmin.errors.gameSettings.conflict')
            : wording('seasonAdmin.errors.gameSettings.outOfBounds') })
  }
}
