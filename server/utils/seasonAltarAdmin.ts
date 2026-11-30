import { createClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import type { Database } from '~/types/database'
import { isSeasonAdmin } from '~/server/utils/seasonAdmin'

export async function isSeasonAltarAdmin(event: H3Event, twitchId: string) {
  if (!/^\d+$/.test(twitchId)) return false
  if (await isSeasonAdmin(event, twitchId)) return true
  const config = useRuntimeConfig(event)
  const configuredAdmins = process.env.ALTAR_ADMIN_TWITCH_IDS
  if (configuredAdmins !== undefined) {
    return configuredAdmins.split(/[\s,]+/).includes(twitchId)
  }

  // Reuse the established admin list when its server credentials are available.
  if (!config.supabaseUrl || !config.supabaseServiceKey) return false
  try {
    const client = createClient<Database>(config.supabaseUrl, config.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data, error } = await client.from('admin_users').select('is_active')
      .eq('twitch_user_id', twitchId).eq('is_active', true).maybeSingle()
    return !error && data?.is_active === true
  } catch {
    return false
  }
}
