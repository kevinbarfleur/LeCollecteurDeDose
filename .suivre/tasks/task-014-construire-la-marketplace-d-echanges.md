---
id: task-014
title: Construire la marketplace d'échanges
status: doing
order: c1
depends:
  - task-010
  - task-016
created: 2026-12-06T12:00:00.000Z
updated: 2026-12-07T03:15:00.000Z
---

Offres de doublons normaux à tier égal, acceptation atomique, expiration à 7 jours, 20 % de registre, 3 échanges par jour. Maquette Hideout puis intégration 2D. Spec : docs/ECHANGES.md.

**Serveur fait le 7 décembre 2026** (`db/neon/014_trades.sql`, tests `tools/db/trades.test.mjs`) : offre d'un doublon standard mis de côté, retrait, acceptation atomique avec un doublon du même tier que l'auteur n'a pas (les deux joueurs verrouillés dans un ordre stable, requête idempotente), expiration à 7 jours qui rend la carte, 20 % de registre, 3 échanges par jour, 5 offres ouvertes au plus (nouveau réglage), partenaires comptés pour l'exploit de l'Explorer. API : `GET/POST /api/sets/trades`. **Reste : l'interface** (à spécifier dans Hideout).
