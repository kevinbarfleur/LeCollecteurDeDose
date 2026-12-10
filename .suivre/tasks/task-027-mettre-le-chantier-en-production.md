---
id: task-027
title: Mettre le chantier en production
status: doing
order: a1
depends:
  - task-006
created: 2026-12-07T03:40:00.000Z
updated: 2026-12-09T20:00:00.000Z
---

**Sur feu vert explicite de l'utilisateur uniquement** (action sur la production).

1. **Vérifier en local** : `npm run test:db` (69 tests), la vérification des types, `npm run e2e:temple` (site de développement lancé), et un build de production avec les variables de saison (`npx nuxt build --dotenv .env.neon.local`, puis `npm run preview:sets`). Tout est passé le 7 décembre 2026.
2. **Fusionner** la branche `feat/autel-3d-et-temple` dans `main` par une pull request.
3. **Migrations 008 à 017** sur la branche Neon `main` : `npm run db:admin -- --dry-run` avec les accès de production, puis sans `--dry-run`. Les droits des rôles du site (`COLLECTEUR_SITE_ROLE`) et du bot (`COLLECTEUR_BOT_ROLE`) sont accordés par `tools/catalog/admin-schema.mjs`. Vérifier ensuite la chronique et `!boosters`.
4. **Variables Vercel (production)**, lues au moment du build : `NUXT_PUBLIC_CARD_SETS=true`, `NUXT_PUBLIC_SETS_LIVE_ALTAR=true`, la connexion Twitch (`NUXT_OAUTH_TWITCH_CLIENT_ID`, `NUXT_OAUTH_TWITCH_REDIRECT_URL`, secret), `NUXT_SESSION_PASSWORD` (32 caractères au moins), `DATABASE_URL`. L'Autel est toujours en 3D : plus de variable à régler. Sans les trois premières, le Temple répond 404.
5. **Déployer** le site, puis **relancer le bot** (application Windows) : il écoute `collector_temple` et lit les répliques de l'admin. `SEASON_SITE_URL` doit pointer vers le site de production (par défaut https://le-collecteur-de-dose.vercel.app).
6. **Vérification après coup** : `/temple` affiche la porte scellée ; connecté en streamer, la porte s'ouvre en trois poussées et la salle s'affiche ; le bot poste le lien dans le chat. Annuler cette session de vérification depuis la salle (bouton Annuler) : les cartes reviennent, rien n'est dépensé.
7. *No Balls* reste désactivé (`no_balls.enabled` = 0) jusqu'à la livraison de son interface (task-017).
8. Puis l'essai du Temple en live (task-007).

Points d'attention : en production n'existent ni la connexion de test `/auth/dev`, ni les ateliers, ni la foule de test, ni les issues forcées (répétitions) : un sacrifice y est toujours réel. L'Autel d'entraînement du navigateur garde ses chances codées en dur (`types/vaalOutcome.ts`), identiques aux valeurs par défaut. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md et docs/TEMPLE.md.

## Mise à jour du 7 décembre 2026, fin de journée

- Les migrations à passer en production vont maintenant de **008 à 019** (018 : la carte retenue du Priest ; 019 : les pertes du Gambler). Le point 3 ci-dessus doit se lire « Migrations 008 à 019 ».
- `npm run test:db` : **72 tests**, tous verts le 7 décembre au soir. La vérification des types ne montre que les erreurs anciennes, hors chantier (bot Deno, journaux, `CardEditPanel`, `LegacyDashboard`, `SeasonDashboard`, `atelier-porte`…).
- À refaire avant la mise en production, car beaucoup a changé depuis : le build de production avec les variables de saison, `npm run e2e:temple`, et un tour complet de `/ascendances` sur le build.
- La branche `feat/autel-3d-et-temple` est poussée sur `origin`. Toujours **sur feu vert explicite de l'utilisateur uniquement**.

## Point du 8 décembre 2026, avant la pause

