-- Two things the site shows, December 16, 2026. Additive: the site and the bot of today keep working.

-- The day's harvest of a player, for the top bar (server/api/sets/nav.get.ts): the boosters and the
-- orbs they can still claim in the chat today (!loot, !boosters, !vaals), the Vaal Priest's bonus of
-- the first claim included, whether each claim is open in the chat, and when the next day begins.
-- The same counts as collector.open_packs and collector.claim_vaals.
CREATE OR REPLACE FUNCTION collector.daily_harvest(p_player text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH day AS (SELECT collector.game_day(statement_timestamp()) AS today),
  claims AS (
    SELECT COALESCE(sum(c.batches),0)::integer AS batches, bool_or(c.batches > 0) AS claimed
    FROM collector.vaal_claims c, day WHERE c.player_id=p_player AND c.period=day.today
  ),
  vaals AS (
    SELECT GREATEST(0, 5 + COALESCE((SELECT q.vaals FROM collector.admin_quota_bonus q, day WHERE q.player_id=p_player AND q.period=day.today),0)
      - claims.batches) AS batches, COALESCE(claims.claimed, false) AS claimed
    FROM claims
  )
  SELECT jsonb_build_object(
    'boosters', collector.remaining_packs(p_player, statement_timestamp()),
    'orbs', vaals.batches * 5
      + CASE WHEN vaals.batches > 0 AND NOT vaals.claimed AND collector.current_ascendancy(p_player)='vaal_priest'
          THEN collector.setting('priest.daily_bonus')::integer ELSE 0 END,
    -- A claim left to the bot's own default in the admin (null) is what the bot says it does
    'boostersOpen', COALESCE(s.chat_boosters, b.boosters_enabled, true) AND NOT s.maintenance,
    'vaalsOpen', COALESCE(s.chat_vaals, b.vaals_enabled, true) AND NOT s.maintenance,
    'resetAt', ((SELECT today FROM day) + 1)::timestamp AT TIME ZONE 'Europe/Paris')
  FROM vaals CROSS JOIN collector.admin_settings s LEFT JOIN collector.admin_bot_status b ON b.singleton
  WHERE s.singleton
$$;
REVOKE ALL ON FUNCTION collector.daily_harvest(text) FROM PUBLIC;

-- The Twitch pictures of the ladder's exiles (server/utils/twitchAvatars.ts): asked of Twitch for
-- the accounts it lacks, then kept a few days. An account is its Twitch id, or its login for a
-- season-1 name that no account holds today. A null picture: Twitch knows no such account.
CREATE TABLE IF NOT EXISTS collector.twitch_avatars (
  account text PRIMARY KEY CHECK (account ~ '^(id:[0-9]{1,20}|login:[a-z0-9_]{1,25})$'),
  url text CHECK (url IS NULL OR url LIKE 'https://static-cdn.jtvnw.net/%'),
  fetched_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
