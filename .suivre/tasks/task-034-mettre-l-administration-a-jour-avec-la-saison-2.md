---
id: task-034
title: Mettre l'administration à jour avec la saison 2
status: doing
order: a3
created: 2026-12-09T23:00:00.000Z
updated: 2026-12-10T01:00:00.000Z
---

Demande de l'utilisateur (9 décembre 2026) : l'administration n'a jamais suivi les nouveautés de la saison (ascendances, Temple, Marché, No Balls). Elle doit couvrir tout ce qui se règle et tout ce qu'il faut voir ou corriger, dans le même habillage que le reste de l'admin.

## État des lieux du 9 décembre 2026

Déjà couvert : Équilibrage (Autel, No Balls, ascendances, Marché, Gambler, Explorer, avec les tables du Gambler et l'éditeur des runes et recettes), Répliques (Temple, bouclier Karui, garde de l'Explorer), Registre, Événements, Bot, Sauvegardes, Comptes admin, Journal. L'habillage de l'admin est déjà celui du site.

Manquait : la fiche joueur ne montrait que les cartes, les orbes, les boosters et l'ascendance portée.

## Fait

**Fiche joueur de la saison 2** (`components/admin/SeasonPlayerSheet.vue`, migration `db/neon/023_admin_player_sheet.sql`, tests `tools/db/admin-player.test.mjs`) :
- Ascendances : part du Registre, exploit de chacune (valeur / cible), débloquée ou non, portée ; débloquer ou verrouiller (sauf celle portée).
- Pouvoirs : bouclier Karui (lever, retirer), sursis du Priest (laisser partir) et carte retenue (lever la retenue), runes de l'Explorer (+1, −1), cartes gardées (retirer la garde).
- No Balls : niveau, points, multiplicateur.
- Le Marché : échanges conclus, offres sur l'étal (retirer), cartes mises de côté (étal ou Temple).
- Les huit dernières Vaals, avec l'issue évitée par un bouclier ou une garde.
- Chaque action passe par `collector.admin_player_power`, idempotente et inscrite au Journal admin (`player_power`).
- Migration 023 appliquée sur la base de dev.

**Le reste de la saison 2** (migration `db/neon/024_admin_season_two.sql`, tests `tools/db/admin-season.test.mjs`) :
- Vue d'ensemble : un cadre « La saison 2 » avec le Temple (session en cours ou sessions de la semaine), le Marché (offres sur l'étal, échanges de la semaine), No Balls (activé ou suspendu, joueurs suivis) et les ascendances portées (`collector.admin_season_pulse`).
- Nouvel onglet Temple (`components/admin/SeasonTemples.vue`) : les 15 dernières sessions, la session en cours en premier, avec le sacrifice et chaque carte posée ; annuler une session bloquée, en deux clics (`collector.admin_temple_cancel` : les cartes reviennent, le bot annonce l'annulation, une seule ligne au Journal).
- Nouvel onglet Marché (`components/admin/SeasonMarket.vue`) : toutes les offres sur l'étal, à retirer, et les 30 derniers échanges.
- Répliques du bot : No Balls (orbes en attente, jauge) et la réponse du Vaal Priest à `!vaals` se modifient comme celles des ascendances. La liste des types et de leurs variables est unique (`twitch-bot/bot-lines.mjs`, reprise par `collector.bot_line_tokens`). Sans réplique en base, le bot garde le texte du dictionnaire.
- L'onglet « Temple · à venir » de l'Équilibrage est retiré : le Temple n'a aucun réglage propre, son verdict suit les chances de l'Autel.
- Tests de bout en bout : fiche joueur (bouclier levé puis retiré), répliques No Balls, vue d'ensemble, annulation d'un Temple (`tests/e2e/temple.spec.ts`), retrait d'une offre (`tests/e2e/trades.spec.ts`).

Migrations 023 et 024 appliquées sur la base de dev et, le 10 décembre 2026, en production (vérifié avec le rôle du site et celui du bot).

Application de bureau 0.4.7 construite et installée sur le poste de l'utilisateur : elle embarque le bot avec les nouvelles répliques. La signature de mise à jour automatique n'a pas été produite (pas de `TAURI_SIGNING_PRIVATE_KEY` sur ce poste).

## Reste

1. Déployer le site en production, par l'utilisateur (le harness refuse ce déploiement à un agent) : l'admin de l'application ouvre le site de production.
2. Vérifier que l'application de bureau utilise l'adresse de la base de production (task-027).
3. Commiter la branche, après avoir fusionné la PR #32.
