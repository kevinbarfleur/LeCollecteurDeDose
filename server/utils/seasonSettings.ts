export interface SeasonSettings {
  altar_open: boolean
  activity_visible: boolean
  maintenance: boolean
  chat_boosters: boolean | null
  chat_vaals: boolean | null
  chat_events: boolean | null
}

const defaults: SeasonSettings = {
  altar_open: true,
  activity_visible: true,
  maintenance: false,
  chat_boosters: null,
  chat_vaals: null,
  chat_events: null,
}

export async function seasonSettings(): Promise<SeasonSettings> {
  if (!process.env.DATABASE_URL) return defaults
  try {
    const { rows } = await seasonDb().query<SeasonSettings>(
      'SELECT altar_open,activity_visible,maintenance,chat_boosters,chat_vaals,chat_events FROM collector.admin_settings WHERE singleton',
    )
    return rows[0] ?? defaults
  } catch (error) {
    // Older deployments keep playing while the admin migration is rolled out.
    if ((error as { code?: string }).code === '42P01') return defaults
    throw error
  }
}
