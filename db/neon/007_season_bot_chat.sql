ALTER TABLE collector.admin_bot_status ADD COLUMN IF NOT EXISTS automatic_events_enabled boolean;

CREATE TABLE IF NOT EXISTS collector.chat_command_receipts (
  message_id text PRIMARY KEY CHECK (char_length(message_id) BETWEEN 1 AND 128),
  handled_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX IF NOT EXISTS chat_command_receipts_time ON collector.chat_command_receipts(handled_at);
REVOKE ALL ON collector.chat_command_receipts FROM PUBLIC;
