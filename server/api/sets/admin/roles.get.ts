import { protectedSeasonAdmins, requireSeasonAdmin, seasonOwnerTwitchId, seasonTwitchIdPattern } from '~/server/utils/seasonAdmin'
import type { SeasonAdminAccount } from '~/types/seasonAdmin'

export default defineEventHandler(async event => {
  const actor = await requireSeasonAdmin(event)
  const protectedIds = protectedSeasonAdmins()
  const lookup = getQuery(event).twitchId
  if (lookup !== undefined && (typeof lookup !== 'string' || !seasonTwitchIdPattern.test(lookup))) {
    throw createError({ statusCode: 400, statusMessage: wording('seasonAdmin.errors.invalidTwitchId') })
  }
  const ids = typeof lookup === 'string' ? [lookup] : protectedIds
  const { rows } = await seasonDb().query<Omit<SeasonAdminAccount, 'role'>>(lookup ? `
    SELECT coalesce(a.twitch_id,p.twitch_id) AS "twitchId",coalesce(a.login,p.login) AS login,
      a.granted_at AS "grantedAt",coalesce(a.note,'') AS note
    FROM unnest($1::text[]) AS requested(id)
    LEFT JOIN collector.season_admin_accounts a ON a.twitch_id=requested.id
    LEFT JOIN collector.players p ON p.twitch_id=requested.id
    WHERE a.twitch_id IS NOT NULL OR p.twitch_id IS NOT NULL` : `
    SELECT ids.id AS "twitchId",coalesce(a.login,p.login) AS login,a.granted_at AS "grantedAt",coalesce(a.note,'') AS note
    FROM (SELECT unnest($1::text[]) AS id UNION
          SELECT twitch_id FROM collector.season_admin_accounts WHERE granted_at IS NOT NULL) ids
    LEFT JOIN collector.season_admin_accounts a ON a.twitch_id=ids.id
    LEFT JOIN collector.players p ON p.twitch_id=ids.id
    ORDER BY ids.id`, [ids])
  const accounts: SeasonAdminAccount[] = rows.map(row => ({
    ...row,
    role: row.twitchId === seasonOwnerTwitchId ? 'owner' : protectedIds.includes(row.twitchId) ? 'configured'
      : row.grantedAt ? 'admin' : 'player',
  }))
  const roleOrder = { owner: 0, configured: 1, admin: 2, player: 3 }
  accounts.sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || (a.login ?? a.twitchId).localeCompare(b.login ?? b.twitchId))
  return { actor, accounts }
})
