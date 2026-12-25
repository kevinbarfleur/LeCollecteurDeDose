# Les tests

Il y a trois étages de tests, du plus rapide au plus complet.

| Commande | Ce qu'elle vérifie | Durée | Base de données |
|---|---|---|---|
| `npm test` | Le dictionnaire des textes (`npm run wording`), les fonctions SQL de la saison et le formatage des textes du serveur et du bot | Quelques secondes | Une base PostgreSQL en mémoire (PGlite), jetable |
| `npm run e2e` | Le site comme le joue une personne, dans Chrome : pages, boutons, scènes, enregistrements | Quelques minutes | La base de développement (`.env.neon.local`) |
| `npm run e2e:temple` | Une session complète du Temple par l'API, avec les notifications du bot | Une minute | La base de développement |

## Les tests de bout en bout (`npm run e2e`)

Ils sont écrits avec Playwright, dans `tests/e2e/`, et tournent dans le Chrome installé sur la machine.
- `npm run e2e -- --headed` affiche les fenêtres pendant le test.
- `npm run e2e:report` ouvre le rapport du dernier passage, avec les captures, les vidéos et les traces des échecs.

### Ce qui est couvert

| Fichier | Scénarios |
|---|---|
| `smoke.spec.ts` | **Le tour des pages.** Chaque page de saison s'ouvre pour un visiteur, un joueur et un admin (les 12 onglets), sur ordinateur et sur téléphone. Elle ne doit pas déborder en largeur. L'administration refuse les visiteurs et les joueurs. |
| `collection.spec.ts` | Le Coffre invite le visiteur à se connecter et montre ses cartes au joueur ; la recherche par nom marche. « Afficher les cartes manquantes » met les cartes manquantes à leur place, sans nom, avec un indice au clic. L'ancienne adresse du Registre mène au Coffre. L'illustration des cartes corrompues est dessinée à chaque arrivée, sans les ouvrir. |
| `navigation.spec.ts` | La barre du haut : « Jouer » descend l'Autel, le Temple et le Labyrinthe, s'ouvre au survol et se referme en partant comme au changement de page ; le compte s'ouvre sur l'emblème. Le Guide : chaque page s'ouvre, la recherche trouve une page, aucune page ne donne de taux. L'ancienne adresse « À propos » mène au Guide. Le sceau de la récolte du jour dit ce que le chat donne encore, puis s'éteint une fois tout pris. |
| `ladder.spec.ts` | **Le Panthéon.** À cartes égales, la plus rare passe devant, et des joueurs égaux en tout sont ex aequo. La saison 1 s'ouvre depuis le Panthéon et depuis le Coffre, sous le nom d'alors. Un exilé a sa photo Twitch dans son blason, l'emblème de son ascendance épinglé dessus, et son initiale sans photo. |
| `altar.spec.ts` | **L'Autel.** Un rituel réel : choisir sa carte, glisser l'orbe à la souris ; une orbe est consommée, le verdict est enregistré, l'en-tête et « Dernières Vaals » suivent. **Chaque issue** jouée pour de vrai (nothing, foil, destroyed, duplicate, transform sur une carte normale ; synthesised, lose_foil, destroyed sur une foil) : le verdict affiché et le mouvement des cartes en base concordent. **Les pannes** : un refus du serveur garde les orbes et dit pourquoi, une coupure ne dépense rien, une réponse perdue après l'enregistrement affiche la vraie réserve. Le Priest sauve ou lâche sa carte. L'Autel du site n'a pas de mode essai, et un visiteur est invité à se connecter. |
| `ascendancies.spec.ts` | **Le Labyrinthe** : porte fermée sous le seuil du registre, premier choix gratuit, « Pas encore » sans effet. Les pouvoirs : bouclier Karui payé une fois et toujours levé au retour, partie du Gambler, livre de l'Explorer, changement d'ascendance à son prix. Ce qu'un lot ou une recette a donné est nommé et montré (la T0 du Pacte d'Aldur, la carte devenue foil, les cartes d'un booster, la carte détruite), et la barre du haut suit les orbes. |
| `temple.spec.ts` | **Une session du Temple à trois navigateurs.** L'admin ouvre, deux joueurs posent une carte, l'admin ferme les portes et sacrifie. Chaque carte subit le verdict, et la session apparaît dans les archives. |
| `admin.spec.ts` | Un réglage d'équilibrage modifié, annulé puis enregistré, est relu en base puis remis à sa valeur. La navigation nomme chaque onglet. |
| `gift.spec.ts` | Le cadeau d’un event : personne ne le voit avant son lancement, un seul choix par joueur, la carte passe en tête du Coffre et de la stèle. L’admin voit qui a choisi quoi, ferme le cadeau et le rouvre. |
| `wording.spec.ts` | Une page inconnue répond en français. Le mode repérage des textes s'allume et s'éteint. |
| `performance.spec.ts` | **Ce qui garde le site léger**, avec un collectionneur qui possède tout le set. Le Coffre ne met dans la page que les rangées à l'écran, et la dernière carte arrive au défilement. Les effets lents (reflet des foils, nébuleuses, globe du registre, halo des cartes rares d'une ouverture) avancent par pas de 24 images par seconde, pas à la cadence de l'écran. Le reflet des foils, écrit par le régulateur, suit la même courbe que le navigateur. Une carte s'incline sous la souris et revient au repos. L'accueil se signale sur `<body>` et l'efface en partant, sans sélecteur `:has()`. Quitter le Coffre libère ses cartes : trois visites ne s'accumulent pas en mémoire. |