**Fait, avec l'accord de l'utilisateur** (« pousser et merge… je te laisse décider ») :
- 94 tests de bout en bout et 79 tests unitaires verts.
- PR #23 fusionnée dans `main` (commit f0009a2), puis déployée par Vercel en production.
- **Vérifié en production juste après** : `/`, `/collection`, `/trades`, `/ascendances`, `/temple`, `/altar`, `/admin`, `/guide` et `/catalogue` renvoient vers `/bientot`. `/api/sets/catalog` et `/api/sets/trades` répondent 403, `/api/sets/prelaunch` répond `{"allowed":false}`. `/bientot` s'affiche avec la connexion Twitch. Le verrou de prélancement est inchangé, il ne dépend d'aucune migration nouvelle.

**Pas encore fait : sans les accès de production, je ne pouvais pas.** Tant que ces étapes manquent, les admins connectés verront des erreurs sur les pages qui lisent les nouvelles tables. Les visiteurs ne voient que `/bientot`.
1. **Migrations 008 à 020** sur la branche Neon de production : `npm run db:admin -- --dry-run`, puis sans `--dry-run`. Il faut l'URL de la base de production (Vercel › Settings › Environment Variables, ou la console Neon).
2. **Variables Vercel** : vérifier `NUXT_PUBLIC_SETS_LIVE_ALTAR=true` (sans elle, le Temple et le Marché répondent 404). La connexion Twitch, la session et `DATABASE_URL` sont déjà en place, puisque `/bientot` et sa connexion fonctionnent.
3. **Relancer le bot** (application Windows), puis vérifier `/temple` et `!boosters`.
4. **No Balls** : l'activer dans l'admin le jour voulu.
5. **Date d'ouverture** : `/bientot` annonce le **11 décembre 2026** (`utils/seasonLaunch.ts`). Pour ouvrir : `NUXT_PUBLIC_PRELAUNCH=false` sur Vercel et redéployer, après les étapes 1 à 3.
6. Ensuite, le premier Temple en live (task-007).

## Correction du 8 décembre 2026, en soirée : une seule base pour le dev et la production

Vérifié avec neonctl (projet Neon `le-collecteur-de-dose`, `fragrant-leaf-39434163`) :
- **Le site de production et le dev utilisent la même base** : la branche Neon `dev-card-sets` (serveur `ep-summer-paper-bhbdlnce`). Le site de production s'y connecte avec le rôle limité `collector_site_f309fde5`, le dev local avec le rôle propriétaire `collecteur_owner`. Le fichier `LeCollecteurDeDose-refonte/.env.collecteur-production.local` est une copie de la configuration Vercel de production : il pointe vers cette branche.
- La branche `main` de Neon (`ep-nameless-dust-bhob05yr`) est vide : seulement le schéma `public`, aucune table du jeu.
- **Les migrations 008 à 020 sont donc déjà en production.** Le point « Migrations 008 à 020 » plus haut est caduc.

