---
id: task-019
title: Construire la page des ascendances
status: done
order: b7
depends:
  - task-018
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-08T20:00:00.000Z
---

Page des ascendances. Spec : docs/ASCENDANCES.md (indices de chaque section : docs/ASCENDANCES_ET_ECHANGES.md).

**Données disponibles (serveur fait, task-018)** : `GET /api/sets/ascendancies` → `registry`, `registryNeeded`, `visible` (page visible à partir de 20 %), `current`, `changeCost`, `ascendancies` [{`id`, `feat {value, target}`, `unlockedAt`}] (ids : `vaal_priest`, `perandus_gambler`, `karui_guardian`, `kalguuran_explorer`), `shield`, `shieldCost`, `reprieve`, `orbs`. Lire cet état enregistre les déblocages atteints. `POST {action: 'choose', ascendancy, requestId}` : premier choix gratuit, changement à 50 orbes, refus pendant un sursis du Priest, bouclier perdu en quittant le Karui. Tests : admin → action `ascendancy` (attribuer sans exploit) via `/api/sets/admin`.

**À faire** :
1. Maquette Hideout avec l'utilisateur : quatre sections anonymes avec leur indice, progression de l'exploit sans révéler le nom, révélation au déblocage, choix et changement payant avec confirmation, ascendance active mise en avant.
2. Intégration 2D, puis entrée dans la navigation (et un accès à l'attribution d'ascendance dans l'admin, fiche Joueurs, utile pour les tests).
3. Les effets visuels liés aux passifs viennent avec task-020, task-021 et task-024. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**7 décembre 2026 · première maquette**, choisie par l'utilisateur : le Labyrinthe d'Izaro, avec les pouvoirs sur la page, sous l'ascendance active.
- **Maquette** : `design/ascendances.design`, 9 écrans : page scellée, quatre portes, Gambler, Explorer, Karui, Priest, changement, mobile portes, mobile machine.
- **Prototype jouable** : `/atelier-ascendances?scene=…` (dev seulement), avec des données simulées.
- **Composants** : `components/ascendancy/` (`AscendancyHall`, `AscendancyDoor`, `AscendancyEmblem` (tracés : `utils/ascendancyEmblems.ts`), `GamblerMachine`, `ExplorerBook`, `KaruiShield`, `PriestSpiral`), `types/ascendancy.ts`, `utils/ascendancies.ts`.

**Reste** :
1. Les retours de l'utilisateur sur la maquette.
2. La vraie page `/ascendances` branchée sur `/api/sets/ascendancies`, `/gambler` et `/explorer`, avec l'onglet du menu.
3. Le rachat du Priest et le bouclier Karui au verdict de l'Autel.
4. Les illustrations définitives : portraits ou scènes par ascendance, au-delà des emblèmes SVG.

**Vision 3D (task-024)** : l'utilisateur veut une vraie scène 3D animée pour présenter les ascendances (« la scène du choix des factions »), par exemple :
- les portes du Labyrinthe qui s'ouvrent ;
- la lumière de chaque ascendance ;
- la couronne posée sur celle qu'on choisit.


**Avancement (2026-12-07)** : la page `/ascendances` est en plein écran, comme la porte du Temple (`components/ascendancy/LabyrinthView.vue`, détails dans docs/ASCENDANCES.md § La page du Labyrinthe). La salle montre les quatre portes, avec une inscription sous chacune et un bandeau qui raconte la porte lue. Prendre une couronne passe par la modale de confirmation, puis la caméra entre dans la porte. Le joueur qui porte une ascendance arrive directement derrière sa porte. « Changer d'ascendance » fait ressortir la caméra. L'admin → Joueurs permet d'attribuer une ascendance. Reste : la validation par l'utilisateur.

## État au 7 décembre 2026, fin de journée (avant compactage)

Branche `feat/autel-3d-et-temple`, poussée. Les lignes « Reste » plus haut sont remplacées par celles-ci.

**Validé par l'utilisateur**
- Les nouveaux emblèmes des ascendances (« géniales ») : `utils/ascendancyEmblems.ts`, rendus par `AscendancyEmblem.vue`, maquette `design/ascendances-emblemes.design` (marquée validée), atelier `/atelier-emblemes`. Intégrés partout, sans ancien emblème restant : clés de voûte des portes, blason derrière la porte, « Tu portes », bandeau, `CrownDialog`, `PriestSaveDialog`, `AscendancyAltarNote`, fiche joueur de l'admin (`SeasonDashboard`), `AscendancyDoor` de l'atelier. Supprimés : `AscendancySigil.vue`, `utils/labyrinth3d/emblems.ts`.

**Fait, en attente du retour de l'utilisateur**
- Clés de voûte : emblème agrandi (`KEY_R` 0,58) et animé, propre à chaque ascendance (`emblemLight` dans `labyrinth.ts`) : battement et larme de sang du Vaal, lampes en ronde du Gambler, onde du Karui, flamme et rayons de l'Explorer.
- Traversée des portes refaite comme celle du Temple : un vrai passage voûté derrière chaque porte, éclairé dans la couleur de l'ascendance, la caméra qui s'y enfonce jusqu'au noir, puis le pouvoir qui en sort (et l'inverse en sortant). L'ancien halo raté a été retiré.
- Après « Pas encore » dans la modale de couronne, la caméra se recentre.
- Boîtes latérales (`RunicBox`) : seul l'intérieur défile, verticalement ; cadre et ornements fixes ; plus de défilement horizontal.

**Testé**
- Captures dans Chrome sans écran : entrée et sortie de porte, clés de voûte lisibles, blason, modale de couronne, panneau qui défile.
- Pas testé : la fluidité en temps réel de la traversée (la capture sans écran tourne à 2 images/s) ; l'affichage mobile du Labyrinthe ; un navigateur sans WebGL.

**Reste à faire**
1. Le retour de l'utilisateur sur la traversée, les clés de voûte animées et le recentrage.
2. Vérifier l'affichage mobile et petits écrans (cadrage des quatre portes, bandeau, blason).
3. Prévoir un repli sans WebGL (task-024).
4. Le compte de test joueur1 (`900000001`) a été passé en Perandus Gambler sur la base de dev pendant les essais ; son Labyrinthe est scellé (seuil du registre). Le remettre à « aucune » si l'utilisateur le souhaite. Le compte streamer est en Karui Guardian, choisi par l'utilisateur : ne pas y toucher.

## Point du 8 décembre 2026, avant la pause

**Validé par l'utilisateur** : la traversée, les clés de voûte et les animations du Labyrinthe lui conviennent.

Fait aujourd'hui :
- **Repli sans WebGL** : sans WebGL (ou avec `/ascendances?webgl=0`), la page montre la salle 2D `AscendancyHall` (les quatre portes avec leurs emblèmes, le choix et le changement, la couronne). Le pouvoir porté s'affiche dans la page avec ses registres et son bandeau (`AscendancyPower` en mode `flat`), toutes ses actions comprises. Test : `tests/e2e/ascendancies.spec.ts`.
- **Le Labyrinthe reste vivant** entre deux pages (`app.vue`, `<NuxtPage :keepalive>` limité à `LabyrinthPage`) : au retour, la scène est déjà construite, sans rechargement. La barre et la scène se rebranchent à chaque retour (`onActivated`). La scène ne dessine rien tant que la page est cachée. Le Temple n'est pas gardé : son état dépend du direct.

Reste (suivi dans task-024) : l'affichage sur mobile et petits écrans.
