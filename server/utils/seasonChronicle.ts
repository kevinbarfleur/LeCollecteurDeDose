export const seasonChronicleQuery = `
  SELECT h.replay_id AS id, h.replay_id, h.temple_id, h.foil, p.login AS username, NULL AS user_avatar,
         c.slug AS card_id, c.tier AS card_tier,
         -- A Vaal that corrupted the card (db/neon/036) kept the outcome 'nothing' for the site of before
         CASE WHEN h.corrupted THEN 'corrupted' ELSE h.outcome END AS outcome, r.slug AS result_card_id,
         h.created_at, d.data->>'name' AS card_name, rd.data->>'name' AS result_card_name
  FROM collector.corruptions h
  JOIN collector.players p ON p.twitch_id=h.player_id
  JOIN collector.cards c ON c.uid=h.uid
  LEFT JOIN collector.cards r ON r.uid=h.result_uid
  LEFT JOIN collector.card_descriptors d ON d.uid=h.uid
  LEFT JOIN collector.card_descriptors rd ON rd.uid=h.result_uid
`
