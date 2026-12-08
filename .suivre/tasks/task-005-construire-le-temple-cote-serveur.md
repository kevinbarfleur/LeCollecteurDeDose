---
id: task-005
title: Construire le Temple côté serveur
status: done
order: a3
depends:
  - task-008
  - task-010
created: 2026-12-06T00:10:07.000Z
updated: 2026-12-06T23:30:00.000Z
---

Tables collector.temples et temple_entries (archive, jamais supprimées), identifiant public de session, une session ouverte à la fois, pose gratuite sous séquestre, changement et retrait tant que les portes sont ouvertes, fermeture, sacrifice du streamer avec son orbe, issue transposée en mouvement à chaque carte (normale ou foil) sans aucun modificateur, résolution idempotente, annulation. Spec : docs/TEMPLE.md.

**Fait le 6 décembre 2026** : `db/neon/011_temple.sql` (`temples`, `temple_entries`, `temple_open/place/close/cancel/sacrifice/view/list`, `temple_outcome`, colonnes `source` et `temple_id` sur `corruptions`, notifications `collector_temple`). 11 tests dans `tools/db/temple.test.mjs`.
