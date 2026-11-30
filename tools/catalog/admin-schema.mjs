import { readFile } from 'node:fs/promises'

const sql = await readFile(new URL('../../db/neon/003_season_admin.sql', import.meta.url), 'utf8')

export async function installAdminSchema(db, { siteRole, botRole } = {}) {
  await db.query(sql)
  if (siteRole) {
    const role = db.escapeIdentifier(siteRole)
    await db.query('GRANT SELECT ON collector.admin_settings,collector.card_descriptors,collector.card_art TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.admin_summary(),collector.admin_player(text),collector.admin_backup(uuid),collector.admin_apply(text,uuid,text,jsonb,text,text,bytea) TO ' + role)
  }
  if (botRole) {
    const role = db.escapeIdentifier(botRole)
    await db.query('GRANT SELECT ON collector.admin_settings,collector.card_descriptors,collector.admin_quota_bonus TO ' + role)
    await db.query('GRANT SELECT,INSERT,UPDATE ON collector.admin_bot_status TO ' + role)
    await db.query('GRANT SELECT,UPDATE ON collector.admin_event_requests TO ' + role)
  }
}
