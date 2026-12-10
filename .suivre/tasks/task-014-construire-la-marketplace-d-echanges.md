---
id: task-014
title: Construire la marketplace d'échanges
status: done
order: c1
depends:
  - task-010
  - task-016
created: 2026-12-06T12:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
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

## Point du 8 décembre 2026, en soirée

**Coffre** : la fiche de gauche du Coffre et du Marché ne défile plus à l'intérieur.
Elle prend toute sa hauteur ; plus haute que la fenêtre, elle colle par le bas (`composables/useStickySheet.ts`, `assets/css/vault.css`).

**Proposition dans Hideout, non intégrée** : `design/coffre-marques.design` (atelier `/atelier-coffre`).
Les copies mises de côté (étal ou Temple) et les cartes gardées par l'Explorer, sur les piles du Coffre.
A, des sceaux accrochés à la pile (préférée) ; B, la copie sortie de la pile et la carte cernée de runes.

**Reste à faire**
1. Choisir A ou B, puis l'intégrer dans `CardStack` à partir de `reservedNormal`/`reservedFoil` (`/api/sets/catalog`) et des gardes (`/api/sets/explorer`).
2. Revoir la page du Marché avec l'utilisateur.

## Fin de soirée du 8 décembre 2026

**Validé par l'utilisateur et intégré** : la direction A de `design/coffre-marques.design`, les sceaux.
- Un sceau de bronze à la balance, avec leur nombre, pour les copies mises de côté (étal du Marché ou Temple) ; un sceau bleu à la rune ᛉ pour une carte gardée.
- `components/card/CardMarks.vue`, posé par `components/ui/CardGrid.vue` sur chaque pile ou chaque copie ; les copies portent `reserved` et `warded` (`pages/collection.vue`).
- `/api/sets/catalog` renvoie `wardedNormal` et `wardedFoil`, lus par `collector.explorer_state` (aucun changement de base).
- Test : « le Coffre scelle la copie mise sur l'étal et la carte gardée » (`tests/e2e/trades.spec.ts`).

**Décision de l'utilisateur** : le Marché se joue sur ordinateur, comme l'Autel, le Temple et le Labyrinthe (voir task-030). La niche du Marché n'apparaît plus dans le Coffre sur téléphone.

## Clôture du 9 décembre 2026

Fait : le Marché (`/trades`), sa niche dans le Coffre, « Mes offres » en cartes, les sceaux des copies mises de côté dans le Coffre.
La revue de la page du Marché avec l'utilisateur continue dans task-032.
