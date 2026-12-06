---
id: task-022
title: Construire le Perandus Gambler
status: backlog
order: c2
depends:
  - task-018
  - task-016
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T03:40:00.000Z
---

Perandus Gambler : machine à sous à 5 orbes. Spec : docs/ASCENDANCES.md.

**Bloqué tant que le contenu n'est pas défini avec l'utilisateur** : la table de gains (orbes rendues de 0 au gros lot, boosters bonus, carte au hasard, passage en foil, punitions comme une orbe perdue ou un doublon détruit), et l'espérance visée (toujours sous la mise).

Ensuite : table pondérée dans les réglages (section à créer), refus d'une table dont l'espérance dépasse la mise (comme le contrôle des parts à 100 % de `admin_set_game_settings`), partie serveur idempotente qui applique ses effets via `apply_outcome` / l'inventaire, tests PGlite, API, puis interface. La machine elle-même est une scène 3D à concevoir dans Hideout (task-024). L'exploit (5 foils vaalées) est déjà compté par `ascendancy_state`. @@CONTEXT@@
