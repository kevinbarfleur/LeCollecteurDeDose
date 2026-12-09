---
id: task-023
title: Construire le Kalguuran Explorer
status: done
order: c3
depends:
  - task-018
  - task-014
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
---

Kalguuran Explorer : runes et livre de recettes. Spec : docs/ASCENDANCES.md (section « Kalguuran Explorer » et « Le moteur commun et son édition »).

**Décision du 7 décembre 2026** : l'utilisateur ne fixe pas encore les runes ni les recettes. Il veut une structure facilement modulable, pour changer plus tard les runes, les recettes et les paquets sans développement. Le contenu de départ est un brouillon assumé : 5 runes et 4 recettes.

**Fait (serveur, admin, bot)** :
- Migration `db/neon/015_gambler_explorer.sql`, appliquée sur la base de dev, avec le même moteur que le Gambler.
- Tables : `explorer_runes` (une rune retirée n'est jamais effacée), `rune_inventory`, `explorer_recipes`, `explorer_recipe_runes`, et les tables pondérées `explorer_pack`, `explorer_blessing` et `explorer_chaos`.
- Fonctions :
  - `explorer_buy_pack` : `explorer.pack_cost` orbes pour `explorer.pack_size` tirages ;
  - `explorer_craft` : consomme les runes et applique l'effet, sur la carte choisie si la recette agit sur une carte ;
  - `explorer_state`.
- **La garde** (`card_wards`) : une carte gardée survit à sa prochaine destruction.
  - À l'Autel, `corrupt_card` consulte la garde avant le bouclier Karui (`corruptions.ward_id`, `warded` dans la réponse de `/api/sets/corrupt`).
  - Dans le chat, le bot appelle `ward_absorb` (`lostCards` dans `twitch-bot/season-event-store.mjs`).
  - Elle ne protège pas de la perte de brillance, n'agit pas au Temple et reste si le joueur change d'ascendance.
- Les orbes des paquets ne font pas baisser la jauge *No Balls* : c'est voulu.
- API : `GET/POST /api/sets/explorer` (actions `pack` et `craft`).
- Admin, onglet Équilibrage › Kalguuran Explorer : tables des paquets et des événements, puis l'éditeur des runes et recettes (`components/admin/content/ExplorerContentEditor.vue`).
- Tests : `tools/db/gambler-explorer.test.mjs` et `karui-events.test.mjs`.

**Reste** :
1. L'interface joueur (livre de runes, paquets, choix de la carte, cartes gardées dans le Coffre), à spécifier dans Hideout. Le livre est une scène 3D (task-024).
2. Accès depuis la page des ascendances (task-019).
3. Fixer le vrai contenu avec l'utilisateur, directement dans l'admin.
4. Vérifier la garde sur un vrai événement du chat. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**Avancement (2026-12-07)** : le pouvoir est jouable en plein écran derrière sa porte (`components/ascendancy/AscendancyPower.vue`). L'objet 3D se clique, et le bandeau d'action et les registres latéraux utilisent le design system. Pour le Karui, l'Explorer et le Priest, l'effet est aussi affiché sous l'Autel réel (`AscendancyAltarNote.vue`) : bouclier tenu, sceau brisé, sursis avec rachat. Reste : la validation par l'utilisateur.

## État au 7 décembre 2026, fin de journée (avant compactage)

Les lignes « Reste » plus haut sont remplacées par celles-ci.

**Fait (commits `50ba078` à `64479f9`)** : un paquet de runes s'ouvre en lâchant une orbe de Vaal sur un vrai livre ; chaque rune a un seul glyphe partout et une orbite qui ne se chevauche jamais ; la gravure fait fondre les runes dans les pages, le livre frémit en bleu ; vraie lumière, pages qui tournent en se courbant.

**Testé** : captures dans l'atelier et sur la page. Pas de validation explicite de l'utilisateur sur la dernière version du livre.

**Reste à faire**
1. Le retour de l'utilisateur sur le livre.
2. Fixer le vrai contenu (runes, recettes, paquets) avec l'utilisateur, dans l'admin.
3. Vérifier la garde sur un vrai événement du chat, et contre les nouvelles pertes du Gambler (`destroy_card`, `dull_card`).
4. Afficher les cartes gardées dans le Coffre (prévu, pas fait).

## Point du 8 décembre 2026, avant la pause

**Validé par l'utilisateur** : le livre et ses animations.

**Reste à faire**
1. Fixer le vrai contenu (runes, recettes, paquets) avec l'utilisateur, dans l'admin.
2. Afficher les cartes gardées dans le Coffre.
3. Vérifier la garde sur un vrai événement du chat, et contre les pertes du Gambler.
4. L'épreuve demande 3 partenaires d'échange distincts : l'interface des échanges existe maintenant (task-014).

## Point du 8 décembre 2026, en soirée

**Vérifié** : la garde contre les pertes du Gambler et l'épreuve des 3 partenaires d'échange étaient déjà couvertes par les tests SQL (`tools/db/gambler-explorer.test.mjs`, `tools/db/trades.test.mjs`).

**Proposition dans Hideout, non intégrée** : les cartes gardées dans le Coffre (`design/coffre-marques.design`, voir task-014).

**Reste à faire**
1. Fixer le vrai contenu (runes, recettes, paquets) avec l'utilisateur, dans l'admin.
2. Intégrer la marque des cartes gardées dans le Coffre, une fois la direction choisie.
3. Vérifier la garde sur un vrai événement du chat.

## Fin de soirée du 8 décembre 2026

**Validé par l'utilisateur et intégré** : la direction A de `design/coffre-marques.design`, les sceaux.
- Un sceau de bronze à la balance, avec leur nombre, pour les copies mises de côté (étal du Marché ou Temple) ; un sceau bleu à la rune ᛉ pour une carte gardée.
- `components/card/CardMarks.vue`, posé par `components/ui/CardGrid.vue` sur chaque pile ou chaque copie ; les copies portent `reserved` et `warded` (`pages/collection.vue`).
- `/api/sets/catalog` renvoie `wardedNormal` et `wardedFoil`, lus par `collector.explorer_state` (aucun changement de base).
- Test : « le Coffre scelle la copie mise sur l'étal et la carte gardée » (`tests/e2e/trades.spec.ts`).

## Clôture du 9 décembre 2026

Le livre, la garde et les sceaux du Coffre sont faits. Le vrai contenu (runes, recettes, paquets) continue dans task-031 ; la garde sur un vrai événement du chat, dans task-007.
