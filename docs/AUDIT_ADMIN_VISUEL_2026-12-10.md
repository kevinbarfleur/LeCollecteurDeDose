# Audit visuel et UX de l'administration, 10 décembre 2026

Demande de l'utilisateur : regarder toutes les vues de l'admin, modales comprises, et constater ce qui n'est pas au niveau artistique du site.
Méthode : capture de chaque onglet et de chaque modale ouvrable (1440 px, plus une fenêtre étroite de 800 px), comparaison avec les pages joueurs (Coffre, Autel, Temple, Marché, Classement, Guide), puis lecture du code des composants.
Les captures sont dans [`docs/audit-admin-2026-12-10/`](audit-admin-2026-12-10/).

## Verdict

L'admin est fonctionnelle, mais elle n'est pas du même produit que le site.
Elle reprend le cadre (RunicBox, fond, titres en Cinzel), puis elle remplit ce cadre avec une interface d'outil générique : texte en police système, chiffres en monospace, boutons dépouillés, champs natifs, icônes de trait standard.
Le site, lui, raconte chaque nombre : sceaux, glyphes, cartes, ornements, phrases en italique, étiquettes en petites capitales dorées.
L'écart n'est pas une série de retouches : la plupart des écrans sont à reprendre.

Deux écrans sont déjà au niveau, parce qu'ils réutilisent les composants des joueurs : l'Autel de test et l'aperçu de carte de l'éditeur du Registre.
Ils montrent que la bonne voie est de construire l'admin avec les pièces du site, pas avec ses propres styles.

## Les causes de fond

Constats vérifiés dans le code (`components/admin/`, `assets/css/season-admin.css`) :

1. **La typographie n'est pas celle du site.**
   Le site écrit en Cinzel (titres) et Crimson Text (texte), déclarés dans `tailwind.config.ts`.
   `season-admin.css` réécrit le texte courant en `system-ui, sans-serif` (lignes 18, 96, 309) et les chiffres, dates et valeurs en `ui-monospace` (lignes 154, 273).
   C'est la première raison pour laquelle tout paraît « outil » : chaque libellé, chaque description, chaque date sort d'une autre famille.
2. **Les boutons sont dépouillés de leurs runes.**
   76 des 83 `RunicButton` de l'admin ont `rune-left="" rune-right=""`, et les 83 sont en taille `xs` ou `sm`.
   Dans le reste du site, 1 bouton sur 106 retire ses runes.
   Le losange qui encadre « ◆ ÉCHANGER ◆ » au Marché ou « ◆ JOUER AVEC MES ORBES ◆ » à l'Autel disparaît partout dans l'admin.
3. **Les composants du site ne sont pas utilisés.**
   Jamais dans l'admin de saison : `RunicNumber`, `RunicTabs`, `RunicModal`, `RunicHeader`, `RunicDivider`, `OutcomeSigil`, `RegistrySeal`, `RuneGlyph`, `NoBallsSeal`, `AltarVaalSeal`, `VaalOrbReservoir`, `GameCard` (hors aperçu du Registre).
   À la place : 5 `<select>` natifs, 15 `<input>` bruts (nombres, cases à cocher), 3 `<textarea>`, 5 `<dialog>` stylés à la main, des onglets faits de `<button>`.
4. **Les icônes sont des pictogrammes de trait génériques.**
   `RunicIcon` fournit des icônes de type bibliothèque (grille, utilisateurs, paquet, éclair, balance) ; j'en ai même ajouté deux de la même facture le 9 décembre (Temple, Marché).
   Le site possède déjà des emblèmes dessinés : les quatre ascendances, les sceaux du Registre et de l'Autel, les sigils d'issue, les runes de l'Explorer, le sceau No Balls, la clé du Labyrinthe.
5. **Les écrans empilent des réglages au lieu d'expliquer un système.**
   Chaque onglet est une liste de lignes « libellé, description, champ », avec le même gabarit pour un pourcentage de tirage, un prix en orbes et un seuil d'exploit.
   Rien ne dit à quoi sert un nombre dans le jeu, ni ce que le joueur verra s'il change.