### Les gardes automatiques

Chaque page de chaque test est surveillée (`tests/e2e/support/fixtures.ts`). Un test échoue si la page montre l'un de ces problèmes, même quand ses propres vérifications passent :
- une erreur JavaScript non rattrapée, ou une erreur dans la console ;
- une requête du site qui répond 5xx ;
- une clé du dictionnaire affichée à la place de son texte (`temple.door.close`).

Une incohérence d'hydratation ne fait pas échouer le test. Elle a lieu quand le HTML du serveur diffère de celui du navigateur ; c'est un défaut réel (un texte ou un bouton qui change d'un coup), mais il ne bloque pas un joueur. Elle est notée comme avertissement « hydratation » sur le test, avec la page concernée, dans le rapport.

### Ce qu'un test en échec joint au rapport

En plus de la capture, de la vidéo et de la trace de Playwright :
- **serveur** : les lignes que le serveur des tests a écrites pendant le test (il écrit tout dans `tests/e2e/.results/server.log`, chaque ligne datée) ;
- **base** : l'état des comptes de test au moment de l'échec, orbes, cartes, dernières Vaals, offres, places au Temple (`accountsState()` dans `tests/e2e/support/db.ts`).

### Imposer une issue, injecter une panne

- **Issue imposée.** Dans le build des tests seulement (`import.meta.e2e`, retiré du site déployé) et pour les comptes de test seulement, l'en-tête `x-test-outcome` impose l'issue d'une Vaal de l'Autel (`server/api/sets/corrupt.post.ts`, réglage `collector.test_outcome` le temps de la transaction, migration 029). Le test l'ajoute à la requête avec `page.route(..., route => route.continue({ headers }))`. Une issue qui ne convient pas à la finition est ignorée.
- **Panne injectée.** `page.route` fait répondre une erreur (`route.fulfill({ status: 409, ... })`), coupe la requête (`route.abort('failed')`), ou laisse le serveur enregistrer puis perd la réponse (`await route.fetch(); await route.abort()`). Le test autorise alors, avec `guard.allow`, l'erreur de console qu'il provoque lui-même.

### Les textes dans les tests

Un test trouve un bouton par le texte que voit la personne, mais il lit ce texte dans le dictionnaire : `w('temple.session.closeDoors')` (`tests/e2e/support/wording.ts`). Changer un wording ne casse donc aucun test.

### Les comptes et la base

- **Comptes dédiés.** Les tests jouent avec huit comptes réservés, `900000101` à `900000108`, chacun sur sa propre adresse (`e2e1.localhost`…). Ils ne touchent jamais au streamer ni aux joueurs de test 1 à 3.
- **Remise à zéro.** Avant chaque scénario, son compte est effacé puis recréé dans l'état voulu : orbes, cartes, ascendance, droits d'admin (`tests/e2e/support/db.ts`). La suppression suit les clés étrangères de la base : elle reste juste quand une migration ajoute une table.
- **Nettoyage.** À la fin du passage, les comptes de test sont effacés : ils n'apparaissent ni dans le classement ni dans l'admin.
- **Données globales.** Le Temple et les réglages sont partagés par toute la base :
  - le scénario du Temple ne touche jamais une session ouverte par une personne ; il se met de côté et le dit ;
  - le scénario de l'admin remet le réglage modifié à sa valeur, même en cas d'échec.

### Le site des tests

Les tests jouent sur un **build de production** du site, celui que reçoivent les joueurs. Il est servi sur le port **3100**, branché sur la base de développement (`tools/e2e/serve.mjs`).

- **Isolé du serveur de dev.** Le build a ses propres dossiers (`.nuxt-e2e`, `.output-e2e`). Le serveur de travail du port 3000 n'est jamais touché.
- **Reconstruit seulement si besoin.** Le build est refait quand un fichier du site a changé depuis le précédent ; sinon le passage démarre aussitôt. `node tools/e2e/serve.mjs --rebuild` force un build.
- **La connexion des comptes de test** n'existe que dans ce build-là (`import.meta.e2e`), et seulement pour les comptes `90000010x`. Dans le build déployé, ce code est retiré à la compilation.
- **Pourquoi pas le serveur de dev.** En développement, Vite compile chaque page à sa première visite et recharge la page quand il découvre une dépendance. Les tests y seraient lents et instables, et ne verraient pas ce que voit un joueur.

## Mesurer la fluidité

Les tests disent si le site marche ; ils ne disent pas s'il reste fluide sur un ordinateur modeste.
Deux outils le mesurent, dans Chrome, sur le site des tests, avec le compte 7 (celui de `performance.spec.ts` : ne pas lancer les deux en même temps).
Le compte reçoit tout le set, des foils et dix boosters à ouvrir.

| Profil | Ce qu'il simule |
|---|---|
| `desktop` | La machine telle quelle. |
| `laptop` | Le processeur quatre fois plus lent, la carte graphique gardée : un portable de bureau. |
| `weak` | Le processeur six fois plus lent et pas de carte graphique (tout est dessiné par le processeur) : le pire cas. |

Ce sont des ralentissements de la machine qui mesure, pas le modèle exact d'une autre machine.
Le profil `laptop` est le plus proche de ce que vivent les joueurs ; `weak` grossit les coûts de dessin.

- **Le tour des écrans** : `node --experimental-strip-types --no-warnings --env-file=.env.neon.local tools/perf/probe.mjs --profile=laptop`.
  Chaque écran (accueil, Coffre, ouverture, ascendances, Temple, Autel, classement, échanges) est chargé, laissé au repos, utilisé, puis mesuré : images par seconde, charge du fil principal, tâches longues, taille de la page.
  Le résultat est aussi écrit dans `tests/e2e/.results/perf/`.
- **Comparer deux versions** : `node --experimental-strip-types --no-warnings --env-file=.env.neon.local tools/perf/compare.mjs --a=3101 --b=3100 --profile=laptop --runs=3`.
  Chaque scénario tourne sur l'une puis l'autre, plusieurs fois, et l'outil garde la médiane : une seule mesure varie trop d'une minute à l'autre pour juger un changement.
  La version de référence tourne dans un autre worktree, sur un autre port : `E2E_PORT=3101 node tools/e2e/serve.mjs`.
- **Trouver ce qui coûte** : `node --experimental-strip-types --no-warnings --env-file=.env.neon.local tools/perf/trace.mjs --label=avant [--against=avant] [--only=coffre] [--css="…"]`.
  Une trace Chrome de chaque écran, processeur ralenti quatre fois : le temps du fil principal par nature (script, style, peinture) et les fonctions les plus coûteuses, nommées dans les sources grâce aux source maps du build des tests.
  `--css` ajoute une feuille de style avant la mesure, pour isoler une cause (les animations coupées, par exemple).
  Quand une page va plus vite, elle dessine plus d'images, et son fil principal reste occupé autant : comparer le coût par image (temps occupé divisé par les images par seconde), pas le temps occupé seul.
  Les fonctions en tête des pages 3D changent d'un passage à l'autre : ne rien conclure d'un seul passage.

Ce que mesure le nombre d'images par seconde : celles du fil principal, qui fait le style, la mise en page et les animations des pages.
Le défilement, lui, est dessiné à part : il reste fluide même quand ce nombre baisse, mais les cartes qui entrent à l'écran arrivent plus tard.

## Ajouter un scénario

1. Prendre un compte de test libre (`testAccount(n)` dans `tests/e2e/support/accounts.ts`), ou un compte déjà utilisé par un scénario du même fichier.
2. Le remettre à zéro dans `beforeEach` avec `resetPlayer(...)`.
3. Agir comme une personne : rôles et textes du dictionnaire (`getByRole('button', { name: w('…') })`), jamais des classes CSS quand un rôle existe.
4. Vérifier à l'écran **et** en base : ce que la personne voit, et ce qui a été enregistré.
