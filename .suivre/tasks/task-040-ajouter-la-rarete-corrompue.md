---
id: task-040
title: Ajouter la rareté corrompue
status: doing
priority: high
order: a01
created: 2026-12-13T07:30:00.000Z
updated: 2026-12-13T11:30:00.000Z
---

Une carte que l'Autel laisse telle quelle trop de fois de suite finit corrompue : une nouvelle rareté, définitive, avec sa finition et son animation à l'Autel.
Règles validées par l'utilisateur le 13 décembre 2026 (ses quatre décisions sont reprises telles quelles ci-dessous).

## Règles du jeu

### La série

- Chaque Vaal Orb posée à l'Autel sur une carte normale qui tombe sur « rien » allonge la série de cette carte.
- La série appartient à un joueur et à une carte (son uid), sur sa pile de cartes normales : deux joueurs ne partagent jamais une série.
- Au troisième « rien » d'affilée, la Vaal corrompt la carte au lieu de la laisser telle quelle. Pour un joueur Vaal Priest au moment de la Vaal, le deuxième suffit.
- Les deux seuils sont des réglages de l'Équilibrage (`corruption.streak` à 3, `corruption.priest_streak` à 2), comme les probabilités de l'Autel.
- Un vrai résultat sur cette carte (foil, détruite, transformée, dupliquée) remet la série à zéro.
- Un « rien » qui n'en est pas un ne compte pas et ne casse rien : une destruction absorbée par la protection de l'Explorateur, ou une destruction ou une perte du foil absorbée par le bouclier Karui.
- Une pile qui se vide (dernière copie vendue, donnée, sacrifiée, détruite) perd sa série : une carte revenue plus tard repart de zéro.
- Les Vaals du Temple ne comptent pas (décision 1) : la série n'est qu'à l'Autel.
- Les actions du Gambler et de l'Explorateur ne cassent pas la série (décision 3).
- Le mode d'essai de l'Autel (copie des cartes, sans risque) ne touche jamais à la série.

### Les cartes foil

- Une carte foil ne tombe jamais sur « rien » à l'Autel (ses issues sont synthétisée, perte du foil, détruite) : elle ne peut pas être corrompue.
- Seules les cartes normales le peuvent.

### La carte corrompue

- Elle est définitive, comme une carte synthétisée : elle ne repasse plus à l'Autel, ni au Temple, ni au Marché.
- Elle vit dans sa propre table, `collector.corrupted_inventory`, à part de l'inventaire : c'est ce qui la met hors d'atteinte du reste du jeu, comme les synthétisées.
- Les événements du chat ne la touchent jamais (décision 2), et ne touchent plus les synthétisées non plus.
- Elle compte dans le Registre comme les autres cartes possédées.
- Elle est sauvegardée et restaurée par les sauvegardes de l'administration.

### Ce que voit le joueur

- Au Coffre et dans le détail d'une carte : la finition corrompue (l'illustration saignée vers le rouge, des veines qui pulsent, des lignes qui tressautent), et le mot « Corrompue ».
- À l'Autel, la Vaal qui corrompt : la pierre se fend, des veines de lave courent sur le sceau, la carte prend la finition sous les yeux du joueur.
- Après le premier et le deuxième « rien » d'une série, un indice discret sur la carte posée à l'Autel (décision 4) : une fissure, puis deux. Aucun chiffre, aucune probabilité, jamais.
- Une carte qui a une série en cours garde ses fissures quand le joueur la repose à l'Autel.
- La chronique et le panneau d'activité disent qu'une carte a été corrompue.
- Le guide dit la règle en mots, sans chiffres de probabilité : une carte qui encaisse trop de Vaal Orbs d'affilée sans changer finit corrompue.

## Compatibilité

Le site, le bot de l'application de bureau et la base se déploient séparément : chaque étape doit marcher avec les autres dans leur version actuelle.

- La migration est additive : deux tables, des colonnes avec valeur par défaut, des fonctions remplacées sans changer leurs paramètres.
- `collector.corrupt_card` garde son résultat `outcome = 'nothing'` pour une carte corrompue, et dit la corruption dans une nouvelle colonne `corrupted`. Le site actuel, qui lit des colonnes nommées, continue de marcher (il montre « rien » le temps du déploiement).
- Le bot actuel (0.4.18) ne lit pas `corrupted_inventory` : il ne touche donc jamais une carte corrompue. La protection des synthétisées arrive avec la version suivante du bot.
- Ordre de mise en ligne : la migration, puis le site, puis la nouvelle version de l'application.

## Réalisation

- Base (`db/neon/036_corrupted_cards.sql`) : `corrupted_inventory`, `vaal_streaks`, colonnes `corrupted` et `streak` de `corruptions`, réglages, `corrupt_card`, oubli de la série quand la pile se vide, Registre, sauvegardes, fiche admin d'un joueur (la Vaal qui corrompt y est marquée), Marché (un auteur qui a la carte corrompue l'a déjà), droits du site et du bot.
- Site : la route de la Vaal renvoie `corrupted` et `streak` ; le catalogue du Coffre renvoie les corrompues et les séries ; Coffre, détail, Autel (finition, animation, fissures), chronique, panneau d'activité, Échelle et menu (les corrompues comptent), guide, Équilibrage (les deux seuils).
- Bot : les événements ne chargent plus les synthétisées ; application de bureau 0.4.19.
- Finition et animation reprises du prototype `explo/corrupted-finish` (commit 399d9c5), en corrigeant l'illustration floue de la carte à l'Autel après le marquage.
- Tests : la série et la corruption en SQL (seuils, Vaal Priest, absorptions, pile vidée, foil), l'Autel de bout en bout (trois « rien » imposés, une fissure puis deux, gardées après un rechargement, le marquage, la carte corrompue au Coffre), le Marché, les événements qui laissent les corrompues et les synthétisées (`tools/db/events-final-cards.test.mjs`, qui échoue sur le code d'avant).

## Critères d'acceptation

- Trois « rien » d'affilée sur une carte normale la corrompent ; deux pour un Vaal Priest.
- Un vrai résultat remet la série à zéro ; une absorption ne la change pas ; une pile vidée l'oublie.
- La carte corrompue est au Coffre avec sa finition, n'est plus proposée à l'Autel, au Temple ni au Marché, et compte au Registre.
- Les fissures apparaissent après le premier et le deuxième « rien », et restent sur la carte reposée.
- Aucun chiffre de probabilité ni de série n'est montré au joueur.
- Le site actuel et le bot actuel marchent avec la migration appliquée.
