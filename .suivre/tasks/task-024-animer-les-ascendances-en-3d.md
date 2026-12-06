---
id: task-024
title: Animer les ascendances en 3D
status: backlog
order: c4
depends:
  - task-020
  - task-021
  - task-022
  - task-023
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T03:40:00.000Z
---

Animations 3D, à faire en dernier, avec la technologie de l'Autel 3D (`utils/altar3d/seal3d.ts`, `stoneMaps.ts`, `shatter.ts`, `sacrifice.ts`, `components/altar/AltarVaalSeal3D.vue`, labo `/atelier-autel-3d`). Méthode validée sur l'Autel : textures générées par le code (jamais de photos), lumières avec une source visible, vérification image par image par capture (Chrome headless, protocole DevTools).

**Temple** (vision validée par l'utilisateur, détail dans docs/TEMPLE.md « Vision du rendu final ») :
- portes de temple inca-aztèques en 3D, fermées ou ouvertes selon la session ;
- un sceau au centre des portes ; le streamer le clique : vibration, ouverture des portes, zoom vers l'intérieur, changement de scène ;
- vue d'ensemble intérieure : l'Autel du streamer au centre, toutes les cartes des participants en petit, côte à côte, à droite ; le tout dans un seul écran (l'UX de gauche et de droite est à retravailler) ;
- le sacrifice anime tout le Temple : destruction → l'Autel aspire aussi les cendres de chaque carte des viewers ; foil → la carte du streamer devient foil puis projette des rayons erratiques qui passent chaque carte en foil ; équivalents à concevoir pour chaque issue ;
- côté joueur, l'issue est déjà jouée sur sa carte avec les animations 2D actuelles.

**Ascendances** : bouclier Karui (apparition, brisure), rachat du Priest (la pierre recrache la carte), machine Perandus et livre de runes de l'Explorer en nouvelles scènes, avec un kit commun extrait de `seal3d.ts`.

**Passage en production** de la 3D avec repli 2D (aujourd'hui `seal3d` n'est actif que dans le labo de dev). Tout se spécifie d'abord dans Hideout avec l'utilisateur. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**Ajout du 7 décembre 2026 · le Labyrinthe des ascendances.** L'utilisateur veut une scène 3D vraiment animée pour le choix des ascendances, dans l'esprit du Labyrinthe d'Izaro. Pistes :
- quatre portes d'épreuve qui s'ouvrent quand l'exploit est accompli ;
- la lumière et l'emblème de chaque ascendance ;
- la couronne et l'Autel de l'Ascendance au choix ;
- les battants qui se referment au changement.

Base 2D : `design/ascendances.design` et `components/ascendancy/`.

