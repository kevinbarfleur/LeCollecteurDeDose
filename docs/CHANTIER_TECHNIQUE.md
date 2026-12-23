# Chantier Temple, No Balls, ascendances et échanges · état technique

**Mis à jour le 7 décembre 2026 (Gambler et Explorer côté serveur).** Point d'entrée pour reprendre le chantier. Ordre et décisions : `docs/FEUILLE_DE_ROUTE_ASCENDANCES.md`. Specs : `docs/TEMPLE.md`, `docs/VAAL_OR_NO_BALLS.md`, `docs/ASCENDANCES.md`, `docs/ECHANGES.md`. Suivi : `.suivre` (doc-008 pointe ici).

## Où en est le code

- **Branche :** `feat/autel-3d-et-temple`, poussée sur GitHub. `main` n'a pas bougé.
- **Production :** rien n'est déployé. Les migrations 008 à 019 ne sont appliquées que sur la branche Neon de développement. La mise en production est task-027.
- **Méthode de travail retenue avec l'utilisateur :**
  - On construit d'abord tout le serveur, tout ce qui peut l'être sans interface.
  - Les interfaces se spécifient ensuite **ensemble dans Hideout** (`design/*.design`), surtout celles qui utilisent la 3D.
  - Les animations 3D viennent à la fin.
  - L'utilisateur ne lance aucune commande lui-même : il teste les fonctionnalités terminées.

## Base de données (Neon, schéma `collector`)

