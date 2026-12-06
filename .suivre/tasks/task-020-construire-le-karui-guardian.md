---
id: task-020
title: Construire le Karui Guardian
status: doing
order: b8
depends:
  - task-018
  - task-008
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T02:30:00.000Z
---

Bouclier à 10 orbes sans expiration, consommé par la première menace : destroyed et lose_foil à l'Autel, scénarios négatifs du chat (liste réglable). Issue bloquée conservée sur la corruption. Répliques lore modifiables dans l'admin. Interface 2D, animation à la fin (task-024).

**Serveur fait le 7 décembre 2026** : bouclier à 10 orbes (`karui_buy_shield`), consommé par la première menace : destruction ou perte de brillance à l'Autel (issue enregistrée dans `blocked_outcome`, renvoyée par `/api/sets/corrupt` sous `shielded`), cartes perdues, foils ternies ou orbe perdue dans les événements du chat (`twitch-bot/season-event-store.mjs`, `threatenedCards`), avec une réplique des ancêtres (`collector.ascendancy_lines`). Jamais au Temple. **Reste : l'interface** (à spécifier dans Hideout) et l'édition des répliques dans l'admin.