6. **Des identités brutes à la place des personnes.**
   Le Journal admin, la ligne « Dernière modification » de l'Équilibrage et les Comptes admin affichent des identifiants Twitch numériques (« Compte Twitch 900000108 ») au lieu des pseudos.

## Composants transverses

### Boutons
- Runes retirées presque partout (voir plus haut), donc aucun bouton ne ressemble à ceux du site.
- Tout est en petite taille : les actions principales (« Enregistrer », « Créer une sauvegarde », « Déclencher maintenant ») ont le même poids visuel que « Modifier » sur chaque ligne.
- Flèches de réordonnancement `↑` `↓` et croix `×` en caractères Unicode dans des carrés (tables du Gambler et de l'Explorer).
- Steppers `−` `+` minuscules sur la fiche joueur (runes de l'Explorer).
- Boutons désactivés illisibles (« Annuler » et « Enregistrer » gris sur gris dans l'Équilibrage, « Vérifier le compte » dans Comptes admin).

### Champs
- Nombres : champ noir en monospace, avec l'unité collée ou superposée au chiffre (« 50orbes », « 50points », « 5orbes » dans l'onglet Ascendances).
  Le site a `RunicNumber`.
- Listes déroulantes : `<select>` natifs avec la flèche du navigateur dans les tables du Gambler et de l'Explorer ; libellés tronqués (« Tirer dans une autr », « Kalguuran Expl… »).
- Activé / désactivé présenté comme une liste déroulante (Bot et commandes, Réglages du jeu) au lieu d'un interrupteur ; le Marché des joueurs a pourtant un interrupteur au bon style.
- Cases à cocher natives blanches (« foil », « active », runes, « Inclure dans les prochains tirages »).
- Zones de texte brutes pour les répliques, sans compteur, avec un aperçu en italique en dessous.
- Focus du champ Nom de l'éditeur de carte : double cadre orange décalé.

### Onglets
- Équilibrage : six boutons de hauteurs et largeurs différentes, texte collé en haut, aucun alignement sur une ligne de base, onglet actif signalé par un simple liseré.
  Le Marché des joueurs utilise des onglets en intercalaires avec compteur (« LE MARCHÉ 1 · PROPOSER 18 · MES OFFRES 1 »).
- Événements Twitch : filtre « Tous · Individuels · Collectifs » correct, mais d'un troisième style encore.

### Icônes et illustrations
- Vue d'ensemble : les quatre indicateurs (cartes actives, joueurs actifs, boosters, Vaals) portent des pictogrammes de trait dans un petit carré.
  Rien de comparable au sceau du Registre ou au réservoir d'orbes du site.
- Menu de gauche : quinze pictogrammes génériques de même graisse.
- Journal admin : la même icône de document devant chaque ligne, quelle que soit l'action.
- Comptes admin : un bouclier générique devant chaque compte, sans avatar.
- Événements : vingt-cinq scénarios sans aucune image ni emblème.
- Runes de l'Explorer : texte seul, alors que `RuneGlyph` existe.
- Issues de Vaal (fiche joueur, Temple, tables) : texte seul, alors que `OutcomeSigil` existe.

### Cadres, étiquettes et badges
- Petits cadres plats pour les chiffres (fiche joueur, vue d'ensemble), sans le traitement des statistiques du Marché (« 0/3 AUJOURD'HUI »).
- En-têtes de colonnes en monospace gris (« ISSUE, PART, VALEUR, PAR DÉFAUT »), alors que le site utilise des étiquettes en petites capitales dorées suivies d'un filet (« TON ÉTAL » suivi d'un filet).
- Badges d'état (« En tirage », « Débloquée », « Bonus », « Malus ») en petites pastilles colorées génériques.
- Badges de rang du Registre (T0, T1…) génériques, alors que le site a son propre traitement des rangs.

### Modales
- Toutes les modales sont des `<dialog>` stylés à la main (`admin-dialog`), pas `RunicModal`.
- Déclenchement manuel d'un événement : modale correcte mais nue ; un bouton désactivé en bas à droite sans explication visible du pourquoi, à part le bandeau « Bot hors ligne ».
- Éditeur de carte : la meilleure modale (aperçu réel de la carte), mais formulaire à gauche en champs génériques, bouton « Choisir un fichier » sans zone de dépôt ni vignette.
- Restaurer une sauvegarde et accorder un rôle : non capturées (aucune sauvegarde en dev ; le formulaire de rôle exige un identifiant vérifié), même gabarit `admin-dialog` d'après le code.

### Navigation et cadre de page
- Menu de gauche : liste dense de quinze entrées en police système, séparateurs fins, entrée active en contour orange ; pas d'ornement, pas de hiérarchie entre le jeu et l'exploitation au-delà d'un petit titre.
- Pied du menu : « proprietaire · Compte Twitch » avec un bouclier, sans avatar.
- Barre du haut : « ◆ ADMINISTRATION » et un bouton « Actualiser » isolé ; rien de la frise ni du sceau central du site.
- En fenêtre étroite : le menu passe en modale correcte, mais le contenu derrière est tronqué (graphique coupé, titres coupés).

### États vides
- « Aucune sauvegarde disponible », « Aucune offre », « Aucune carte posée » : une ligne de texte gris.
  Le site soigne ses états vides (sigil, phrase en italique : « Aucune corruption cette saison pour l'instant. »).

## Vue par vue

### Vue d'ensemble (`admin-01`)
- Bandeau de saison réussi (clé du Labyrinthe, « Ouvert »), c'est la meilleure pièce.
- Indicateurs : quatre boîtes identiques avec pictogrammes génériques et un chiffre ; aucun lien vers le détail ; aucune tendance.
- Graphique des boosters : barres brunes simples sur une grille grise, chiffres en monospace.
- Cadre « La saison 2 » (ajouté le 9 décembre) : texte et pastilles de couleur, pas d'emblèmes d'ascendance, pas de sceau du Temple ni du Marché.
- Activité récente : la même icône de crayon pour chaque action.

### Registre (`admin-02`, `admin-02b`, `admin-02c`)
- Tableau lisible et correct.
- Vignettes de cartes qui débordent de leur cadre (Adonia's Ego).
- « Modifier » répété sur chaque ligne, sans état au survol de la ligne.
- Éditeur : voir Modales.

### Autel de test (`admin-03`)
- Au niveau : il réutilise l'Autel des joueurs.
- Défaut : la colonne de droite empile trois cadres de largeurs différentes, dont un vide.

### Joueurs et fiche joueur (`admin-04b`)
- Recherche correcte.
- Chiffres du compte en petites boîtes plates.
- « Ouvrir des boosters » et « Créditer des Vaal Orbs » : champ numérique brut et bouton.
- Ascendances : emblèmes présents mais minuscules (24 px), exploit en texte gris, badge « Débloquée » générique.
- Pouvoirs : liste de texte ; runes sans glyphes, steppers minuscules.
- No Balls : trois chiffres en boîte, alors que `NoBallsSeal` montre la jauge sur le site.
- Dernières Vaals : texte avec des flèches, sans sigil d'issue ni vignette de carte.

### Temple (`admin-05`)
- Liste de cadres identiques ; date en titre, pas d'image du sacrifice ni des cartes posées.
- La carte sacrifiée et son issue mériteraient la carte elle-même et le sigil d'issue.

### Marché (`admin-06`)
- Deux listes de texte ; le site montre les offres comme des cartes.

### Événements Twitch (`admin-07`, `admin-07b`)
- Catalogue de vingt-cinq lignes identiques, sans emblème, sans groupement visuel autre qu'un badge Bonus / Malus / Mixte.
- Bouton « Messages » sur chaque ligne.

### Répliques du bot (`admin-08`)
- Mur de zones de texte (onze pour le Temple, cinq pour les ascendances et No Balls), chacune avec son bouton « Enregistrer » minuscule.
- Variables présentées en monospace dans une phrase grise ; l'aperçu n'est pas rendu comme un message de chat.

### Équilibrage (`admin-09` à `admin-09f`)
- Onglets mal alignés (voir Onglets).
- Même grille « Issue · Part · Valeur · Par défaut » pour tout : la colonne « Part » affiche une jauge même pour un prix ou une durée, où elle ne veut rien dire.
- Ascendances : les seuils d'exploit (corruptions, foils, jauge, partenaires) sont listés sous « Déblocage et changement » sans dire quelle ascendance chacun débloque ; aucun emblème.
  C'est l'écran que l'utilisateur cite comme difficile à comprendre, et c'est vrai : il faut connaître le code pour savoir que « Partenaires : 3 » est l'exploit de l'Explorer.
- Autel : la barre de répartition colorée est une bonne idée, mais les issues n'ont pas leur sigil.
- Gambler et Explorer : formulaires denses en champs natifs, trois barres d'enregistrement par onglet, colonnes « Valeur » qui changent de position d'une ligne à l'autre, identifiants techniques affichés (`ward`, `iron`, `mist`).
- « Dernière modification … par le compte Twitch 900000108 » : identifiant brut.

### Bot et commandes (`admin-10`), Réglages du jeu (`admin-11`)
- Activé / désactivé en liste déroulante.
- Écrans à moitié vides, sans illustration de l'état du bot.

### Sauvegardes (`admin-12`)
- Un cadre, une phrase, deux boutons ; aucune explication de ce qu'est une sauvegarde ni de quand en faire.

### Comptes admin (`admin-13`)
- Identifiants numériques affichés, pas d'avatar, badge « Propriétaire · toi » générique.

### Journal admin (`admin-14`)
- Liste uniforme, identifiant numérique à la place du pseudo, même icône partout, aucun détail de ce qui a changé, aucun filtre.

## Ce qui est au niveau et à garder
- L'Autel de test (composants de l'Autel des joueurs).
- L'aperçu de carte de l'éditeur du Registre (vraie carte, trois finitions).
- Le bandeau de saison de la vue d'ensemble (clé du Labyrinthe).
- Le fond, les RunicBox et les titres en Cinzel.

## Ampleur et approche recommandée

Avis : il ne faut pas retoucher écran par écran, mais refaire la couche de présentation de l'admin sur les composants du site.

1. **Fondations, une session.**
   Supprimer les polices système et monospace de `season-admin.css` ; rendre leurs runes et leur taille normale aux boutons ; remplacer les champs natifs par `RunicNumber`, `RunicSelect`, un interrupteur, `RunicTabs`, `RunicModal`.
   Ces changements corrigent à eux seuls une grande partie de l'impression « outil », sur tous les écrans à la fois.
2. **Maquettes, une à deux sessions.**
   Dessiner dans Pencil les écrans qui demandent une vraie mise en scène, et les faire valider avant d'écrire le code : vue d'ensemble, Équilibrage (en commençant par les ascendances), fiche joueur, Événements, Journal.
3. **Iconographie, une session.**
   Remplacer les pictogrammes de trait par les emblèmes existants (ascendances, sceaux, sigils, runes) et dessiner ceux qui manquent (Registre, joueurs, boosters, événements, bot, sauvegardes, journal) dans le même trait que les emblèmes d'ascendance.
4. **Réécriture des écrans, trois à cinq sessions.**
   Un écran par passe, en commençant par ceux que l'utilisateur utilisera pendant les lives : vue d'ensemble, Événements, fiche joueur, Équilibrage.
5. **Vérification, à chaque passe.**
   Capture de chaque écran face à son équivalent joueur, tests de bout en bout existants, et les deux tailles de fenêtre de l'application de bureau.

Ce qui rend l'ensemble long : le nombre d'écrans (quinze onglets, cinq modales), l'Équilibrage à repenser pour qu'il se comprenne, et les icônes à dessiner.
Ce qui ne dépend pas de moi : la validation des maquettes par l'utilisateur.

## Décisions à prendre
- Faut-il maquetter dans Pencil avant de coder, ou coder directement à partir de cet audit ?
- L'ouverture de la saison est le 11 décembre : la refonte de l'admin passe-t-elle avant ou après ?
- Les icônes manquantes : dessinées à la main en SVG dans le style des emblèmes, ou générées puis retouchées ?
