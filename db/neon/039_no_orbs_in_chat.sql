-- The chat never says how many orbs a player has (decision of December 14, 2026). The No Balls taunt
-- that follows an opening said « Orbes de Vaal dans la poche : 100 »: its lines lose {count}, and the
-- admin can no longer write it back. The bot of before reads these lines first, so it stops saying
-- the number as soon as this is applied.

CREATE OR REPLACE FUNCTION collector.bot_line_tokens(p_kind text)
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_kind
    WHEN 'karui_shield' THEN ARRAY['username']
    WHEN 'explorer_ward' THEN ARRAY['username']
    WHEN 'no_balls_orbs' THEN ARRAY[]::text[]
    WHEN 'no_balls_gauge' THEN ARRAY['level','points']
    WHEN 'priest_claim' THEN ARRAY['count','bonus']
  END
$$;

-- The stored lines of the taunt that name the number are replaced by lines without it
DELETE FROM collector.ascendancy_lines WHERE kind = 'no_balls_orbs' AND line LIKE '%{count}%';
INSERT INTO collector.ascendancy_lines(kind,line)
SELECT v.kind, v.line FROM (VALUES
  ('no_balls_orbs', 'Des orbes de Vaal qui dorment dans la poche, et toujours rien sur l''Autel.'),
  ('no_balls_orbs', 'Les orbes de Vaal attendent toujours leur moment. L''Autel aussi.')
) AS v(kind, line)
WHERE NOT EXISTS (SELECT 1 FROM collector.ascendancy_lines l WHERE l.kind = v.kind)
ON CONFLICT (kind, line) DO NOTHING;
