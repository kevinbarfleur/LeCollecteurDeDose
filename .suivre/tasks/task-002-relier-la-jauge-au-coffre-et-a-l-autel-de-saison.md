---
id: task-002
title: Relier la jauge au Coffre et à l'Autel de saison
status: done
order: b2
depends:
  - task-001
created: 2026-12-05T14:28:22.008Z
updated: 2026-12-07T01:30:00.000Z
---

Persister les points par joueur et saison ; valider orbe, inventaire et débit dans une transaction idempotente.

**Fait le 7 décembre 2026** (`db/neon/012_no_balls.sql`, tests `tools/db/no-balls.test.mjs`) : jauge par joueur et par set actif, démarrée à la première ouverture une fois activée (`no_balls.enabled`, désactivée par défaut), 1 point par heure d'Autel ouvert (fermetures enregistrées par déclencheur dans `altar_closures`), plafond 100, −25 dans la transaction de la Vaal (Autel solo et streamer du Temple ; jamais les poses gratuites), valeurs avant/après gardées sur la corruption, pic conservé pour l'exploit Karui. Tous les chiffres sont dans Équilibrage. API : `/api/sets/no-balls`, et `noBalls` dans la réponse de `/api/sets/corrupt`.
