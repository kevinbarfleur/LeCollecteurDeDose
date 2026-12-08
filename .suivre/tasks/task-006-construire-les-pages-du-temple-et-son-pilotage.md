---
id: task-006
title: Construire les pages du Temple et son pilotage
status: done
order: a4
depends:
  - task-005
created: 2026-12-06T00:10:07.000Z
updated: 2026-12-06T23:30:00.000Z
---

Maquettes Hideout puis intégration 2D : /temple/<id> (salle en direct avec cartes posées en temps réel et inspectables, portes fermées, verdict, archive), /temple (liste des sessions), liens depuis le profil et la chronique. Commandes admin : créer, fermer les portes, sacrifier, annuler. Lien et verdict postés par le bot via pg_notify, répliques de verdict dans l'admin. Rituel 3D avec task-024.

**Fait le 6 décembre 2026**
- Maquette : `design/temple.design` (salle joueur, portes fermées côté streamer, verdict, archives).
- API : `/api/sets/temple` (liste, ouverture) et `/api/sets/temple/<id>` (vue avec `?version=`, pose, retrait, fermeture, sacrifice, annulation).
- Pages : `/temple` (session en cours, archives, bouton d'ouverture pour les admins) et `/temple/<id>` (salle en direct rafraîchie toutes les 1,5 s, cartes inspectables, commandes du streamer, verdict, archive). Entrée « Temple » dans la navigation.
- Bot : lien posté à l'ouverture, verdict et annulation annoncés (`twitch-bot/season-temple.mjs`, écoute `collector_temple`). URL du site réglable par `SEASON_SITE_URL`.
- Chronique : une corruption du Temple mène à sa session.
- Vérifié de bout en bout dans un navigateur avec trois comptes (streamer + deux joueurs) sur la base de dev.
- Reste : répliques du bot modifiables dans l'admin → task-026.

**Complété le 7 décembre 2026.** Entrée par la porte (scellée, poussée trois fois pour ouvrir ; traversée jusqu'au vrai Autel), salle aux satellites, archive figée, répétitions en développement, test de bout en bout `npm run e2e:temple`. Détails : docs/TEMPLE.md.
