---
id: task-019
title: Construire la page des ascendances
status: doing
order: b7
depends:
  - task-018
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T09:00:00.000Z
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
