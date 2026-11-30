export const seasonChronicleQuery = `
  SELECT h.replay_id AS id, h.replay_id, h.foil, p.login AS username, NULL AS user_avatar,
         c.slug AS card_id, c.tier AS card_tier, h.outcome, r.slug AS result_card_id,
         h.created_at
  FROM collector.corruptions h
  JOIN collector.players p ON p.twitch_id=h.player_id
  JOIN collector.cards c ON c.uid=h.uid
  LEFT JOIN collector.cards r ON r.uid=h.result_uid
`
