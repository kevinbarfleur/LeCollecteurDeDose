---
id: task-021
title: Construire le Vaal Priest
status: doing
order: b9
depends:
  - task-018
  - task-008
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T09:00:00.000Z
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
