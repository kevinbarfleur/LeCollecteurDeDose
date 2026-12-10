---
id: task-020
title: Construire le Karui Guardian
status: done
order: b8
depends:
  - task-018
  - task-008
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
---

Karui Guardian. Spec : docs/ASCENDANCES.md.

**Serveur fait le 7 décembre 2026** (`db/neon/013_ascendancies.sql`, tests `tools/db/ascendancies.test.mjs`, `tools/db/karui-events.test.mjs`) :
- bouclier à 10 orbes (`karui_buy_shield`), un seul actif, sans expiration, réservé au Karui ;
- à l'Autel : une destruction ou une perte de brillance devient « rien », le bouclier est consommé ; l'issue bloquée est gardée (`corruptions.blocked_outcome`) et renvoyée par `/api/sets/corrupt` sous `shielded` ; les issues positives et la transformation passent ;
- dans le chat : `threatenedCards` (`twitch-bot/season-event-store.mjs`) détecte une carte perdue pour de bon, une foil ternie ou une orbe perdue ; `karui_absorb` consomme le bouclier, retire l'effet et le bot annonce une réplique des ancêtres (`collector.ascendancy_lines`, kind `karui_shield`, variable `{username}`). Un échange de carte (swap) ou une nouvelle foil n'est pas une menace ;
- aucun effet au Temple (décision de l'utilisateur) ; bouclier perdu sans remboursement en changeant d'ascendance.

**API** : `POST /api/sets/ascendancies {action: 'shield', requestId}` ; état du bouclier dans `GET /api/sets/ascendancies` (`shield`, `shieldCost`).

**Reste** :
1. Interface à spécifier dans Hideout : achat et état du bouclier (près de l'Autel), message quand le bouclier se brise (`shielded` dans la réponse de la Vaal), réplique affichée sur le site.
2. Édition des répliques dans l'admin (table `ascendancy_lines`).
3. Animation 3D du bouclier sur l'Autel : task-024.
4. Vérifier sur le vrai chat lors de l'activation. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**Avancement (2026-12-07)** : le pouvoir est jouable en plein écran derrière sa porte (`components/ascendancy/AscendancyPower.vue`). L'objet 3D se clique, et le bandeau d'action et les registres latéraux utilisent le design system. Pour le Karui, l'Explorer et le Priest, l'effet est aussi affiché sous l'Autel réel (`AscendancyAltarNote.vue`) : bouclier tenu, sceau brisé, sursis avec rachat. Reste : la validation par l'utilisateur.

## État au 7 décembre 2026, fin de journée (avant compactage)

Les lignes « Reste » plus haut sont remplacées par celles-ci. Les répliques des ancêtres sont déjà modifiables dans l'admin (commit `8172eab`, migration 017).

**Validé par l'utilisateur**
- La nouvelle scène Karui (`utils/labyrinth3d/karui.ts`, commit `ee40c34`), qui remplace les totems à visages et le bouclier à « yeux globuleux » jugés ridicules :
  - deux stèles de pierre gravées comme l'Autel : l'emblème karui à leur tête, une épine de jade avec quatre nœuds, des korus, les dents du taniwha, une vasque de bronze ;
  - le bouclier, qui est l'emblème validé en 3D : pounamu poli incrusté d'or, dents du taniwha autour du bord, un jade taillé au cœur dans un chaton d'or, deux plumes de huia, posé dans un berceau de bronze sur un socle gravé. Le contour vient de `karuiShieldOutline` (`utils/ascendancyEmblems.ts`), le même que l'emblème 2D.
- La levée : le jade monte les stèles, le feu des ancêtres s'allume en vert, deux fils d'esprit rejoignent le bouclier, qui se lève de son berceau.
- La barrière : un quadrillage triangulaire (les dents du taniwha) qui couvre toute la vue, lancé en éclats depuis le cœur du bouclier, éclatant, puis apaisé en voile. La géométrie reste régulière ; chaque trait a sa propre opacité (la plupart presque éteints), et des nappes d'énergie le traversent lentement (« beaucoup mieux, c'est ce à quoi je m'attendais »).
- Retirés à la demande de l'utilisateur, à ne pas remettre : le contour en forme de bouclier autour de la barrière, l'ondulation et le décalage des nœuds, les décharges électrostatiques, l'onde de choc au clic.

**Vidéo teaser**
- `C:\Users\kbarf\Videos\karui-activation.mp4` (1920×1080, 30 i/s, 16 s) : la levée complète avec un léger travelling avant.
- Méthode qui marche : une fenêtre Chrome visible, rendue par la carte graphique, filmée par le screencast du protocole DevTools, puis réassemblée par ffmpeg (script `screencast.mjs`, dans le dossier temporaire de session). Le Chrome sans écran (SwiftShader) et une horloge virtuelle donnaient des images noires : à éviter.

**Testé**
- Types sans nouvelle erreur, captures dans l'atelier `/atelier-labyrinthe-3d?piece=karui`, levée filmée en temps réel par le GPU.
- Pas testé : l'animation de brisure (« Une menace frappe » dans l'atelier : la barrière brûle en rouge depuis un point d'impact, vole en éclats vers le joueur, le bouclier retombe, les feux s'éteignent) n'a pas été revue par l'utilisateur. La levée réelle depuis la page n'a pas été rejouée avec un vrai achat de bouclier.

**Reste à faire**
1. Le retour de l'utilisateur sur la brisure.
2. Tester sur la page réelle : acheter le bouclier (10 orbes) depuis `/ascendances` avec le compte streamer, vérifier que la scène se lève et que, à la réouverture, un bouclier actif est bien levé.
3. Décider si, à la réouverture de la page, la levée complète (environ 9 s) se rejoue à chaque fois ou si la scène arrive directement levée.
4. Jouer la brisure quand le bouclier sert vraiment (aujourd'hui elle n'existe que dans l'atelier ; le bouclier consommé à l'Autel est seulement signalé par `AscendancyAltarNote`).
5. Vérifier sur le vrai chat, à l'activation, qu'une menace consomme le bouclier et que le bot dit une réplique des ancêtres.

## Retours du 7 décembre 2026, après compactage

**Décision de l'utilisateur** (point 3 ci-dessus tranché) : tant que le bouclier est levé, l'animation ne se rejoue pas. Le joueur qui arrive sur sa page avec un bouclier actif trouve la scène déjà levée. La levée complète ne se joue qu'au moment où il paie pour lever le bouclier (après qu'une menace l'a consommé).

**Fait** : action `raised` dans `karui.ts` (tout à l'état levé d'un coup : jade, feux, fils, bouclier, barrière apaisée), appelée par `AscendancyPower.vue` quand `state.shield` est actif ; l'achat appelle toujours `raise`. Bouton « Déjà levé (retour sur la page) » dans l'atelier.

**Brisure** : l'utilisateur ne l'a pas encore regardée.

## Point du 8 décembre 2026, avant la pause

**Validé par l'utilisateur** : les effets et animations de la scène.

**Reste à faire**
1. Jouer la brisure quand le bouclier sert vraiment, hors atelier (aujourd'hui, à l'Autel, seul `AscendancyAltarNote` le signale).
2. Vérifier sur le vrai chat, à l'activation, qu'une menace consomme le bouclier et que le bot dit sa réplique.

## Point du 8 décembre 2026, en soirée

**Fait** : la brisure se joue quand le bouclier a vraiment servi.
Quand un bouclier a été consommé (à l'Autel ou dans le chat) depuis le dernier passage, la scène du Karui le montre levé puis le brise, une seule fois, quand la caméra est arrivée.
- Base : `collector.karui_last_break(player)` (migration 022, appliquée), lue par `GET /api/sets/ascendancies` (`shieldBroken`).
- Scène : action `shatter` de `utils/labyrinth3d/karui.ts` ; déclenchement dans `AscendancyPower.vue`, mémorisé dans le navigateur (`collecteur:karui-break-seen`).
- Test de bout en bout : « un bouclier brisé en son absence se brise une fois sous ses yeux » (`tests/e2e/ascendancies.spec.ts`) ; test SQL dans `tools/db/ascendancies.test.mjs`.

**Reste à faire** : vérifier sur le vrai chat, à l'activation, qu'une menace consomme le bouclier et que le bot dit sa réplique.

## Clôture du 9 décembre 2026

Tout est fait côté site. La vérification sur le vrai chat continue dans task-007.
