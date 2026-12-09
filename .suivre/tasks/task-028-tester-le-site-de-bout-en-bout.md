---
id: task-028
title: Tester le site de bout en bout
status: doing
order: a2
created: 2026-12-07T20:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
---

Des tests qui jouent le site comme une personne, dans Chrome, pour qu'aucun joueur ne tombe sur une page cassée. Tout est décrit dans `docs/TESTS.md`.

## En place (7 décembre 2026)

- **Outil** : Playwright, dans `tests/e2e/`. L'outil e2e (e2e-inc) a été écarté : il ne tourne pas nativement sous Windows (WSL demandé), ses étapes en langage naturel demandent un modèle payant, et il n'est pas encore en 1.0. Il repose lui-même sur Playwright, donc une migration resterait simple.
- **Commandes** :
  - `npm test` : contrôle des textes, 72 tests SQL et tests du formatage, en quelques secondes ;
  - `npm run e2e` : le site dans Chrome ;
  - `npm run e2e:report` : le rapport du dernier passage.
- **Build de production** : les tests jouent sur un build de production servi sur le port 3100 (`tools/e2e/serve.mjs`), avec ses propres dossiers (`.nuxt-e2e`, `.output-e2e`). Il est reconstruit seulement quand le code a changé, et le serveur de dev du port 3000 n'est jamais touché. La connexion des comptes de test n'existe que dans ce build.
- **Comptes dédiés** : `900000101` à `900000108`, remis à zéro avant chaque scénario et effacés à la fin. Le streamer et les joueurs de test 1 à 3 ne sont jamais touchés.
- **Gardes automatiques** sur chaque page : une erreur JavaScript, une erreur de console, une réponse 5xx ou une clé du dictionnaire affichée brute fait échouer le test.
- **Scénarios** :
  - le tour de toutes les pages pour un visiteur, un joueur et un admin, sur ordinateur et sur téléphone, sans débordement en largeur ;
  - le Coffre et le Registre ;
  - un rituel réel et un essai à l'Autel ;
  - le Labyrinthe et les quatre pouvoirs ;
  - une session complète du Temple à trois navigateurs ;
  - l'équilibrage de l'admin ;
  - la page d'erreur et le mode repérage des textes.

## Résultat du 7 décembre 2026 au soir

- `npm test` : 79 tests verts.
- `npm run e2e` : **76 tests verts** en 6 minutes, sur ordinateur et téléphone. La base de dev reste propre après le passage : aucun compte de test, aucune session ouverte.
- **Défauts trouvés et corrigés en route** :
  - les sélecteurs de carte de l'Autel n'avaient pas de nom accessible ;
  - le bouton d'actualisation de l'admin cassait l'hydratation ;
  - le mode repérage des textes plantait le rendu serveur des phrases mises en forme ;
  - un échec du scénario du Temple pouvait laisser une session ouverte (elles sont maintenant annulées dans tous les cas).

## Reste à faire

- Le flux du Priest à l'Autel (sursis, rachat) : il faut une issue « détruite » forcée sur l'Autel réel d'un compte de test.
- L'Explorer : ouvrir un paquet de runes et réaliser une recette.
- Les échanges (marketplace) quand leur interface existera (task-014).
- Faire tourner `npm test` dans GitHub Actions à chaque push. Ça ne demande aucun secret, la base PGlite est en mémoire. `npm run e2e` demande une base, il reste local.

## Point du 8 décembre 2026, avant la pause

Ajoutés aujourd'hui :
- `tests/e2e/trades.spec.ts` : un échange complet (offre posée en base par un vendeur, prise par l'acheteur depuis `/trades`, inventaires vérifiés). Le vendeur est le compte `900000100`, l'acheteur le nouveau compte de test 9 (`900000109`, ajouté à `/auth/dev`).
- `tests/e2e/ascendancies.spec.ts` : le Labyrinthe sans WebGL (salle 2D, couronne, pouvoir dans la page).

**Reste à faire** : le sursis et le rachat du Priest à l'Autel réel, une recette de l'Explorer.

## Point du 8 décembre 2026, en soirée

**Ajoutés** :
- `tests/e2e/altar.spec.ts` : le Vaal Priest sauve sa carte détruite puis la revaale ; le Vaal Priest la laisse partir.
  Le sursis est posé en base, le tirage n'est jamais forcé (la base est partagée avec le site).
- `tests/e2e/ascendancies.spec.ts` : un bouclier Karui brisé en l'absence du joueur se brise une fois sous ses yeux.
- `tools/db/ascendancies.test.mjs` : le bonus du Priest annoncé par le bot, `karui_last_break`.

**Dernier passage** : 81 tests unitaires et 97 tests de bout en bout verts.

**Reste à faire** : une recette de l'Explorer de bout en bout.

## Fin de soirée du 8 décembre 2026

**Ajoutés** : les sceaux du Coffre (`tests/e2e/trades.spec.ts`), et « les lieux de jeu attendent un ordinateur sur téléphone, et seulement là » (`tests/e2e/smoke.spec.ts`, sur ordinateur et sur téléphone).
Le second a trouvé un vrai défaut, corrigé : dans `app.vue`, `useRoute()` de Nuxt ne suit pas la navigation quand `<NuxtPage>` n'est pas rendu.

**Dernier passage** : 81 tests unitaires ; 100 tests de bout en bout, puis le tour des pages (56) après le dernier correctif.

## Clôture du 9 décembre 2026

**Reste** : une recette de l'Explorer de bout en bout, et un essai sur une vraie machine modeste (avec carte graphique intégrée).
