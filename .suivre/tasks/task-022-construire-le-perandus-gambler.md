---
id: task-022
title: Construire le Perandus Gambler
status: done
order: c2
depends:
  - task-018
  - task-016
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
---

Perandus Gambler : machine à sous. Spec : docs/ASCENDANCES.md (section « Perandus Gambler » et « Le moteur commun et son édition »).

**Décision du 7 décembre 2026** : l'utilisateur ne fixe pas encore le contenu exact. Il veut une structure facilement modulable, pour changer plus tard les gains sans développement. Le contenu de départ est un brouillon assumé.

**Fait (serveur, admin)** :
- Migration `db/neon/015_gambler_explorer.sql`, appliquée sur la base de dev. Elle crée un moteur commun de tables pondérées d'effets (`effect_pools`, `effect_pool_entries`, `apply_effect`).
- La machine est la table `gambler`. La mise se règle avec `gambler.stake` (5 orbes).
- Fonctions `gambler_spin`, idempotente par `request_id`, et `gambler_state` (lignes, chances, 10 dernières parties). Journal : `ascendancy_actions`.
- Garde-fou : l'admin refuse une table dont le gain moyen atteint la mise, et refuse aussi de baisser la mise sous ce gain (déclencheur sur `game_settings`).
- Effets possibles : rien, orbes gagnées ou perdues, boosters ouverts aussitôt, cartes (tier et finition au choix), passage en foil, duplication, doublon détruit, garde, runes, tirage dans une autre table.
- API : `GET/POST /api/sets/gambler`.
- Admin, onglet Équilibrage › Perandus Gambler : éditeur complet de la table (`components/admin/content/EffectPoolEditor.vue`), avec ajout, retrait, ordre, poids, chance, valeur estimée et gain moyen en direct.
- Tests : `tools/db/gambler-explorer.test.mjs`.

**Reste** :
1. L'interface joueur de la machine, à spécifier dans Hideout. C'est une scène 3D (task-024) ; une version 2D d'abord, si l'utilisateur le veut.
2. Accès à la machine depuis la page des ascendances (task-019).
3. Fixer le vrai contenu de la table avec l'utilisateur, directement dans l'admin. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**Avancement (2026-12-07)** : le pouvoir est jouable en plein écran derrière sa porte (`components/ascendancy/AscendancyPower.vue`). L'objet 3D se clique, et le bandeau d'action et les registres latéraux utilisent le design system. Pour le Karui, l'Explorer et le Priest, l'effet est aussi affiché sous l'Autel réel (`AscendancyAltarNote.vue`) : bouclier tenu, sceau brisé, sursis avec rachat. Reste : la validation par l'utilisateur.

## État au 7 décembre 2026, fin de journée (avant compactage)

Les lignes « Reste » plus haut sont remplacées par celles-ci.

**Fait (commits `5060a05` à `814e20b`)**
- Migration 019 : deux pertes (`destroy_card`, `dull_card`) pour la machine, les paquets et les recettes, et une table de départ plus dure (« rien » ou une perte près d'une fois sur deux).
- Une seule série d'icônes pour les gains (`utils/prizeIcons.ts`), peintes à partir des images du site (orbe de Vaal, logo des cartes) : orbes, gros lot, orbes perdues, carte, booster, foil, foil ternie, carte brûlée, doublon brûlé, rien.
- Table de la maison toujours visible, chaque ligne précédée de son icône.
- Roue : plus aucun texte, seulement les icônes, posées directement sur l'émail (les cercles autour ont été retirés), fond travaillé (émail, guilloché, grain).
- Survoler une case met sa ligne en relief dans la table, et survoler une ligne fait réagir la case. Ce sont des réactions mécaniques dans l'objet, jamais un calque : l'icône se soulève, ses clous s'allument, les lampes se rassemblent sous la case.
- On ne lance la roue que par l'îlot central (un bouton de pierre qui s'avance et s'allume au survol, s'enfonce au clic) ou par le bouton du bas.
- Plus d'effets de pièces, fumée ou étincelles. La case gagnée garde son icône levée jusqu'au lancer suivant.

**Validé par l'utilisateur** : l'îlot central (« magnifique »). Le reste de la roue est en attente de son retour (dernier changement : les cercles retirés).

**Testé** : captures dans l'atelier `/atelier-labyrinthe-3d?piece=gambler`, qui charge l'ancienne table de 10 gains alors que la vraie en a 13. Pas testé en temps réel sur la page réelle.

**Reste à faire**
1. Le retour de l'utilisateur sur la roue (icônes, survol mécanique).
2. Jouer quelques parties sur la page réelle avec la vraie table de 13 gains : lisibilité des petites cases, fluidité.
3. Fixer le vrai contenu de la table avec l'utilisateur, directement dans l'admin (Équilibrage › Perandus Gambler).

## Point du 8 décembre 2026, avant la pause

**Validé par l'utilisateur** : la roue et ses animations.

**Reste à faire** : fixer le vrai contenu de la table avec l'utilisateur, dans l'admin (Équilibrage › Perandus Gambler).

## Clôture du 9 décembre 2026

La roue et ses animations sont validées et en ligne. Le vrai contenu de la table continue dans task-031.
