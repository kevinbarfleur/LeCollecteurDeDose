---
id: task-029
title: Mettre tous les textes dans un dictionnaire
status: done
order: a3
created: 2026-12-07T20:00:00.000Z
updated: 2026-12-07T20:00:00.000Z
---

Tous les textes du site de saison passent par un dictionnaire, pour changer facilement les wordings et savoir d'où vient chacun. Tout est décrit dans `docs/TEXTES.md`.

## Fait (7 décembre 2026)

- **Le dictionnaire** :
  - `i18n/locales/fr/` contient un fichier par espace de noms, 34 fichiers et environ 1 900 textes ;
  - les pages le lisent avec vue-i18n ;
  - le serveur (`wording()`) et le bot Twitch (`twitch-bot/wording.mjs`) lisent le même, avec la même syntaxe (`i18n/format.js`) ;
  - le pluriel français est configuré : 0 et 1 au singulier.
- **La conversion** couvre environ 1 300 textes en dur : pages publiques, Autel, Temple, *No Balls*, ascendances et leurs scènes, tableau d'administration, messages de refus des API, réponses du bot aux commandes. Le texte affiché est resté identique : avant et après, les 39 vues comparées mot à mot n'ont aucune différence de wording.
- **Le repérage** : en développement, `?textes=cles` ou Alt + Maj + K remplace chaque texte par sa clé.
- **Le contrôle** : `npm run wording`, aussi inclus dans `npm test`, échoue :
  - sur un texte écrit en dur ;
  - sur une clé introuvable ;
  - sur un message invalide.
  Il cherche aussi un texte (`--find`) et liste les clés inutilisées (`--unused`).
- **Une page d'erreur** en français au design du site remplace la page anglaise de Nuxt (`error.vue`).
- **Les libellés de l'équilibrage**, écrits dans les migrations SQL, sont aussi dans le dictionnaire. Le texte en base sert de repli pour un réglage futur.

## Wordings à revoir (relevés pendant la conversion, non modifiés)

- Des messages montrés aux joueurs sont en anglais : refus de l'Autel (« Season altar is closed », « Unavailable card or Vaal Orb »…), « Card sets are offline », « Unknown card set », « Site is in prelaunch », « Synthesised (x2) » dans le choix de variante.
- Des pluriels manquent : « 1 orbes » à plusieurs endroits des ascendances, « booster(s) », « il manque {gap} points ».
- La typographie et le ton sont inégaux :
  - des apostrophes droites (« Ne t'inquiète pas », « d'un set partagé ») ;
  - « Synchronisation... » écrit avec trois points ;
  - du vouvoiement dans les répliques de l'admin et dans la fenêtre de rechargement ;
  - le genre d'« orbe » varie (« un orbe » / « une orbe »).
- Doublons proches : deux textes du bouclier Karui, « Voir mon Coffre ⟶ » / « Voir mon Coffre ».

## Hors dictionnaire, volontairement

- Les répliques du bot (Temple, ascendances, événements) sont modifiables dans l'admin.
- Les noms et textes des cartes viennent du catalogue.
- L'ancien site Supabase disparaîtra à la mise en production ; les ateliers de développement non plus.

## Passe de ton (7 décembre 2026, soir)

- **Charte** : `docs/TON.md`, validée par l'utilisateur. Le ton est simple, sec et un peu troll, avec l'argot de joueur. Le vocabulaire de grimoire disparaît, et les noms des lieux sont gardés.
- **362 textes réécrits** côté joueurs : pages publiques, Autel, Temple, *No Balls*, ascendances, bot. Ils ont été relus par l'utilisateur dans `docs/ton/AVANT-APRES.md`, puis appliqués avec `node tools/wording/review.mjs --apply`. Ses choix : « Mon Coffre » dans la navigation, « Participants » au Temple, le badge « Exile » gardé, « Annuler » au lieu de « Pas encore ».
- **Corrigé au passage** :
  - les refus de l'Autel, qui étaient en anglais ;
  - « Synthesised » ;
  - les descriptions du Gambler et du Temple, qui étaient incomplètes ;
  - T0 nommé « légendaire » ;
  - la page d'erreur, qui distingue maintenant 401 (se connecter) et 403 (accès refusé).
- **Reste** : l'admin n'est pas passé au nouveau ton, et quelques messages techniques du serveur sont encore en anglais (`auth.errors`, `common.errors`, `catalogue.errors`).
