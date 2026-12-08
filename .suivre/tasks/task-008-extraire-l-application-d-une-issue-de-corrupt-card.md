---
id: task-008
title: Extraire l'application d'une issue de corrupt_card
status: done
order: a0
created: 2026-12-06T12:00:00.000Z
updated: 2026-12-06T19:40:00.000Z
---

Séparer le tirage de l'application à l'inventaire dans `collector.corrupt_card` (`db/neon/002_season_altar.sql`), sans changer le comportement de l'Autel solo. C'est le point d'entrée unique pour le Temple, le Sacrifice en live et les modificateurs d'ascendance. Voir docs/SOCLE_LIVE.md, brique 1.

**Livrable**
- `collector.roll_outcome(foil, atlas)` : le tirage seul, d'après la table de l'Autel.
- `collector.apply_outcome(player, uid, foil, outcome, set)` : applique une issue à une carte et renvoie l'issue finale et la carte obtenue. Une transformation ou une duplication garde la finition de la carte (nécessaire pour le Temple). Une issue incompatible avec la finition est refusée.
- `collector.corrupt_card` devient : verrou, idempotence, vérifications, tirage, (modificateurs, plus tard), application, débit de l'orbe, écriture de la corruption.
- Nouvelle migration, et harnais de test SQL local (PGlite, `npm run test:db`).

**Recette**
- Chaque issue, normale et foil, modifie l'inventaire exactement comme avant.
- Rejouer la même requête renvoie la même ligne, sans nouveau débit.
- Une requête conflictuelle, une carte absente ou zéro orbe : mêmes erreurs qu'avant.
- Une transformation sans remplaçant possible devient « rien ».
- L'Atlas Influence change les chances d'une carte normale et n'est consommée que par une Vaal sur une carte normale.

**Fait le 6 décembre 2026** : migration `db/neon/008_altar_outcomes.sql` (`roll_outcome`, `apply_outcome`, `corrupt_card` réécrit). Comportement identique vérifié sur 720 tirages déterministes, erreurs et idempotence comprises. Tests : `tools/db/altar-outcomes.test.mjs`.
