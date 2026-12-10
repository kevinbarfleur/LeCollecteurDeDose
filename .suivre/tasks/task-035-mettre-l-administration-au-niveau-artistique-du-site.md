---
id: task-035
title: Mettre l'administration au niveau artistique du site
status: doing
order: a4
created: 2026-12-10T02:00:00.000Z
updated: 2026-12-10T05:00:00.000Z
---

Demande de l'utilisateur (10 décembre 2026) : l'admin est pratique mais pas au niveau visuel ni UX du site (boutons, menu, icônes, onglets, champs, modales, indicateurs, Équilibrage des ascendances difficile à comprendre).
Il a ensuite demandé d'aller directement dans le code, sans maquette, en jugeant sur le site en production (pas sur la page `charte`, qui peut être en retard).

État des lieux complet, écran par écran, avec captures : [docs/AUDIT_ADMIN_VISUEL_2026-12-10.md](../../docs/AUDIT_ADMIN_VISUEL_2026-12-10.md).

## Fait

**Fondations** (`assets/css/season-admin.css`) :
- texte en Crimson Text, titres, étiquettes, chiffres et dates en Cinzel ; plus aucune police système ni monospace ;
- les boutons ont retrouvé leurs runes (74 sur 76) ;
- menu de gauche en Cinzel, élargi, avec un emblème par écran qui s'allume au survol ; avatar Twitch de l'admin en médaillon doré.

**Iconographie** : 17 emblèmes dessinés dans la grammaire des ascendances (`utils/adminEmblems.ts`, rendus par `components/ui/StruckEmblem.vue`, que l'emblème d'ascendance réutilise désormais).

**Composants** : `AdminNumber` (champ numérique gravé, jumeau de RunicInput, rôle spinbutton), `AdminStud` (petit bouton de fer), `EffectSign` (signe d'un effet : sigils de l'Autel, emblèmes, runes), `BalanceSetting`.
Les champs natifs sont remplacés par RunicSelect, RunicRadio (sélecteur et interrupteur), RunicTabs, RunicInput.

**Écrans refaits** :
- Vue d'ensemble : indicateurs à emblème et cliquables, activité récente avec l'emblème de chaque action, service et saison 2 illustrés (emblèmes des ascendances avec leurs porteurs).
- Équilibrage : intercalaires du site ; chaque système expliqué ; Autel en bande de répartition avec les sigils d'issue ; une plaque par ascendance (exploit qui la débloque, pouvoirs) ; No Balls avec la vraie jauge et ses trois niveaux ; tables du Gambler et de l'Explorer en lots illustrés ; runes en pierres gravées, recettes en cartes ; barre d'enregistrement qui s'allume.
- Joueurs et fiche joueur : carte du joueur avec compteurs du site, tuiles d'ascendance avec la progression de l'exploit, glyphes de runes, jauge No Balls, vignettes des cartes, sigils des Vaals.
- Temple : carte sacrifiée, verdict et cartes posées illustrés.
- Marché : offres en vraies cartes, échanges carte contre carte.
- Événements : grille de scénarios, éclair à la couleur de l'effet, bouton « Déclencher » par scénario.
- Répliques : signe par type, aperçu comme un message du chat Twitch.
- Bot et commandes, Réglages du jeu : sélecteur segmenté et interrupteurs, emblèmes.
- Sauvegardes, Comptes admin : emblèmes, médaillons, états vides illustrés.
- Journal : nouvelle vue (`collector.admin_journal`, migration 025) avec pseudos, joueur visé, détail des changements, filtres, actions répétées regroupées.
- Éditeur de carte : sélecteur de rang de l'Autel, poids gravé, interrupteur, vignette de l'illustration.

Migration 025 appliquée en dev et en production (10 décembre 2026, vérifiée avec le rôle du site).

Vérifications : `npm test` 93/93, Playwright complet 109/109 (ordinateur et mobile), captures de chaque écran à 1440 et 800 px.

## Reste

- Passer les modales de restauration et de rôle en revue (non capturées : aucune sauvegarde en dev).
- Fenêtre étroite (application de bureau réduite) : à vérifier écran par écran.
