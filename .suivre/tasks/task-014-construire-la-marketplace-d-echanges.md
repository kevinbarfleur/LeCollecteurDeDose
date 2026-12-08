---
id: task-014
title: Construire la marketplace d'échanges
status: doing
order: c1
depends:
  - task-010
  - task-016
created: 2026-12-06T12:00:00.000Z
updated: 2026-12-08T23:30:00.000Z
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

## Point du 8 décembre 2026, avant la pause

**L'interface est faite** : page `/trades` (« Le Marché »), même cadre que le Coffre.
- Fiche à gauche : échanges du jour, offres ouvertes, part du Registre, message si le Registre ou la limite du jour bloque, règles.
- Onglet « Le marché » : les offres des autres, triées par rang, avec le filtre « Seulement ce que je peux prendre » ; « Échanger » ouvre le choix de la carte à donner, parmi mes doublons compatibles.
- Onglet « Proposer » : mes doublons standard, « Mettre en offre » avec confirmation.
- Onglet « Mes offres » : 30 jours d'historique (sur l'étal, échangée avec qui et contre quoi, retirée, expirée) ; « Retirer ».
- Accès : bouton « Échanger mes doublons » dans la fiche du Coffre, lien « Le Marché » dans le menu du compte.
- Chaque geste garde son identifiant de requête jusqu'au succès : un double clic ou une reprise n'échange jamais deux fois.
- Textes : `i18n/locales/fr/trades.json`. Test de bout en bout : `tests/e2e/trades.spec.ts` (un échange complet entre deux comptes).

Vérifié en dev avec joueur_test_1 et joueur_test_2 : offre, choix, échange conclu.

**Exception à la méthode** : faute de crédits, l'interface n'est pas passée par Hideout avant l'intégration. Elle n'utilise que le design system (RunicBox, RunicTabs, GameCard, RunicModal).

**Reste à faire**
1. Revoir la page avec l'utilisateur, dans Hideout si elle ne lui plaît pas.
2. Montrer dans le Coffre les cartes mises de côté (`reservedNormal` de `/api/sets/catalog`).
3. Vérifier l'épreuve de l'Explorer (3 partenaires distincts) avec de vrais échanges.
4. Sur la base de dev, joueur_test_1 a reçu un doublon de test et a conclu un échange avec joueur_test_2.

## Retours du 8 décembre 2026, en soirée

- « Mes offres » reprend la grille du marché : la carte, puis son statut, sa durée et « Retirer » (la carte débordait sur son texte). Une offre conclue montre la carte reçue (« Reçue de X, contre ta Y »).
- Coffre : le bouton « Ce qu'il te manque » est supprimé, l'interrupteur « Cartes manquantes » suffit.
- **L'entrée du Marché depuis le Coffre**, validée par l'utilisateur dans Hideout (`design/marche-niche.design`, après une première proposition jugée trop loin de la direction artistique) : une niche du retable de « Jouer » (`components/trades/MarketNiche.vue`, `PlayRetable` avec le lieu `market`), illustration `components/nav/art/MarketArt.vue` (balance de bronze, deux cartes du site, comptoir gravé, médaillon de l'échange). Sa ligne d'état dit combien d'offres le joueur peut prendre. Atelier : `/atelier-marche` (dev seulement).

Les points « Reste à faire » plus haut tiennent toujours : afficher dans le Coffre les cartes mises de côté, vérifier l'épreuve de l'Explorer avec de vrais échanges.
