-- The answer to !vaals no longer says a player's reserve of orbs in the chat: the others have no need
-- to know it (decision of December 13, 2026). The token {balance} leaves the line of the Vaal Priest, and
-- its stored lines lose their « Réserve : {balance} ». The player reads their reserve on the site.

CREATE OR REPLACE FUNCTION collector.bot_line_tokens(p_kind text)
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_kind
    WHEN 'karui_shield' THEN ARRAY['username']
    WHEN 'explorer_ward' THEN ARRAY['username']
    WHEN 'no_balls_orbs' THEN ARRAY['count']
    WHEN 'no_balls_gauge' THEN ARRAY['level','points']
    WHEN 'priest_claim' THEN ARRAY['count','bonus']
  END
$$;

-- Every stored line of the Priest without its reserve: the sentence that names {balance} (« Réserve :
-- {balance}. ») is cut. A line that would be left empty, or equal to another, is simply removed (the
-- bot then says another line, or the dictionary's).
INSERT INTO collector.ascendancy_lines(kind,line)
  SELECT DISTINCT 'priest_claim', cleaned FROM (
    SELECT btrim(regexp_replace(line, '\s*[^.!?]*\{balance\}[^.!?]*[.!?]?', '', 'g')) AS cleaned
    FROM collector.ascendancy_lines WHERE kind = 'priest_claim' AND line LIKE '%{balance}%'
  ) lines WHERE cleaned <> ''
  ON CONFLICT (kind, line) DO NOTHING;
DELETE FROM collector.ascendancy_lines WHERE kind = 'priest_claim' AND line LIKE '%{balance}%';
