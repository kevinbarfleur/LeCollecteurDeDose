---
id: task-018
title: Poser le socle des ascendances
status: done
order: b6
depends:
  - task-016
  - task-002
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T02:30:00.000Z
---

Ascendance active par joueur et saison, déblocages enregistrés une fois acquis, choix gratuit, changement à 50 orbes vers une ascendance débloquée, compteur d'exploits calculé sur l'historique (corruptions, foils posées, pic de la jauge, partenaires d'échange). Attribution par l'admin pour les tests. Spec : docs/ASCENDANCES.md.

**Fait le 7 décembre 2026** (`db/neon/013_ascendancies.sql`, tests `tools/db/ascendancies.test.mjs`) : ascendance active par joueur et set, historique des choix (requête idempotente), déblocages enregistrés et conservés, registre à 20 % puis exploit (corruptions réelles, foils vaalées, pic de No Balls, partenaires d'échange), choix gratuit puis changement à 50 orbes, refus pendant un sursis, bouclier perdu en quittant le Karui. API : `GET/POST /api/sets/ascendancies`. Admin : action `ascendancy` (attribuer sans exploit ni prix, pour les tests). Réglages dans Équilibrage.
