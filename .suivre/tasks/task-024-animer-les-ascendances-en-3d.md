---
id: task-024
title: Animer les ascendances en 3D
status: doing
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

**7 décembre 2026 · laboratoire 3D du Labyrinthe** : `/atelier-labyrinthe-3d`, en dev seulement. Chaque pièce a deux propositions et un bouton par animation :
1. **La porte d'épreuve**, avec le choix de l'ascendance et d'un emblème en or massif ou en cristal :
   - A, porte de pierre : battants, trois lampes d'épreuve, poussière et lumière à l'ouverture, halo de couronnement ;
   - B, voile divin : arche de marbre doré, dalle qui se fissure puis éclate, voile vivant traversé par l'emblème.
2. **La machine du Gambler**, sur la vraie table de gains :
   - A, la roue, avec des secteurs à la taille réelle des chances, un cliquet et une pluie de pièces ;
   - B, le bandit, avec un cabinet laqué, trois rouleaux et un levier.
3. **Le bouclier Karui** :
   - A, bouclier sculpté et dôme des ancêtres que l'éclair fait voler en éclats ;
   - B, trois totems de Tukohama reliés par des arcs verts.
4. **Le livre de runes** :
   - A, grimoire, runes en orbite, cercle de glyphes et carte gardée ;
   - B, forge kalguurane, avec six alvéoles et une colonne de feu bleu.
5. **Le sursis du Priest** :
   - A, pyramide vaal veinée de sang, tourbillon et anneau de runes qui s'éteignent ;
   - B, sablier de sang.

Le code est dans `utils/labyrinth3d/` :
- `stage.ts` : rendu, halo lumineux, interpolations ;
- `materials.ts` : pierre, marbre, or, bronze, bois, cuir, parchemin, tous générés en code ;
- `emblems.ts`, `door.ts`, `gambler.ts`, `karui.ts`, `explorer.ts`, `priest.ts`, `card.ts`.

La page est `components/labyrinth3d/LabStage.vue` et `pages/atelier-labyrinthe-3d.vue`.

**Reste** :
1. Les choix de l'utilisateur, proposition par proposition.
2. Une deuxième passe d'art sur les pièces retenues.
3. L'intégration dans la vraie page des ascendances et à l'Autel, avec repli 2D sans WebGL.

**Deuxième passe, 7 décembre 2026, d'après les retours de l'utilisateur.** Tout doit atteindre le niveau de travail de l'Autel 3D.
- **Le graveur** (`utils/labyrinth3d/carving.ts`) généralise la méthode de l'Autel :
  - un dessin unique (silhouette, plaques, creux, gravures incrustées de bronze, gemmes, fissures, inscriptions) devient un vrai relief ;
  - ce relief donne toutes les textures : couleur de pierre avec la saleté des creux, normales, ombrage des creux, rugosité, métal, lueur ;
  - la palette est celle de l'Autel.
- **Le décor commun** (`hall.ts`) : maçonnerie et frise, dalles, torches, lumière principale.
- **Choix retenus** :
  - porte de pierre (A) ;
  - roue (A) en style aztèque, devenue une pierre du soleil ;
  - totems de Tukohama (B) ;
  - grimoire (A).
- **Porte** : derrière les battants ouverts, rien que le noir. « Traverser » est une transition de page : la caméra passe le seuil, l'Autel apparaît au loin (doublure tirée du vrai dessin du sceau), la caméra le rejoint, puis la vraie page de l'Autel prend le relais en fondu. En production, le conteneur occupera presque tout l'écran, avec l'en-tête et le pied de page visibles.
- **Priest** : en attente de la réflexion de l'utilisateur.

