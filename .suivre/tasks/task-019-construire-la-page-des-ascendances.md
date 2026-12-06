---
id: task-019
title: Construire la page des ascendances
status: backlog
order: b7
depends:
  - task-018
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T03:40:00.000Z
---

Page des ascendances. Spec : docs/ASCENDANCES.md (indices de chaque section : docs/ASCENDANCES_ET_ECHANGES.md).

**Données disponibles (serveur fait, task-018)** : `GET /api/sets/ascendancies` → `registry`, `registryNeeded`, `visible` (page visible à partir de 20 %), `current`, `changeCost`, `ascendancies` [{`id`, `feat {value, target}`, `unlockedAt`}] (ids : `vaal_priest`, `perandus_gambler`, `karui_guardian`, `kalguuran_explorer`), `shield`, `shieldCost`, `reprieve`, `orbs`. Lire cet état enregistre les déblocages atteints. `POST {action: 'choose', ascendancy, requestId}` : premier choix gratuit, changement à 50 orbes, refus pendant un sursis du Priest, bouclier perdu en quittant le Karui. Tests : admin → action `ascendancy` (attribuer sans exploit) via `/api/sets/admin`.

**À faire** :
1. Maquette Hideout avec l'utilisateur : quatre sections anonymes avec leur indice, progression de l'exploit sans révéler le nom, révélation au déblocage, choix et changement payant avec confirmation, ascendance active mise en avant.
2. Intégration 2D, puis entrée dans la navigation (et un accès à l'attribution d'ascendance dans l'admin, fiche Joueurs, utile pour les tests).
3. Les effets visuels liés aux passifs viennent avec task-020, task-021 et task-024. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).
