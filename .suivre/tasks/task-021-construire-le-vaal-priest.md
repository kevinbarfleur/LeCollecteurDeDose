---
id: task-021
title: Construire le Vaal Priest
status: doing
order: b9
depends:
  - task-018
  - task-008
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T02:30:00.000Z
---

+5 orbes à la première réclamation du jour. Destruction en sursis 10 min hors inventaire, rachat 5 orbes + revaal 1 orbe en une transaction, sursis répétable, destruction définitive à l'expiration. Pas de changement d'ascendance pendant un sursis. Interface 2D, animation à la fin (task-024).

**Serveur fait le 7 décembre 2026** : +5 orbes à la première réclamation du jour (`claim_vaals`), destruction en sursis 10 min (`priest_reprieves`, carte hors de l'inventaire, `reprieveId` renvoyé par `/api/sets/corrupt`), rachat 5 + 1 orbes et nouvelle Vaal dans la même transaction (`priest_redeem`, idempotent), sursis répétable, expiration définitive. **Reste : l'interface** du sursis et du rachat (à spécifier dans Hideout).
