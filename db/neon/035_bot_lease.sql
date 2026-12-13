-- Who runs the Twitch bot, and whether it is still alive (twitch-bot/season-bot-instance.mjs).
--
-- The bot's hold on its channel is an advisory lock on a connection of its own: two bots never act at
-- once. The lock alone says neither who holds it nor whether its holder still lives: a PC put to sleep
-- or cut from the network leaves its session open on the server, the lock with it, until the server
-- notices (seventeen minutes on December 13, 2026), and nobody else could start the bot meanwhile.
--
-- The bot holding the lock writes its lease here on that same connection: which session holds it, on
-- which PC, and a sign of life every ten seconds. A bot that finds the lock taken reads the lease: its
-- own former session or a former run of the same PC is closed and the lock taken back; another PC
-- silent for a minute is gone and the bot takes over; another PC alive keeps the channel. The admin's
-- bot tab reads it to say where the bot runs.
CREATE TABLE IF NOT EXISTS collector.bot_lease (
  channel text PRIMARY KEY CHECK (channel ~ '^[a-z0-9_]{1,25}$'),
  -- One run of the bot (a random id), and the place it runs from: the PC, its Windows account, and
  -- whether it is the desktop app or a terminal
  instance uuid NOT NULL,
  seat text NOT NULL CHECK (char_length(seat) BETWEEN 1 AND 120),
  host text NOT NULL CHECK (char_length(host) BETWEEN 1 AND 64),
  version text CHECK (char_length(version) <= 32),
  -- The server's session that holds the lock: its number, and when it started (numbers are reused)
  pid integer NOT NULL,
  backend_start timestamptz,
  acquired_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  heartbeat_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
