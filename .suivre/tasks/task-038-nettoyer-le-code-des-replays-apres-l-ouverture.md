---
id: task-038
title: Nettoyer le code des replays après l'ouverture
status: backlog
priority: low
order: b11
created: 2026-12-10T19:59:44.817Z
updated: 2026-12-10T19:59:44.817Z
---

À faire après l'ouverture de la saison 2, sans urgence : rien de ce qui est listé ici n'est visible des joueurs.

## Situation au 10 décembre 2026

Décision de l'utilisateur, la veille de l'ouverture : on retire les replays et on garde la chronique (personne ne les regardait en saison 1).
Pour ne rien casser avant le lancement, le retrait est minimal : les accès sont coupés, le code reste en place.

- Le seul accès des joueurs était le bouton de lecture de chaque entrée de la chronique (`components/home/SacrificeChronicle.vue`), affichée sur l'accueil, dans le panneau d'activité et sur l'Autel.
- Il est coupé par l'interrupteur `replayLinks = false` en tête de ce composant. Le remettre à `true` rétablit le bouton tel quel.
- Ce bouton menait à `/altar/<replay_id>` pour une Vaal de l'Autel, et à `/temple/<temple_id>` (la salle) pour un sacrifice du Temple.
- La page `/altar/<id>` répond toujours si on tape son adresse, mais aucun lien n'y mène : ni le site, ni le bot.

## Le nettoyage à faire

Rediffusion de la saison 2 :
- la page `pages/altar/[id].vue` et la route `server/api/sets/ritual/[id].get.ts` (`/altar/<id>` devient alors un renvoi vers `/altar`, ou une 404) ;
- la prop `seasonReplay` de `components/altar/LegacyAltar.vue` et son bandeau « Rediffusion » ;
- dans `SacrificeChronicle.vue` : l'interrupteur, le bouton, ses styles (`.chronicle__replay`), la prop `external`, les champs `replay` et `link` des entrées.

Héritage de la saison 1 (Supabase), déjà inactif en saison 2 (environ 3 000 lignes) :
- l'enregistreur du geste : `composables/useReplayRecorder.ts` et ses appels dans `LegacyAltar.vue` ;
- le lecteur : `pages/replay/[id].vue`, `layouts/replay.vue`, `composables/useReplayPlayer.ts`, `utils/replayInterpolation.ts`, `types/replay.ts` ;
- le blocage de `/replay` dans `middleware/sets.global.ts`, devenu inutile.

Les textes devenus orphelins : `i18n/locales/fr/replay.json`, `home.chronicle.replay`, `altar.live.replay*`, `altar.errors.ritualNotFound`, `activityLogs.replay`, `activityLogs.watchReplay`, `meta.replay`, les entrées de `tools/wording/config.mjs` et les constantes de `constants/timing.ts` qui ne servent qu'au replay.

## À ne pas toucher

- `collector.corruptions` et sa colonne `replay_id` : c'est l'identifiant public de chaque Vaal, la clé de la chronique (`server/utils/seasonChronicle.ts`) et le départage de son tri (`server/api/sets/chronicle.get.ts`).
- Les requêtes rejouées sans effet en base (`begin_ascendancy_action`, `begin_admin_request`, les tests « a replay returns the same result ») : c'est la protection contre le double paiement.
- Les ouvertures de boosters rejouées dans le Coffre (`components/collection/BoosterOpening.vue`).
- Le bouton « Rejouer » des répétitions du Temple (`components/temple/TempleSession.vue`).
- `types/database.ts`, qui décrit la table Supabase `replays` : vérifier s'il est généré avant d'y toucher.

## Vérification attendue

- `npm test`, la vérification des types et la suite de bout en bout passent.
- La chronique s'affiche sur l'accueil, dans le panneau d'activité et sur l'Autel.
- Une vraie Vaal à l'Autel apparaît toujours dans la chronique.
- `LegacyAltar.vue` est le fichier le plus sensible du site : la suite de bout en bout de l'Autel et du Temple doit passer en entier.
