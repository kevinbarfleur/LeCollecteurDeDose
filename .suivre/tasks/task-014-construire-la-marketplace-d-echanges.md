---
id: task-014
title: Construire la marketplace d'échanges
status: doing
order: c1
depends:
  - task-010
  - task-016
created: 2026-12-06T12:00:00.000Z
updated: 2026-12-07T03:40:00.000Z
---

Marketplace d'échanges de doublons standard. Spec : docs/ECHANGES.md.

**Serveur fait le 7 décembre 2026** (`db/neon/014_trades.sql`, tests `tools/db/trades.test.mjs`) :
- offre d'un doublon standard (au moins 2 exemplaires standard), carte mise de côté (`escrow`, détenteur `trade`) ; 5 offres ouvertes au plus (réglage `trades.max_open_offers`, confirmé par l'utilisateur le 7 décembre) ;
- acceptation avec un doublon standard du même tier que l'auteur ne possède sous aucune finition ; les deux joueurs sont verrouillés dans un ordre stable, la requête est idempotente (`accept_request`) ;
- expiration à 7 jours sans tâche planifiée : `expire_trade_offers()` rend les cartes avant toute lecture ou action ;
- 20 % de registre, 3 échanges conclus par jour et par joueur (proposés ou acceptés) ; tout est réglable dans Équilibrage → Échanges ;
- partenaires distincts comptés pour l'exploit de l'Explorer (`trade_partners`).

**API** : `GET /api/sets/trades` renvoie `registry`, `registryNeeded`, `tradesToday`, `dailyLimit`, `maxOpenOffers`, `offers` (offres des autres avec `matches` = mes doublons compatibles), `mine` (mes offres sur 30 jours, avec statut et partenaire), `duplicates` (mes doublons), `cards` (descripteurs). `POST` : `offer {uid, requestId}`, `withdraw {offerId}`, `accept {offerId, uid, requestId}` ; refus traduits en français.

**Reste : l'interface**, sans 3D. Pages à prévoir : le marché (offres par tier, filtrage par mes doublons compatibles), proposer un doublon, accepter avec choix de ma carte, mes offres et l'historique, limites du jour. Le Coffre doit aussi montrer les cartes mises de côté (`reservedNormal` dans `/api/sets/catalog`). Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).
