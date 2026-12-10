-- Beta testers: Twitch accounts that may enter the site before it opens, as ordinary players. They
-- have no admin power: the admin pages still require a season admin.
CREATE TABLE IF NOT EXISTS collector.prelaunch_testers (
  twitch_id text PRIMARY KEY CHECK (twitch_id ~ '^[0-9]{1,25}$'),
  login text CHECK (login IS NULL OR login ~ '^[a-z0-9_]{1,25}$'),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 120),
  granted_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
