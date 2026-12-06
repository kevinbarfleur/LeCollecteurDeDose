import type { GameSetting } from '~/types/seasonAdmin'

type Queryable = { query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> }

/** Every tunable number of the game, in the order of the admin view. */
export async function readGameSettings(db: Queryable) {
  const { rows } = await db.query<GameSetting>(`
    SELECT key,section,label,help,unit,total_group AS "totalGroup",value::float8 AS value,default_value::float8 AS "defaultValue",
      minimum::float8 AS minimum,maximum::float8 AS maximum,updated_at AS "updatedAt",updated_by AS "updatedBy"
    FROM collector.game_settings ORDER BY section,position`)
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
      message.includes('total 100') ? 'Les chances d’un même tirage doivent totaliser 100 %.'
        : message.includes('below the stake') ? 'La mise doit rester au-dessus du gain moyen de la machine du Gambler.'
        : message.includes('Atlas') ? 'Le bonus Atlas ne peut pas dépasser la chance de « rien ».'
          : message.includes('Conflicting') ? 'Cette requête a déjà été utilisée pour d’autres valeurs.'
            : 'Valeur hors des bornes autorisées.' })
  }
}
