import { readFile } from 'node:fs/promises'

const sql = await Promise.all(['003_season_admin.sql', '004_season_event_messages.sql', '005_season_admin_roles.sql', '006_season_admin_overview.sql', '007_season_bot_chat.sql', '008_altar_outcomes.sql', '009_game_settings.sql', '010_escrow.sql', '011_temple.sql', '012_no_balls.sql', '013_ascendancies.sql', '014_trades.sql', '015_gambler_explorer.sql', '016_temple_room.sql', '017_bot_lines.sql', '018_priest_hold.sql', '019_gambler_losses.sql', '020_plain_bot_lines.sql', '021_priest_claim_bonus.sql', '022_karui_last_break.sql', '023_admin_player_sheet.sql', '024_admin_season_two.sql', '025_admin_journal.sql', '026_settings_notify.sql', '027_prelaunch_testers.sql', '028_trade_withdraw_taken.sql', '029_test_outcome.sql', '030_test_entry.sql', '031_opening_reveal.sql', '032_ops_log.sql', '033_temple_closed_notice.sql', '034_temple_host_opener.sql', '035_bot_lease.sql', '036_corrupted_cards.sql', '037_season_archives.sql', '038_private_orb_balance.sql', '039_no_orbs_in_chat.sql', '040_daily_harvest_and_avatars.sql', '041_event_gifts.sql', '042_admin_event_gifts.sql', '043_gift_until_january_8.sql']
  .map(file => readFile(new URL('../../db/neon/' + file, import.meta.url), 'utf8')))