Corrigé : le rôle du site ne pouvait lire ni `collector.temples` ni `collector.player_ascendancies`. La barre perdait les orbes et les cartes du compte en production, alors que tout marchait en local avec le rôle propriétaire. Les droits ont été ajoutés à `tools/catalog/admin-schema.mjs` (PR #26) et appliqués (`npm run db:admin`). Tout ce que lit le serveur a été vérifié avec ce rôle.

Fait à la demande de l'utilisateur : +500 Vaal Orbs à Yami (`les_doseurs`, `1004959089`, admin de la saison), soit 505.

**À décider avant l'ouverture**, parce que les joueurs réels arriveront dans la base du dev :
- soit séparer : préparer la branche `main` (`npm run db:sets` puis `npm run db:admin`), basculer `DATABASE_URL` sur Vercel, et recréer les rôles et les admins ;
- soit garder une seule base, et la nettoyer : comptes `joueur_test_*` et `e2e_*`, inventaires et orbes d'essai, journaux. Dans ce cas, ne plus lancer les tests de bout en bout ni l'atelier contre elle après l'ouverture : ils effacent et recréent les comptes `9000001xx`.

Toujours à faire : relancer le bot, activer No Balls dans l'admin, et `NUXT_PUBLIC_PRELAUNCH=false` le jour de l'ouverture (annoncée pour le 11 décembre).

## Point du 8 décembre 2026, en soirée

**Migrations 021 et 022 appliquées** sur la base partagée, avec l'accord de l'utilisateur (`npm run db:admin`).
Elles ne font qu'ajouter : `vaal_claims.bonus` (0 par défaut) et `collector.karui_last_break`.
Sous PowerShell, `npm run db:admin -- --dry-run` ne transmet pas `--dry-run` : le passage à blanc a été un vrai passage.
Pour un essai à blanc, lancer `node --env-file=.env.neon.local tools/catalog/migrate-admin.mjs --dry-run`.

**À noter** : le compte streamer porte maintenant le Kalguuran Explorer, pas le Karui Guardian.
Ce changement ne vient pas de cette session ; à vérifier avec l'utilisateur.

**Toujours à faire avant l'ouverture** : décider de séparer la base ou de la nettoyer ; reconstruire et relancer le bot (nouveau `!vaals`) ; activer No Balls ; `NUXT_PUBLIC_PRELAUNCH=false` le jour de l'ouverture.

## Clôture du 9 décembre 2026

**Reste avant l'ouverture** (annoncée pour le 11 décembre) :
1. Décider : séparer la base de production de celle du dev, ou nettoyer la base partagée (voir plus haut).
2. Reconstruire et relancer le bot (nouveau `!vaals`, migration 021).
3. Activer No Balls dans l'admin.
4. `NUXT_PUBLIC_PRELAUNCH=false` sur Vercel le jour de l'ouverture.
5. Vérifier l'ascendance du compte streamer (Kalguuran Explorer aujourd'hui, Karui Guardian auparavant).

## Base de production séparée, 9 décembre 2026

**Décision de l'utilisateur** : séparer la production du dev. Des tests auront lieu en prod, puis la prod sera remise à zéro au lancement.

**Fait** :
- La branche Neon `main` (serveur `ep-nameless-dust-bhob05yr`) est la base de production. `dev-card-sets` reste celle du dev et des tests de bout en bout.
- Script : `tools/catalog/provision-production.mjs`. Il crée le rôle du site, passe toutes les migrations, recopie les droits réels du rôle du site du dev (77, identiques, vérifiés objet par objet) et la configuration de la saison (réglages, répliques, contenu du Gambler et de l'Explorer, cartes, admins sans les comptes de test). Il ne recopie aucun joueur.
- Rôle du site en production : `collector_site_04db2b6d`. Le bot garde le rôle propriétaire, comme en dev.
- Les adresses de connexion sont dans `.env.production-db.local` (ignoré par Git, jamais affiché).
- Vérifié : le rôle du site se connecte à la production, lit les 938 cartes, `ascendancy_state` répond, 2 admins.
- Trois restes d'une ancienne version existent en dev et pas en production (`skip_legacy_chat_receipt`, `chat_command_receipts.twitch_id`, `admin_settings.chat_admin_only`) : le code ne les utilise pas.

**À faire par l'utilisateur** (le harness refuse qu'un agent change Vercel) :
1. Vercel : remplacer `DATABASE_URL` (Production) par `PRODUCTION_SITE_DATABASE_URL`, puis redéployer.
2. Le bot : dans son application, remplacer l'adresse de la base par `PRODUCTION_BOT_DATABASE_URL`, en même temps que le site.
3. Migrations futures en production : `node --env-file=.env.production-db.local` avec `DATABASE_URL_UNPOOLED` = `PRODUCTION_DATABASE_URL_UNPOOLED`, `COLLECTEUR_SITE_ROLE` = `collector_site_04db2b6d`, `COLLECTEUR_BOT_ROLE` = `collecteur_owner`.

**Remise à zéro au lancement** : vider les tables de joueurs de la branche `main` (pas la configuration). Le script refuse de réinstaller une base qui a des joueurs.
