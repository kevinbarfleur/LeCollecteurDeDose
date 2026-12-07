---
id: doc-009
title: État des lieux du 7 décembre 2026 au soir
tags:
  - reprise
  - état des lieux
updated: 2026-12-07T18:00:00.000Z
---

Point complet avant compactage de la discussion. Le détail par sujet est dans les tickets : task-019 (page du Labyrinthe), task-020 (Karui), task-021 (Priest), task-022 (Gambler), task-023 (Explorer), task-024 (scènes 3D), task-027 (production).

## Code

- **Branche** : `feat/autel-3d-et-temple`, poussée sur `origin`. Rien n'est en production.
- **Migrations** : 008 à 019, appliquées seulement sur la branche Neon de développement (`docs/CHANTIER_TECHNIQUE.md`).
- **Tests** : `npm run test:db` donne 72 tests, tous verts. La vérification des types ne montre que des erreurs anciennes, hors chantier.
- **Doc à jour** : `docs/ASCENDANCES.md` (Priest refait, scène Karui, roue du Gambler, emblèmes) et `docs/CHANTIER_TECHNIQUE.md` (migrations 016 à 019).
- **Fichiers non suivis à ne jamais commiter** : `generated.png`, `le-collecteur-matiere.pen`, `verify-prelaunch-live.mjs`, les `.design` et dossiers lourds de `design/` (`accueil-*`, `administration-*`, `etat-*`, `integration.assets`, `vaal-integration*`, `temple-autel.design.history/`), `docs/ETAT_DES_LIEUX_*`, `docs/exploration-autel/`, et `.env.neon.local`.

## Validé par l'utilisateur

- Les emblèmes des quatre ascendances, intégrés partout (task-019).
- La scène Karui refaite : stèles, bouclier-emblème, levée, barrière en quadrillage plein écran à opacité variable (task-020). Une vidéo teaser existe : `C:\Users\kbarf\Videos\karui-activation.mp4`.
- L'îlot central de la roue du Gambler (task-022).

## Fait, en attente de son retour

- Salle des portes : traversée façon Temple, passage voûté derrière chaque porte, clés de voûte animées, recentrage après « Pas encore » (task-019).
- Boîtes latérales qui ne défilent qu'à l'intérieur (task-019).
- Roue du Gambler : icônes seules, sans cercles, survol mécanique lié à la table, lancer par l'îlot ou le bouton (task-022).
- Brisure du bouclier Karui (task-020).
- Priest : choix immédiat à l'Autel, carte retenue ; la scène est maintenant l'autel de vénération (le tas d'orbes a été abandonné, task-021).
- Livre de l'Explorer (task-023).

## Reste à tester

- Fluidité réelle des scènes autres que le Karui (les captures sans écran tournent à 2 images/s).
- Mobile et petits écrans du Labyrinthe ; navigateur sans WebGL.
- Achat réel du bouclier Karui depuis la page, puis réouverture avec un bouclier actif.
- Flux complet du Priest à l'Autel réel.
- Parties réelles du Gambler avec la vraie table de 13 gains.
- Garde de l'Explorer sur un vrai événement du chat et contre les nouvelles pertes.
- Le Temple en live (task-007).
- Avant la production : build de production, `npm run e2e:temple`, tour complet de `/ascendances` sur le build (task-027).

## Reste à faire

- Annoncer le bonus du Priest dans `!vaals` (task-021).
- Décider si la levée Karui se rejoue à chaque ouverture de page, et jouer la brisure quand le bouclier sert vraiment (task-020).
- Afficher les cartes gardées dans le Coffre (task-023).
- Repli sans WebGL pour `/ascendances` (task-024).
- Fixer le vrai contenu du Gambler et de l'Explorer dans l'admin, avec l'utilisateur (task-022, task-023).
- Interface de *No Balls* (task-017), marketplace d'échanges (task-014), rythme de *Vaal or No Balls* (task-001), Sacrifice en live (task-011, task-012), rôle streamer (task-009).
- Mise en production, sur feu vert explicite uniquement (task-027).

## Comptes de test (base de dev)

- Streamer `263566677` : en Vaal Priest depuis le 7 décembre au soir (changé par l'utilisateur ; il était en Karui Guardian). Ne pas changer son ascendance.
- joueur1 `900000001` : passé en Perandus Gambler pendant les essais. Son Labyrinthe est scellé. Le remettre à « aucune » si l'utilisateur le souhaite.
- Connexion : `http://streamer.localhost:3000/auth/dev?as=263566677&to=/ascendances`. Ateliers de développement : `/atelier-labyrinthe-3d?piece=karui|gambler|…`, `/atelier-emblemes`.

## Retours du 7 décembre 2026, après compactage

- Validés : traversée des portes et clés de voûte, roue du Gambler, livre de l'Explorer.
- Priest refait en autel de vénération (`veneration.ts`), en attente de retour.
- Karui : la scène arrive déjà levée quand le bouclier est actif ; la levée ne se joue qu'à l'achat. La brisure n'a pas encore été regardée.

## Passe de performance

Gels supprimés sur `/ascendances` (transitions comprises), l'Autel et le Temple : voir task-024 et docs/CHANTIER_TECHNIQUE.md. Le streamer est en Vaal Priest (choix de l'utilisateur) ; ne pas le changer.
