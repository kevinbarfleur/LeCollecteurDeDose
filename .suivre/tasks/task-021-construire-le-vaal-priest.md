---
id: task-021
title: Construire le Vaal Priest
status: done
order: b9
depends:
  - task-018
  - task-008
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
---

Vaal Priest. Spec : docs/ASCENDANCES.md.

**Serveur fait le 7 décembre 2026** (`db/neon/013_ascendancies.sql`, tests `tools/db/ascendancies.test.mjs`) :
- +5 orbes ajoutées à la première réclamation du jour (`claim_vaals` ; le message du chat `!vaals` n'annonce pas encore ce bonus, `twitch-bot/chat-vaals.mjs`) ;
- une destruction à l'Autel ouvre un sursis de 10 minutes (`priest_reprieves`) : la carte a quitté l'inventaire, `reprieveId` est renvoyé par `/api/sets/corrupt` ;
- `priest_redeem` : 5 orbes de rachat + 1 orbe pour la nouvelle Vaal, dans la même transaction ; la nouvelle Vaal est une vraie corruption (jauge, exploits) et peut ouvrir un nouveau sursis ; requête idempotente ; refus après expiration (destruction définitive) ;
- pas de changement d'ascendance pendant un sursis ; aucun sursis au Temple.

**API** : `POST /api/sets/ascendancies {action: 'redeem', reprieveId, requestId}` → `{outcome, resultUid, reprieveId}` ; sursis en cours dans `GET /api/sets/ascendancies` (`reprieve {id, uid, foil, expiresAt, cost}`).

**Reste** :
1. Interface à spécifier dans Hideout : juste après une destruction, proposer le rachat avec le compte à rebours et le coût, puis rejouer la Vaal sur l'Autel avec l'animation de l'issue (`LegacyAltar` sait déjà jouer une issue imposée : voir `templePlay` et `seasonCorrupt`).
2. Annonce du bonus dans `!vaals`.
3. Animation 3D du rachat (la pierre recrache la carte) : task-024. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**Avancement (2026-12-07)** : le pouvoir est jouable en plein écran derrière sa porte (`components/ascendancy/AscendancyPower.vue`). L'objet 3D se clique, et le bandeau d'action et les registres latéraux utilisent le design system. Pour le Karui, l'Explorer et le Priest, l'effet est aussi affiché sous l'Autel réel (`AscendancyAltarNote.vue`) : bouclier tenu, sceau brisé, sursis avec rachat. Reste : la validation par l'utilisateur.

## État au 7 décembre 2026, fin de journée (avant compactage)

Les lignes « Reste » plus haut sont remplacées par celles-ci. Le flux du Priest a changé (commit `817e4d8`, migration 018 ; doc à jour dans docs/ASCENDANCES.md) :
- dès que la Vaal détruit une carte du Priest, `PriestSaveDialog` demande à l'Autel : la laisser partir (`priest_release`), ou la sauver pour `priest.redeem_cost` (`priest_save`) ;
- la carte sauvée revient sur l'Autel, retenue : c'est la seule carte vaalable tant qu'elle n'y est pas repassée (déclencheur `priest_hold_guard` sur `corruptions`) ; si elle est détruite encore, la question revient ;
- derrière la porte : plus de sablier. Un pilier au-dessus de l'abîme et un tas d'orbes de Vaal (l'image du site) qui tombent, roulent et chutent dans le vide (`utils/labyrinth3d/hoard.ts`, physique allégée, commits `fcef0e3`, `39d2d2e`, `cc3b352`). Le modèle 3D `public/models/vaal-orb.glb` existe mais l'image 2D rend mieux et a été gardée.

**Testé** : tests SQL (`tools/db/ascendancies.test.mjs`, 72 tests verts au total).

**Reste à faire**
1. Le retour de l'utilisateur sur la nouvelle scène du tas d'orbes et sur la fenêtre de la spirale.
2. Tester le flux complet à l'Autel réel avec un compte Priest : destruction → fenêtre → sauver → carte retenue → Vaal refusée sur une autre carte → revaal. Outil : `COLLECTEUR_ALLOW_TEST_PLAYERS=1 npm run db:test-reprieve` (attention : il passe le streamer en Vaal Priest ; le remettre ensuite en Karui Guardian, l'ascendance choisie par l'utilisateur).
3. Annoncer le bonus de +5 orbes du Priest dans la réponse de `!vaals` (`twitch-bot/chat-vaals.mjs` ne le dit toujours pas).

## Retours du 7 décembre 2026, après compactage

**Décision de l'utilisateur** : le tas d'orbes « n'est pas beau », abandonné (`hoard.ts` supprimé). À la place, un autel de vénération avec une seule Vaal Orb en lévitation et un rayon rouge maléfique qui tombe de la voûte, plus compatible avec le mélange de la scène 3D et de l'image 2D de l'orbe.

**Fait** (`utils/labyrinth3d/veneration.ts`, branché dans `AscendancyPower.vue`, atelier `/atelier-labyrinthe-3d?piece=veneration`)
- Autel à trois degrés de la pierre de la salle, corps gravé (masque du grand prêtre tiré de l'emblème, panneau creusé, colonnes de runes de sang qui luisent, chevrons), table débordante, sang coulé peint sur la face et taches de sang séché sur les marches.
- Anneau de runes et spirale de la Vaal gravés dans la table, sous l'orbe.
- Deux cornes de bronze noir effilées qui tiennent l'orbe sans la toucher.
- L'orbe : l'image du site sur un plan toujours face à la caméra, qui flotte et tourne un peu ; un shader l'éclaire par le haut (bord supérieur rouge vif, bas plus sombre), un reflet faible des runes par en dessous. Une sphère invisible projette son ombre sur la table.
- Le rayon : trois nappes additives (halo large, rayon, cœur fin), stries qui descendent lentement, projecteur rouge avec ombres et lumière diffuse sur les marches, cendres qui tombent dans le rayon. Tout bat comme un cœur (deux coups, un repos) : rayon, runes, orbe.
- Une trentaine de bougies rouges, noires et quelques-unes couleur d'os, de hauteurs différentes, avec flaques de cire et flammes vacillantes ; deux torches faibles aux murs.

**Testé** : captures GPU dans l'atelier. Pas testé : la vraie page `/ascendances` avec un compte Priest (le streamer est en Karui et ne doit pas changer ; joueur1 a son Labyrinthe scellé).

**Reste à faire**
1. Le retour de l'utilisateur sur l'autel de vénération.
2. La fenêtre de la spirale, le flux complet à l'Autel réel et l'annonce du bonus dans `!vaals` (points 2 et 3 de la section précédente).

## Vérification du 7 décembre 2026 (question de l'utilisateur)

Le choix à l'Autel est bien implémenté de bout en bout :
- **Base** : sursis créé par la corruption pour un Priest seulement (`current_ascendancy = 'vaal_priest'`, migration 015) ; `priest_save`, `priest_release` et la carte retenue (018).
- **API** : `POST /api/sets/ascendancies`, actions `save` et `release`.
- **Autel** : `SeasonAltar.vue` ouvre `PriestSaveDialog` en mode réel seulement, pour un Priest seulement, environ 3 s après l'effritement de la carte.
- **Tests SQL** : sauvegarde, refus, rejeu sans double paiement, expiration, boucle.

Il reste à jouer ce flux dans un vrai navigateur. Le streamer est en ce moment en Vaal Priest (changé par l'utilisateur) : la scène de l'autel de vénération a été vérifiée sur la vraie page `/ascendances` avec son bandeau.

## Point du 8 décembre 2026, avant la pause

**Validé par l'utilisateur** : l'autel de vénération.

**Reste à faire**
1. Tester le flux complet à l'Autel réel avec un compte Priest (destruction, fenêtre, rachat, carte retenue, revaal).
2. Annoncer le bonus de +5 orbes dans la réponse de `!vaals` (`twitch-bot/chat-vaals.mjs`).

## Point du 8 décembre 2026, en soirée

**Fait**
- `!vaals` annonce le bonus du Priest : « reçoit 25 orbes de Vaal, plus 5 pour le Vaal Priest ».
  Le bonus est noté sur la réclamation (`vaal_claims.bonus`, migration 021, appliquée) et lu par `twitch-bot/chat-vaals.mjs`.
  Test : `tools/db/ascendancies.test.mjs`.
  **Le bot doit être reconstruit et relancé** pour le dire.
- Le flux complet à l'Autel réel est testé de bout en bout (`tests/e2e/altar.spec.ts`) : sursis, « La sauver », carte retenue seule proposée, nouvelle Vaal sur elle ; et « La laisser partir ».

**Reste à faire** : rien côté site.

## Clôture du 9 décembre 2026

Tout est fait côté site et bot. Il reste à reconstruire et relancer le bot (task-027), puis à l'entendre en live (task-007).