| Migration | Contenu |
|---|---|
| `008_altar_outcomes.sql` | `roll_outcome(foil, atlas)` et `apply_outcome(player, uid, foil, outcome, set)`, point d'entrée unique de toute corruption ; `corrupt_card` réécrite |
| `009_game_settings.sql` | `game_settings` (valeurs bornées, groupes de parts à 100 %) ; `setting(key)` ; `admin_set_game_settings` (lot, audité) ; chances de l'Autel lues en base |
| `010_escrow.sql` | `escrow` (une carte mise de côté quitte l'inventaire), `escrow_take`, `escrow_release` ; vue `owned_cards` (copies possédées + part réservée) |
| `011_temple.sql` | `temples`, `temple_entries`, `temple_open/place/close/cancel/sacrifice/view/list`, `temple_outcome` (mouvement) ; `corruptions.source` (`altar`, `temple_host`, `temple`) et `temple_id` ; notifications `collector_temple` |
| `012_no_balls.sql` | `no_balls` (jauge par joueur et set, pic gardé), `altar_closures` (déclencheur sur `admin_settings.altar_open`), `open_hours`, `no_balls_points/level/multiplier/status/debit` ; malus dans `open_packs_at` ; `no_balls_taunts` et `reserve_no_balls_taunt` ; `corruptions.no_balls_before/after` ; l'hôte du Temple perd des points |
| `013_ascendancies.sql` | `player_ascendancies`, `ascendancy_history`, `ascendancy_unlocks`, `karui_shields`, `priest_reprieves`, `ascendancy_lines` ; `registry_percent`, `ascendancy_state` (enregistre les déblocages), `choose_ascendancy`, `admin_set_ascendancy`, `karui_buy_shield`, `karui_absorb`, `priest_redeem` ; `corrupt_card` avec bouclier et sursis ; `claim_vaals` avec le bonus du Priest ; `corruptions.blocked_outcome` et `reprieve_id` |
| `014_trades.sql` | `trade_offers` (offre puis historique), `expire_trade_offers`, `trade_offer_create/withdraw/accept`, `trade_market`, `normal_duplicates`, `trades_today` ; `trade_partners` réel (exploit de l'Explorer) |
| `015_gambler_explorer.sql` | moteur de tables pondérées d'effets : `effect_pools`, `effect_pool_entries`, `apply_effect`, `draw_pool_entry`, `pool_expectation` ; Gambler (`gambler_spin`, `gambler_state`) ; Explorer (`explorer_runes`, `rune_inventory`, `explorer_recipes`, `explorer_recipe_runes`, `explorer_buy_pack`, `explorer_craft`, `explorer_state`) ; gardes de cartes (`card_wards`, `ward_absorb`, `corruptions.ward_id`, `corrupt_card` les consulte avant le Karui) ; journal `ascendancy_actions` ; édition admin (`admin_ascendancy_content`, `admin_set_effect_pool`, `admin_set_explorer_content`) ; contenu de départ semé une seule fois (`content_seeds`) |
| `016_temple_room.sql` | la salle du Temple : `temple_view` dit qui a ouvert la session (`openedBy`) ; `temple_sacrifice` accepte une issue imposée le temps de sa transaction (`collector.test_outcome`), que le site ne pose qu'en développement, pour les répétitions |
| `017_bot_lines.sql` | répliques des ascendances modifiables dans l'admin (task-026) : les ancêtres karuis quand un bouclier tient, les runes de l'Explorer quand une garde tient ; il en reste toujours au moins une. Les annonces du Temple passent par les messages d'événements (scénario `temple`) |
| `018_priest_hold.sql` | Vaal Priest : choix immédiat à l'Autel, `priest_save`, `priest_release`, `priest_hold` ; la carte sauvée est retenue, seule vaalable, par le déclencheur `priest_hold_guard` sur `corruptions` |
| `019_gambler_losses.sql` | pertes `destroy_card` et `dull_card` pour la machine, les paquets et les recettes (une garde les arrête), table de départ du Gambler plus dure |

- **Appliquer les migrations :** `npm run db:admin`. Le script `tools/catalog/admin-schema.mjs` liste les migrations 003 et suivantes et accorde les droits aux rôles du site et du bot. Toute nouvelle migration s'y ajoute, avec ses droits.
- **Tests SQL :** `npm run test:db`. Ils tournent sur un vrai Postgres en mémoire (PGlite, `tools/db/harness.mjs`) : 66 tests dans `tools/db/*.test.mjs`. La référence de l'Autel solo est vérifiée sur 720 tirages déterministes ; l'outil de comparaison est un script jetable, hors du dépôt.

## API du site (Nuxt, sous `/api/sets/`, obligatoire en mode saison)

| Route | Rôle |
|---|---|
| `GET/POST /api/sets/admin` (`view=balance`, actions `game_settings`, `effect_pool`, `explorer_content`, `ascendancy`) | Équilibrage (réglages, tables du Gambler et de l'Explorer, runes et recettes), attribution d'une ascendance pour les tests |
| `/api/sets/temple`, `/api/sets/temple/<id>` | Temple : liste, ouverture, vue (`?version=`), pose, retrait, fermeture, sacrifice, annulation |
| `GET /api/sets/no-balls` | Jauge du joueur connecté |
| `POST /api/sets/corrupt` | Renvoie aussi `noBalls {before, after}`, `shielded` (issue bloquée), `warded` (bloquée par une garde de l'Explorer plutôt que par le Karui) et `reprieveId` (sursis du Priest) |
| `GET/POST /api/sets/ascendancies` | État (registre, exploits, déblocages, ascendance courante, bouclier, sursis, orbes) ; actions `choose`, `shield`, `redeem` |
| `GET/POST /api/sets/trades` | Marché (offres et doublons compatibles, mes offres, mes doublons, descripteurs des cartes) ; actions `offer`, `withdraw`, `accept` |
| `GET/POST /api/sets/gambler` | Machine : mise, lignes et chances, dernières parties ; une partie par POST |
| `GET/POST /api/sets/explorer` | Runes, paquet, recettes et gardes ; actions `pack` et `craft` (avec la carte choisie) |
| `GET /api/sets/catalog` | Renvoie aussi `reservedNormal` et `reservedFoil` (copies mises de côté) |

## Interfaces existantes

- ***No Balls*** (task-017), d'après `design/sceau-vaal-bureau.design` et `sceau-vaal-mobile.design` :
  - `components/noBalls/NoBallsSeal.vue` : le sceau, sous le pseudo dans la fiche de l'exilé du Coffre. Sa fiche (`NoBallsDetail.vue`) s'ouvre au survol sur ordinateur, au toucher sur mobile, et s'affiche sur le `body` pour qu'aucune colonne ne la coupe.
  - `NoBallsAltarNote.vue`, sous l'Autel : la projection avant l'orbe, puis la baisse réelle au verdict ; en essai, « ta jauge ne change pas ». Elle passe par l'emplacement `altar-note` de `LegacyAltar.vue` et par l'événement `corrupted`.
  - `composables/useNoBalls.ts` (état partagé, dernier rituel de la visite) et `utils/noBalls.ts` (niveaux, paliers, répliques de la jauge pleine).
  - Rien ne s'affiche tant que `no_balls.enabled` vaut 0.

- **Admin → Équilibrage** (`components/admin/SeasonBalance.vue`) : un onglet par section, que les réglages de chaque migration remplissent d'eux-mêmes (`altar`, `no_balls`, `ascendancies`, `trades`, `gambler`, `explorer`). Les onglets du Gambler et de l'Explorer ajoutent l'éditeur des tables pondérées (`components/admin/content/EffectPoolEditor.vue`) et celui des runes et recettes (`ExplorerContentEditor.vue`).
- **Temple :**
  - `pages/temple/index.vue` et `pages/temple/[id].vue`. La salle en direct **est l'Autel lui-même** (`LegacyAltar.vue`, mode Temple) :
    - props : `header-title`, `header-subtitle`, `offering-hint`, `season-corrupt`, `season-hide-orbs`, `season-orbs-locked`, `season-locked`, `season-initial` ;
    - emplacements : `banner`, `side`, `after` ;
    - événement : `offering` ;
    - méthodes exposées : `templeSelect`, `templePlay`.
  - Composant de carte posée : `components/temple/TempleCardTile.vue`.
- **Bot :**
  - `twitch-bot/season-temple.mjs` : annonces du Temple.
  - `chat-boosters.mjs` : piques.
  - `season-event-store.mjs` : Einhar sous *No Balls*, garde de l'Explorer (`lostCards`, `ward_absorb`) puis bouclier Karui (`threatenedCards`).

## Fluidité des scènes 3D (passe du 7 décembre 2026)

Aucune scène ne doit bloquer la page : ni à l'arrivée, ni pendant une traversée de porte, ni pendant le chargement de l'Autel. Les règles à suivre pour toute nouvelle scène :

- **Le travail lourd se découpe** (`utils/cooperative.ts`). Un calcul de pixels ou de géométrie s'écrit comme un générateur qui fait `yield` souvent (chaque ligne, chaque bloc). `runSliced` l'exécute par tranches de 8 ms, et `breathe()` attend qu'une image soit dessinée avant de reprendre. `scheduler.yield()` et un simple message ne suffisent pas : Chrome les exécute avant l'image due et ne dessine alors que toutes les ~100 ms.
- **Les scènes du Labyrinthe utilisent les versions asynchrones** :
  - `await carve.buildAsync()` pour les gravures ;
  - `await prepareStone()` en tête de scène, pour les pierres de la salle ;
  - `await masonryWall(...)` et `await slabFloor(...)` ;
  - `blockWallAsync`, `slabFloorAsync`, `grimeCanvasAsync` et `stoneSurfaceAsync` pour la maçonnerie directe.

  Les versions synchrones restent disponibles, mais elles bloquent la page.
- **Les shaders sont compilés avant le premier dessin** : `await stage.compile()` à la fin de chaque scène. La scène ne dessine rien avant. Ce qui est préparé :
  - les programmes tels que le compositeur les dessine (avec une cible de rendu) ;
  - ceux des cartes d'ombres (doublures sous les lumières de la scène, sans brouillard, instanciées si besoin) ;
  - ceux du bloom et de la sortie.

  Ensuite, les textures partent vers la carte graphique, une par image.
- **Ombres** : `PCFShadowMap`. `PCFSoftShadowMap` n'existe plus dans Three.js r187. Il était remplacé au premier dessin, ce qui obligeait à tout recompiler.
- **L'Autel** (`utils/altar3d`) suit les mêmes règles :
  - les tests « point dans un polygone » se font par balayage de lignes (`partMap`, le creux, les sceaux) ;
  - les éclats et les copeaux se construisent un par un, une image entre chacun.
- **Mesures** sur une fenêtre Chrome visible, en profilant le CPU et en relevant les images de plus de 45 ms :

  | Page | Gels avant | Gels après |
  |---|---|---|
  | `/ascendances` à chaud | 3,7 s | moins de 0,7 s, aucune image au-delà de 100 ms, transitions comprises |
  | `/ascendances` au tout premier passage du navigateur | 7,5 s | environ 2 s |
  | `/altar` | 5,3 s, dont 4 s à 9 images/s | 0,6 s |

  Au premier passage, le reste vient de l'environnement de reflets (PMREM) et du code JavaScript pas encore optimisé ; Chrome garde ensuite les shaders sur disque.

## Cache et préchargement des scènes 3D (8 décembre 2026)

Mesuré : le mode dev n'y était pour rien (mêmes temps en production). Chaque scène recalculait à chaque visite ses gravures, sa pierre, ses murs, son sol et sa crasse (le Temple : 4,6 s puis encore 2,3 s).

- **`utils/labyrinth3d/buildCache.ts`** garde ces pièces calculées : en mémoire pour la visite, dans IndexedDB pour les visites suivantes. La version du cache est le build du site (`plugins/scene-cache.client.ts`) ; en dev, une empreinte du code des constructeurs. Une nouvelle version repart d'un cache vide.
  - Gravures (`createEngraver`) : la clé est l'empreinte de chaque pixel dessiné et des réglages. Rien à faire côté scène.
  - Pierres (`stoneSurfaceAsync`) et sols (`slabFloorAsync`) : la clé vient des réglages.
  - Murs (`blockWallAsync`) et crasse (`grimeCanvasAsync`) : ils reçoivent du code (`floorOf`, `paint`), il faut donc leur donner une clé (`key`) qui nomme ce que ce code dessine. Sans clé, rien n'est gardé.
- **`utils/scenePreload.ts`** prépare les lieux une fois par visite, dès que la barre connaît le joueur : la porte du Temple, la salle du Labyrinthe, la scène de l'ascendance portée, le code de l'Autel 3D. Chaque scène est construite hors écran puis jetée ; ses pièces restent en cache. Pas dans le build des tests de bout en bout.
- Mesures (Chrome visible) : le Temple passe de 4,6 s à 0,9 s, le Labyrinthe de 3,4 s à 1,4 s. La préparation prend environ 12 s à la toute première visite, environ 5 s ensuite, sans gel de la page.
- **Arrivée dans une scène** : la porte du Temple et la salle du Labyrinthe sortent du noir (fondu de 1,1 s) pendant que la caméra s'approche (`setReach` puis `travel`, 2,4 à 2,6 s). On ne peut pousser une porte ou en choisir une qu'une fois la caméra arrêtée.
- **Le serveur de dev** met 3,5 à 4 s à rendre une page interactive avec le cache du navigateur, et 8 s sans lui. Il sert environ 240 modules un par un ; la production les regroupe et devient interactive en 1 à 2 s. Avant ce moment, rien ne répond, le menu « Jouer » compris. Le plugin du cache des scènes n'attend plus l'empreinte du code (il bloquait le démarrage d'environ 2 s en dev). Le retable de « Jouer » se charge à part, puis il est monté caché dès que la page est au repos : le premier survol l'ouvre aussitôt.
- Ce qui reste : la compilation des shaders (environ 0,2 s, propre à chaque moteur de rendu) et le chargement de la page. Piste : garder les scènes vivantes d'une page à l'autre.
- L'affichage du chargement : proposition B de `design/chargement.design`, validée le 8 décembre 2026. Le sceau de la corniche se remplit d'un anneau d'or et un encadré runique dit le lieu en préparation (`components/nav/AppNav.vue`, textes `nav.preload.*`), puis tout s'efface. Le site reste utilisable pendant ce temps.

## Maquettes Hideout utiles

- *No Balls* : `design/sceau-vaal-bureau.design` et `design/sceau-vaal-mobile.design` (référence), plus anciennes `vaal-or-no-balls.design`, `vaal-integration.design`.
- Navigation, Coffre sans Registre, Guide en wiki : validés le 7 décembre 2026 (`design/navigation.design`, prototype `/atelier-navigation?scene=repos|jouer|compte|coffre|guide|mobile`), intégrés dans `components/nav/` (barre, barre du bas, illustrations ; « Jouer » est le retable validé le 8 décembre 2026 dans `design/menu-jouer.design`, `PlayRetable.vue`), `components/card/MissingCardSlot.vue` et `pages/guide/[[page]].vue`. `/catalogue` mène au Coffre et `/about` au Guide (`middleware/redirects.global.ts`).
- Temple : `design/temple.design`. Équilibrage : `design/administration-equilibrage.design`. Admin de référence : `design/administration-integration.design` (non versionnée, lourde).

## Tester en local

- **Serveur :** `npm run dev:sets`, branché sur la branche Neon `dev-card-sets` par `.env.neon.local`. Ce fichier est ignoré par git et contient les accès Neon : ne jamais le commiter.
- **Comptes de test :** http://127.0.0.1:3000/auth/dev. Chaque compte a sa propre adresse, donc ses propres cookies :
  - `streamer.localhost:3000` : le propriétaire, admin ;
  - `joueur1.localhost:3000`, `joueur2.localhost:3000`, `joueur3.localhost:3000`.
- **Cartes et orbes de test :** `COLLECTEUR_ALLOW_TEST_PLAYERS=1 npm run db:test-players`.
- **Atelier d'Équilibrage sans base :** `/atelier-equilibrage`, sur PGlite.
- **Accès Neon :** `npx -y neonctl@latest --org-id org-broad-glade-66648416 --project-id fragrant-leaf-39434163`, avec les identifiants déjà stockés sur la machine. La production n'est plus sur Neon : voir [HEBERGEMENT.md](HEBERGEMENT.md).
- **Tests :** `npm test` (textes, SQL, formatage) et `npm run e2e` (le site dans Chrome, sur un build de production servi sur le port 3100). Voir `docs/TESTS.md`.
- **Textes :** tous dans `i18n/locales/fr/`. `npm run wording` les contrôle, et `?textes=cles` les repère à l'écran. Voir `docs/TEXTES.md`.
- **Attention :** modifier `nuxt.config.ts` pendant que le serveur de dev tourne relance Nuxt dans le même processus, ce qui casse @nuxtjs/i18n : les clés s'affichent brutes, ou le serveur se fige. Il faut alors arrêter le serveur et relancer `npm run dev:sets`. Même chose après l'ajout d'un fichier de dictionnaire.
