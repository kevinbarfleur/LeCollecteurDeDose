-- The bot's default lines for the Karui shield and the Explorer's ward, in the site's plain tone
-- (docs/TON.md). Only a line still equal to its first default is replaced: a line the admin wrote
-- stays as it is.

UPDATE collector.ascendancy_lines AS l SET line = v.new_line
FROM (VALUES
  ('karui_shield', 'Les ancêtres Karui ont dit non. La carte de @{username} ne tombera pas aujourd’hui.', 'Bouclier Karui : la carte de @{username} survit. Pas aujourd’hui, RNG.'),
  ('karui_shield', 'La volonté de Tukohama empêche sa destruction. @{username} garde sa carte.', 'Tukohama a dit non. @{username} garde sa carte.'),
  ('karui_shield', 'Hinekora refuse cette carte : son heure n’est pas venue. @{username} est épargné.', 'Brick évité : le bouclier de @{username} a tout pris.'),
  ('karui_shield', 'Le bouclier de Kaom se lève devant @{username}. Rien ne passe.', 'Kaom bloque. La carte de @{username} ne bouge pas.'),
  ('karui_shield', 'Valako gronde, et l’orage dévie de @{username}.', 'Le bouclier de @{username} est parti, la carte est restée. GG.'),
  ('karui_shield', 'Ngamahu garde la flamme : la carte de @{username} ne brûlera pas.', 'Bouclier consommé, carte sauvée. Bien joué @{username}.'),
  ('explorer_ward', 'Les runes de garde s’embrasent : la carte de @{username} tient bon.', 'La garde de @{username} saute, la carte reste.'),
  ('explorer_ward', 'Le sceau kalguuran se referme sur la carte de @{username}. Rien ne passe.', 'Rune de garde utilisée : la carte de @{username} est sauvée.'),
  ('explorer_ward', 'Une rune se brise à la place de la carte de @{username}.', 'Une rune casse à la place de la carte de @{username}. Rentable.')
) AS v(kind, old_line, new_line)
WHERE l.kind = v.kind AND l.line = v.old_line
  AND NOT EXISTS (SELECT 1 FROM collector.ascendancy_lines d WHERE d.kind = v.kind AND d.line = v.new_line);
