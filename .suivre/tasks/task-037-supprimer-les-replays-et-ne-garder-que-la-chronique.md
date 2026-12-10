---
id: task-037
title: Supprimer les replays et ne garder que la chronique
status: done
priority: high
order: a7
created: 2026-12-10T09:38:33.235Z
updated: 2026-12-10T19:59:34.430Z
---

Demande de l'utilisateur (10 décembre 2026), à faire avant l'ouverture du 11 décembre.
**Décision prise à 80 % seulement** : en discuter d'abord avec l'agent ingénieur, ne rien supprimer avant l'accord de l'utilisateur.

Constat de l'utilisateur : pendant la saison 1, personne ne regardait les replays.
Le système coûte beaucoup de complexité pour un usage quasi nul.
On garde le résultat de chaque Vaal et la chronique, le journal où tout le monde voit ce qui s'est passé.
On retire seulement le fait de cliquer sur une entrée pour revoir la scène.

## Ce qui existe aujourd'hui (lecture du code, 10 décembre 2026)

### Saison 2, ce que voient les joueurs

- La chronique (`components/home/SacrificeChronicle.vue`) s'affiche sur l'accueil (`pages/index.vue`), dans le panneau d'activité (`components/ui/ActivityLogsPanel.vue`) et en petit sur l'Autel (`components/altar/LegacyAltar.vue:3073`).
- Chaque entrée porte un bouton de lecture (`SacrificeChronicle.vue:107`) : `/altar/<replay_id>` pour une Vaal de l'Autel, `/temple/<temple_id>` pour un sacrifice du Temple.
- `/altar/<id>` (`pages/altar/[id].vue`) lit `/api/sets/ritual/<id>` (`server/api/sets/ritual/[id].get.ts`) et ouvre l'Autel en « Rediffusion » : le joueur glisse une orbe et l'animation du verdict enregistré se rejoue (`LegacyAltar.vue:2334`, bandeau vers `LegacyAltar.vue:2682`).
- Ce n'est pas un enregistrement : aucun geste n'est stocké. La rediffusion relit la ligne de `collector.corruptions`, la même qui nourrit la chronique.
- Aucun test de bout en bout ne couvre `/altar/<id>`, et le bot ne poste aucun lien vers ces pages.

### Héritage de la saison 1 (Supabase), inactif en saison 2

- L'enregistreur du geste à la souris : `composables/useReplayRecorder.ts` (410 lignes), avec ses préférences d'enregistrement par issue, sa fenêtre de partage et ses appels dans `LegacyAltar.vue` (vers les lignes 835 à 990, 1797 à 1915, 2205, 2291 et 3267).
- Le lecteur : `pages/replay/[id].vue` (1852 lignes), `layouts/replay.vue`, `composables/useReplayPlayer.ts`, `utils/replayInterpolation.ts`, `types/replay.ts`, `i18n/locales/fr/replay.json`.
- En saison, `/replay/*` répond déjà 404 (`middleware/sets.global.ts:8`) et l'enregistrement ne démarre jamais : l'Autel de saison est en mode `practice` (`LegacyAltar.vue:102`), et `startAutoRecording` s'arrête alors tout de suite (`LegacyAltar.vue:937`).
- C'est là qu'est l'essentiel de la complexité (environ 3 000 lignes), et c'est du code mort pour la saison 2.

## Proposition

À retirer :
- Le bouton de lecture de la chronique, ses styles, et la prop `external` de `SacrificeChronicle.vue` qui n'existe que pour lui.
- La page `/altar/<id>`, la route `/api/sets/ritual/<id>`, la prop `seasonReplay` de l'Autel et son bandeau.
- Tout l'héritage Supabase listé plus haut, avec son code dans `LegacyAltar.vue`.
- Les textes devenus orphelins (`altar.live.replay*`, `altar.errors.ritualNotFound`, `home.chronicle.replay`, `activityLogs.replay`, `activityLogs.watchReplay`, `meta.replay`, `replay.json`), les entrées de `tools/wording/config.mjs` et les constantes de `constants/timing.ts` qui ne servent qu'au replay.

À garder :
- `collector.corruptions`, la chronique et son interrupteur `activity_visible` dans l'admin.
- La colonne `collector.corruptions.replay_id` : c'est l'identifiant public de chaque Vaal, la clé de la chronique (`server/utils/seasonChronicle.ts:2`) et le départage de son tri (`server/api/sets/chronicle.get.ts:10`).
La renommer demande une migration et une mise à jour des droits du rôle du site (`tools/catalog/seed.mjs:58`) : inutile pour l'ouverture.

Même mot, autre chose, à ne pas toucher :
- Les requêtes rejouées sans effet en base (`begin_ascendancy_action`, `begin_admin_request`, les tests « a replay returns the same result ») : c'est la protection contre le double paiement.
- Les ouvertures de boosters rejouées dans le Coffre (`components/collection/BoosterOpening.vue`, branche `feat/booster-reveal`).
- Le bouton « Rejouer » des répétitions du Temple (`components/temple/TempleSession.vue:301`).

## Questions pour la discussion

1. Le lien d'une entrée du Temple vers sa session (`/temple/<id>`) : le garder, puisque c'est la salle et pas une rediffusion, ou le retirer aussi pour une chronique uniforme ?
2. `/altar/<identifiant>` après la suppression : 404, ou renvoi vers `/altar` ?
3. Retirer l'héritage Supabase dans le même passage, ou seulement la rediffusion de saison avant l'ouverture et l'héritage ensuite ? `docs/TEXTES.md:25` prévoyait de garder l'ancien site jusqu'à la mise en production.
4. `types/database.ts` décrit la table Supabase `replays` : vérifier s'il est généré avant d'y toucher.

## Vérification attendue

- `npm test`, la vérification des types et la suite de bout en bout passent.
- La chronique s'affiche sur l'accueil, dans le panneau d'activité et sur l'Autel, sans bouton de lecture.
- `/altar/<identifiant d'une Vaal>` ne montre plus de rediffusion.
- Une vraie Vaal à l'Autel apparaît toujours dans la chronique.

## Comments

### 2026-12-10T19:59:18.454Z

Décision du 10 décembre : retrait minimal avant l'ouverture. Le bouton de lecture de la chronique est coupé (replayLinks = false dans components/home/SacrificeChronicle.vue), le code reste en place. Le nettoyage complet est task-038, après le lancement.

### 2026-12-10T19:59:34.160Z

Décision du 10 décembre : retrait minimal avant l'ouverture. Le bouton de lecture de la chronique est coupé (replayLinks = false dans components/home/SacrificeChronicle.vue), le code reste en place. Le nettoyage complet est task-038, après le lancement.
