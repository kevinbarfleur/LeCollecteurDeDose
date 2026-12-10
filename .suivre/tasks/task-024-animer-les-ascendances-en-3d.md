---
id: task-024
title: Animer les ascendances en 3D
status: done
order: c4
depends:
  - task-020
  - task-021
  - task-022
  - task-023
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
---

Animations 3D, à faire en dernier, avec la technologie de l'Autel 3D (`utils/altar3d/seal3d.ts`, `stoneMaps.ts`, `shatter.ts`, `sacrifice.ts`, `components/altar/AltarVaalSeal3D.vue`, labo `/atelier-autel-3d`). Méthode validée sur l'Autel : textures générées par le code (jamais de photos), lumières avec une source visible, vérification image par image par capture (Chrome headless, protocole DevTools).

**Temple** (vision validée par l'utilisateur, détail dans docs/TEMPLE.md « Vision du rendu final ») :
- portes de temple inca-aztèques en 3D, fermées ou ouvertes selon la session ;
- un sceau au centre des portes ; le streamer le clique : vibration, ouverture des portes, zoom vers l'intérieur, changement de scène ;
- vue d'ensemble intérieure : l'Autel du streamer au centre, toutes les cartes des participants en petit, côte à côte, à droite ; le tout dans un seul écran (l'UX de gauche et de droite est à retravailler) ;
- le sacrifice anime tout le Temple : destruction → l'Autel aspire aussi les cendres de chaque carte des viewers ; foil → la carte du streamer devient foil puis projette des rayons erratiques qui passent chaque carte en foil ; équivalents à concevoir pour chaque issue ;
- côté joueur, l'issue est déjà jouée sur sa carte avec les animations 2D actuelles.

**Ascendances** : bouclier Karui (apparition, brisure), rachat du Priest (la pierre recrache la carte), machine Perandus et livre de runes de l'Explorer en nouvelles scènes, avec un kit commun extrait de `seal3d.ts`.

**Passage en production** : fait pour l'Autel (8 décembre 2026), la 3D est partout, avec le repli 2D seulement sans WebGL. Tout se spécifie d'abord dans Hideout avec l'utilisateur. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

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


**Porte en conditions réelles, 6 décembre 2026** (`/atelier-porte`, page de développement).
- La porte occupe tout l'écran entre l'en-tête et le pied de page, au-dessus de la vraie page de l'Autel.
- **Plus de doublure** : c'est le vrai Autel de la page qu'on voit dans l'embrasure. La scène calcule à chaque image où l'Autel se trouverait en 3D, et la page y déplace et met à l'échelle son propre Autel (invisible tant qu'on n'a pas franchi le seuil). En fin de trajet, la position calculée est exactement sa place normale : la porte, sortie du champ, est retirée, et le reste de la page apparaît en fondu autour.
- **Mur et sol refaits** (`utils/labyrinth3d/masonry.ts`) :
  - chaque bloc et chaque dalle est une vraie géométrie, irrégulière, biseautée, écornée, légèrement désaxée, avec des joints creux ;
  - les blocs sont taillés autour de l'arche et du médaillon ; la frise est une vraie dalle sculptée posée dans son assise ;
  - une pierre fine générée en code et répétable : grain, litage, taches, piqûres, traces de ciseau ;
  - chaque bloc a son ton, ses arêtes usées plus claires et ses joints plus sombres ;
  - une couche de crasse par-dessus : suie au-dessus des torches, humidité et poussière au pied du mur, coulures sous la frise, fissures, poussière le long du mur au sol ;
  - les marches sont faites de pierres taillées ; une lumière rasante d'appoint fait ressortir l'usure du dallage.
- Si ce rendu convient, la même maçonnerie remplacera celle des autres scènes (`hall.ts`).

**Avancement (2026-12-07)** :
- les cinq scènes tournent en plein écran sur la vraie page : la salle des portes, la roue du Gambler, le livre de l'Explorer, les gardiens du Karui et le sablier gravé du Priest ;
- la traversée d'une porte est jouée par la caméra (`act('enter')` et `act('emerge')` dans labyrinth.ts, `stage.travel` pour le recul dans la scène du pouvoir), avec un voile de lumière dans la couleur de l'ascendance ;
- le sablier du Priest a été refait au niveau des autres scènes (salle maçonnée, socle-ziggourat gravé, runes de sang, sable synchronisé sur le sursis) ;
- le Priest garde la variante sablier ; la pyramide reste dans l'atelier si l'utilisateur la préfère.

## État au 7 décembre 2026, fin de journée (avant compactage)

**Où en est chaque scène** (toutes dans `utils/labyrinth3d/`, jouées en plein écran par `components/ascendancy/AscendancyPower.vue`)
- Salle des portes (`labyrinth.ts`) : passage voûté derrière chaque porte, traversée comme au Temple, clés de voûte animées. En attente du retour de l'utilisateur.
- Gambler (`gambler.ts`) : roue d'icônes, réactions mécaniques. Îlot central validé, le reste en attente (task-022).
- Karui (`karui.ts`) : refaite et validée, sauf la brisure (task-020).
- Explorer (`explorer.ts`) : livre retravaillé, en attente (task-023).
- Priest (`veneration.ts`) : autel de vénération, une Vaal Orb en lévitation dans un rayon rouge (task-021). Le tas d'orbes a été abandonné ; le sablier (`priest.ts`) reste dans l'atelier.

**Règles de l'utilisateur pour toutes les scènes** (à garder)
- Scènes en plein écran, caméra qui entre et sort par les portes, interface du design system posée dans la scène, jamais dans une boîte.
- Une mise en avant se ressent mécaniquement dans l'objet (une pièce qui se soulève, des clous qui s'allument, une pierre qui s'avance), jamais par un calque ou une zone surlignée.
- Pas d'effets gratuits qui sortent de l'objet (pièces, fumée, étincelles) : ils ont été jugés ratés.
- Qualité égale partout : textures générées par le graveur (`carving.ts`) et la maçonnerie (`masonry.ts`), pas d'objet nu à côté d'un objet détaillé. Pas de visages sculptés procéduraux : ils rendent ridicule.

**Outils**
- Captures : Chrome sans écran par le protocole DevTools (2 images/s, suffisant pour des images fixes).
- Vidéo fluide : fenêtre Chrome visible et screencast DevTools (voir task-020).

**Reste à faire**
1. Les retours en attente listés ci-dessus.
2. Un repli sans WebGL pour `/ascendances` (aujourd'hui la page suppose WebGL).
3. Vérifier la tenue sur une machine modeste et sur mobile (poids des textures gravées, ombres, halo lumineux).
4. Temple : la vision du rendu final reste dans docs/TEMPLE.md ; la porte 3D et la salle des Autels en orbite sont faites (commits du 6 décembre).

## Retours du 7 décembre 2026, après compactage

**Validé par l'utilisateur** : la traversée des portes et les clés de voûte animées, la roue du Gambler, le livre de l'Explorer.
**Refait** : le Priest (autel de vénération, task-021). **Changé** : le Karui arrive déjà levé si son bouclier est actif (task-020).
**Pas encore regardé** : la brisure du bouclier Karui.

## Passe de performance (7 décembre 2026)

Demande de l'utilisateur : des gels partout entre les scènes, à l'arrivée sur une page, pendant les chargements asynchrones et les transitions.

**Fait** (détail et règles dans docs/CHANTIER_TECHNIQUE.md, « Fluidité des scènes 3D »)
- `utils/cooperative.ts` : travail découpé synchronisé sur les images (`breathe`, `slicer`, `runSliced`). L'Autel l'utilise aussi : l'ancien `scheduler.yield()` affamait l'écran (9 images/s pendant 4 s).
- Gravures, pierres, murs, sols et crasse calculés par tranches dans toutes les scènes du Labyrinthe et dans la porte du Temple.
- `stage.compile()` : shaders précompilés en arrière-plan, exactement comme ils seront dessinés (compositeur, ombres, bloom, sortie), puis les textures envoyées une par image. Le passage à `PCFShadowMap` évite une recompilation complète au premier dessin.
- Autel : balayage par lignes au lieu de tests pixel par pixel, éclats et copeaux construits un par un.

**Mesuré** : `/ascendances` à chaud passe de 3,7 s de gels à moins de 0,7 s, aucune image au-delà de 100 ms, sortie et retour par la porte compris. L'Autel passe de 5,3 s à 0,6 s. Le Temple est à 0,25 s. Toutes les scènes de l'atelier ont été recapturées sans changement d'aspect.

**Reste**
- Au tout premier passage d'un navigateur : l'environnement de reflets (PMREM, ~200 ms par scène) et le code pas encore optimisé.
- À tester par l'utilisateur sur sa machine, et sur une machine modeste.

## Point du 8 décembre 2026, avant la pause

Les animations sont validées par l'utilisateur. Le repli sans WebGL et le Labyrinthe gardé vivant entre deux pages sont faits (détails dans task-019).

**Reste à faire**
1. Essayer sur une machine modeste et sur mobile (poids des scènes, cadrage des quatre portes).
2. Le tout premier passage d'un navigateur reste plus lent (reflets PMREM, environ 200 ms par scène).

## Point du 8 décembre 2026, en soirée

**Audit mobile et machine modeste** (build de production, Pixel 7 émulé, processeur 4 fois plus lent, WebGL logiciel sans carte graphique) :
- Aucune erreur, aucune requête en échec, aucun défilement horizontal, sur `/`, `/collection`, `/trades`, `/ascendances`, `/altar`, `/temple`, `/guide`, `/ladder`.
- Pages chargées en 0,6 à 3,2 s.
- Scènes prêtes : Labyrinthe 2,1 s, Temple 5,3 s, Autel 11,6 s.
  Ces deux derniers chiffres sont pessimistes : sans carte graphique, la 3D tourne sur le processeur.
- Défaut relevé, antérieur : sur téléphone, la languette du panneau d'activité, collée au bord droit, passe sur le contenu de toutes les pages.

**Reste à faire** : un essai sur un vrai téléphone et une vraie machine modeste.

## Clôture du 9 décembre 2026

Les animations sont validées, le repli sans WebGL et le Labyrinthe gardé vivant sont faits.
Le téléphone ne joue plus (task-030) : il ne reste qu'un essai sur une vraie machine modeste, suivi dans task-028.