export async function installAdminSchema(db, { siteRole, botRole } = {}) {
  for (const migration of sql) await db.query(migration)
  if (siteRole) {
    const role = db.escapeIdentifier(siteRole)
    await db.query('GRANT SELECT ON collector.admin_settings,collector.card_descriptors,collector.card_art,collector.admin_event_messages,collector.season_admin_accounts TO ' + role)
    await db.query('GRANT SELECT ON collector.game_settings,collector.owned_cards,collector.escrow TO ' + role)
    await db.query('GRANT SELECT ON collector.prelaunch_testers TO ' + role)
    // The openings of the Coffre (server/utils/openings.ts) read these directly: without them the site's
    // role was refused, and every opening page failed in production (December 11, 2026).
    await db.query('GRANT SELECT(event_id,player_id,packs,opened_at) ON collector.openings TO ' + role)
    await db.query('GRANT SELECT(event_id,pack,slot,uid,foil) ON collector.draws TO ' + role)
    await db.query('GRANT SELECT(temple_id,source,no_balls_before,no_balls_after,blocked_outcome,reprieve_id,ward_id) ON collector.corruptions TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.ascendancy_state(text),collector.choose_ascendancy(text,uuid,text),collector.admin_set_ascendancy(text,uuid,text,text),collector.karui_buy_shield(text,uuid),collector.priest_redeem(text,uuid,uuid),collector.priest_save(text,uuid,uuid),collector.priest_release(text,uuid),collector.priest_hold(text),collector.karui_last_break(text) TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.admin_player_sheet(text),collector.admin_player_power(text,uuid,text,text,jsonb) TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.admin_season_pulse(),collector.admin_temples(),collector.admin_temple_cancel(text,uuid,text),collector.admin_market(),collector.admin_journal(integer) TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.trade_market(text),collector.trade_offer_create(text,uuid,integer),collector.trade_offer_withdraw(text,uuid),collector.trade_offer_accept(text,uuid,uuid,integer) TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.no_balls_status(text) TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.gambler_state(text),collector.gambler_spin(text,uuid),collector.explorer_state(text),collector.explorer_buy_pack(text,uuid),collector.explorer_craft(text,uuid,text,integer,boolean),collector.admin_ascendancy_content(),collector.admin_set_effect_pool(text,uuid,text,jsonb),collector.admin_set_explorer_content(text,uuid,jsonb,jsonb) TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.admin_set_game_settings(text,uuid,jsonb) TO ' + role)
    // A player saw their opening: the bot may react in the chat (db/neon/031).
    await db.query('GRANT EXECUTE ON FUNCTION collector.reveal_opening(text,text) TO ' + role)
    // The operations log (db/neon/032): the site writes its operations and reads the journal.
    await db.query('GRANT SELECT,INSERT ON collector.ops_log TO ' + role)
    await db.query('GRANT USAGE ON SEQUENCE collector.ops_log_id_seq TO ' + role)
    await db.query('GRANT SELECT ON collector.admin_bot_status TO ' + role)
    // Where the bot runs, for the bot tab (db/neon/035)
    await db.query('GRANT SELECT ON collector.bot_lease TO ' + role)
    // The corrupted cards and the series of « rien », for the Coffre and the Altar (db/neon/036)
    await db.query('GRANT SELECT ON collector.corrupted_inventory,collector.vaal_streaks TO ' + role)
    await db.query('GRANT SELECT(corrupted,streak) ON collector.corruptions TO ' + role)
    // The seasons and the archive of season 1, for the ladder, the steles and the Coffre (db/neon/037)
    await db.query('GRANT SELECT ON collector.seasons,collector.archive_players,collector.archive_cards TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.ladder_marks(),collector.exile_feats(text) TO ' + role)
    // A stele finds an exile by login, the latest seen first when two accounts held it (server/utils/exileIdentity.ts)
    await db.query('GRANT SELECT(login_observed_at) ON collector.players TO ' + role)
    // The panel of activity shows every chat event under its own sign and tone (Twitch tab)
    await db.query('GRANT SELECT(scenario) ON collector.chat_events TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.admin_set_ascendancy_lines(text,uuid,text,text[]) TO ' + role)
    await db.query('GRANT SELECT ON collector.ascendancy_lines TO ' + role)
    // The top bar (server/api/sets/nav.get.ts): whether the Temple is live, and the ascendancy worn
    // (collector.current_ascendancy runs with the rights of the site).
    await db.query('GRANT SELECT(status) ON collector.temples TO ' + role)
    await db.query('GRANT SELECT ON collector.player_ascendancies TO ' + role)
    // The day's harvest in the top bar, and the exiles' Twitch pictures on the ladder (db/neon/040)
    await db.query('GRANT EXECUTE ON FUNCTION collector.daily_harvest(text) TO ' + role)
    await db.query('GRANT SELECT,INSERT,UPDATE ON collector.twitch_avatars TO ' + role)
    // The gifts of the events: the one waiting, the choice, and the cards they gave (db/neon/041)
    await db.query('GRANT SELECT ON collector.event_gift_claims TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.event_gift_waiting(text),collector.event_gift_state(text),collector.claim_event_gift(text,text,text) TO ' + role)
    // The same gifts in the admin: the choices, and closing one for a while (db/neon/042)
    await db.query('GRANT EXECUTE ON FUNCTION collector.admin_event_gifts(),collector.admin_event_gift_pause(text,uuid,text,boolean) TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.temple_open(text,uuid),collector.temple_place(text,text,integer,boolean),collector.temple_close(text,text),collector.temple_cancel(text,text),collector.temple_sacrifice(text,text,uuid,integer,boolean),collector.temple_view(text),collector.temple_list(integer) TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.admin_summary(),collector.admin_overview(),collector.admin_player(text),collector.admin_backup(uuid),collector.admin_apply(text,uuid,text,jsonb,text,text,bytea),collector.admin_set_event_messages(text,uuid,text,text,text[]),collector.record_season_twitch_account(text,text),collector.admin_set_role(text,uuid,text,text,text,text[]) TO ' + role)
  }
  if (botRole) {
    const role = db.escapeIdentifier(botRole)
    await db.query('GRANT SELECT ON collector.admin_settings,collector.card_descriptors,collector.admin_quota_bonus,collector.admin_event_messages TO ' + role)
    await db.query('GRANT SELECT ON collector.game_settings,collector.owned_cards TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.temple_view(text) TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.no_balls_status(text),collector.no_balls_multiplier(text,timestamptz),collector.reserve_no_balls_taunt(text,text,text) TO ' + role)
    // Booster openings (open_packs_at) start the gauge with the bot's own rights.
    await db.query('GRANT SELECT,INSERT ON collector.no_balls TO ' + role)
    await db.query('GRANT SELECT ON collector.altar_closures TO ' + role)
    // Vaal claims read the ascendancy (Priest bonus); chat events consume Karui shields.
    await db.query('GRANT SELECT ON collector.player_ascendancies TO ' + role)
    // The lines the admin edits: No Balls taunts and the Priest's !vaals (db/neon/024).
    await db.query('GRANT SELECT ON collector.ascendancy_lines TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.karui_absorb(text,text),collector.ward_absorb(text,integer,boolean,text) TO ' + role)
    await db.query('GRANT SELECT,INSERT,UPDATE ON collector.admin_bot_status TO ' + role)
    await db.query('GRANT SELECT,UPDATE ON collector.admin_event_requests TO ' + role)
    // The operations log (db/neon/032): the bot writes what it does, and purges what is 30 days old.
    await db.query('GRANT INSERT ON collector.ops_log TO ' + role)
    await db.query('GRANT USAGE ON SEQUENCE collector.ops_log_id_seq TO ' + role)
    await db.query('GRANT EXECUTE ON FUNCTION collector.ops_log_purge() TO ' + role)
    await db.query('GRANT SELECT,INSERT,DELETE ON collector.chat_command_receipts TO ' + role)
    // The lease of the bot that holds the channel (db/neon/035)
    await db.query('GRANT SELECT,INSERT,UPDATE,DELETE ON collector.bot_lease TO ' + role)
    // The corrupted cards: the bot reads them (they are owned), and never writes them (db/neon/036)
    await db.query('GRANT SELECT ON collector.corrupted_inventory TO ' + role)
  }
}
