---
id: task-027
title: Mettre le chantier en production
status: todo
order: a1
depends:
  - task-006
created: 2026-12-07T03:40:00.000Z
updated: 2026-12-07T18:00:00.000Z
---

**Sur feu vert explicite de l'utilisateur uniquement** (action sur la production).

1. **Vérifier en local** : `npm run test:db` (69 tests), la vérification des types, `npm run e2e:temple` (site de développement lancé), et un build de production avec les variables de saison (`npx nuxt build --dotenv .env.neon.local`, puis `npm run preview:sets`). Tout est passé le 7 décembre 2026.
2. **Fusionner** la branche `feat/autel-3d-et-temple` dans `main` par une pull request.
3. **Migrations 008 à 017** sur la branche Neon `main` : `npm run db:admin -- --dry-run` avec les accès de production, puis sans `--dry-run`. Les droits des rôles du site (`COLLECTEUR_SITE_ROLE`) et du bot (`COLLECTEUR_BOT_ROLE`) sont accordés par `tools/catalog/admin-schema.mjs`. Vérifier ensuite la chronique et `!boosters`.
4. **Variables Vercel (production)**, lues au moment du build : `NUXT_PUBLIC_CARD_SETS=true`, `NUXT_PUBLIC_SETS_LIVE_ALTAR=true`, la connexion Twitch (`NUXT_OAUTH_TWITCH_CLIENT_ID`, `NUXT_OAUTH_TWITCH_REDIRECT_URL`, secret), `NUXT_SESSION_PASSWORD` (32 caractères au moins), `DATABASE_URL`. Facultatif : `NUXT_PUBLIC_ALTAR_3D=true` pour l'Autel 3D (sinon le sceau 2D). Sans les trois premières, le Temple répond 404.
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
