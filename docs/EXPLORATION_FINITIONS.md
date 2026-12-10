# Exploration : des finitions plus rares que le foil

Exploration du 10 décembre 2026, sur la branche `explo/card-variants`.
Rien n'est branché sur le jeu : seule la page de travail `/finitions` (développement uniquement) montre les finitions sur de vraies cartes.

## Ce qui existe sur la branche

- `utils/cardFinish/shaders.ts` : une finition = un shader qui travaille les pixels de l'illustration, surtout en teinte, saturation et luminosité, pour que l'illustration garde son modelé.
- `utils/cardFinish/renderer.ts` : un seul contexte WebGL pour toute la page (un navigateur n'en accepte que quelques-uns) ; il dessine chaque carte visible dans son propre canvas, à chaque image.
- `components/card/FinishArt.vue` : le canvas qui remplace l'image de la carte une fois dessiné, à la même place, et suit le pointeur.
- `GameCard` accepte une propriété `finish` (`negative`, `polychrome`, `holographic`, `corrupted`, `mirrored`) ; `assets/css/card-finishes.css` habille le reste de la carte (plaque, liseré, nom).
- Sans WebGL, la carte garde son image normale.
- `pages/finitions.vue` : chaque finition en grand avec sa piste de déblocage, puis toutes côte à côte sur la même carte.

## Les cinq finitions

Les trois premières reprennent l'esprit des éditions de Balatro (négative, polychrome, holographique).
J'ai lu ses shaders (installés avec le jeu) pour en comprendre les principes : la négative y inverse la luminosité en gardant la couleur, la polychrome fait tourner la teinte selon un champ de vaguelettes, l'holographique mélange une copie bleutée balayée par ce champ et par une résille.
Le code ici est réécrit, pas copié : celui de Balatro n'est pas libre, et ce dépôt peut devenir public.
La négative suit la demande de Kevin : noir et blanc d'abord, puis inversée.
Les deux autres viennent de Path of Exile.

| Finition | Ce qu'on voit | Inspiration |
|---|---|---|
| Négative | L'illustration en noir et blanc puis inversée, comme de l'argent sur une plaque froide, traversée de reflets bleus et violets ; la plaque de la carte inversée elle aussi, un liseré lavande. | L'édition négative de Balatro. |
| Polychrome | Toutes les couleurs à la fois sur l'illustration, qui dérivent lentement et suivent le pointeur ; le fond reste sombre. | L'édition polychrome de Balatro. |
| Holographique | Une copie froide de l'illustration, balayée de couleurs et d'une fine résille, des lignes de balayage sur la plaque. | L'édition holographique de Balatro. |
| Corrompue | L'illustration saignée vers le rouge, des veines qui pulsent dedans, des lignes qui tressautent de temps en temps. | La corruption de PoE (Vaal Orb). |
| Reflet | L'illustration inversée et refroidie, derrière une vitre dont le reflet glisse avec le pointeur. | Le Miroir de Kalandra. |

## Pistes de déblocage

Le principe commun : aucune finition ne s'achète, aucune n'est annoncée.
Chacune se découvre en faisant quelque chose de précis, et la première personne qui la trouve devient une petite histoire du live.

### Négative (priorité)

1. **À l'Autel, à minuit.**
   Une Vaal Orb jetée sur une carte déjà foil, entre minuit et une heure (heure de Paris), peut l'inverser au lieu de la détruire.
   Le secret tient dans l'heure : personne ne joue à minuit par hasard, et le chat se le transmettra.
2. **Le Temple à l'envers.**
   Quand le verdict du Temple est « foil perdu », une carte posée qui était déjà la seule de son tier ressort négative au lieu de perdre son foil.
3. **Une commande cachée.**
   Une commande de chat jamais documentée, valable une fois par saison et par joueur, transforme sa dernière carte tirée en négative avec une faible chance.
   C'est la piste la plus simple à construire, et la plus « secret de live ».

### Les autres

- **Polychrome** : compléter toute une catégorie du registre (toutes les bagues, tous les arcs) ; la dernière carte arrive polychrome.
- **Holographique** : au Temple, quand toutes les cartes posées sont du même tier, le verdict « foil » rend la carte de l'hôte holographique.
- **Corrompue** : une carte qui encaisse trois Vaal Orbs d'affilée sans changer finit corrompue.
- **Reflet** : le Gambler, sur un tirage presque impossible, rend le reflet de ta carte la plus rare au lieu de son prix.

## Ce que ça vaudrait en jeu

Une finition ne devrait jamais faire perdre de cartes à quelqu'un qui n'en a pas : c'est un bonus de prestige, pas un pouvoir.
Quelques idées légères, à trancher :

- Points du classement : une carte négative compte double dans le registre, comme les jokers négatifs de Balatro qui ne prennent pas de place.
- Protection : une carte négative ne peut pas être détruite par la Vaal (le pire résultat la rend simplement standard).
- Vitrine : les finitions s'affichent en tête du Coffre et dans le butin de l'ouverture de boosters, avec leur propre éclat.

## Ce qu'il faudrait construire

- **Données** : aujourd'hui l'inventaire distingue `foil` (booléen) et les cartes synthétisées (table à part).
  Une finition demande une colonne `finish` (texte, nul par défaut) dans `collector.inventory`, comprise dans la clé (`player_id`, `uid`, `foil`, `finish`).
  Toutes les fonctions SQL qui lisent ou déplacent une carte (Autel, Temple, Marché, Gambler, Explorateur, classement) devront la transporter : c'est le gros du travail, et il faudra le couvrir de tests SQL.
- **Coût d'affichage** : chaque carte à finition est redessinée à chaque image tant qu'elle est à l'écran ; avec beaucoup de finitions dans le Coffre, il faudra ne l'animer qu'au survol et garder sinon une image figée.
- **Affichage** : brancher `finish` partout où une carte possédée s'affiche (Coffre, détail, Marché, Temple, ouverture de boosters), et dans les filtres du Coffre.
- **Déblocage** : une fonction SQL par piste, avec un tirage imposé dans le build des tests de bout en bout, comme pour les autres mini-jeux (`x-test-outcome`).
- **Annonces** : une ligne du bot quand quelqu'un obtient une finition pour la première fois de la saison.

Estimation (déduction) : la négative seule, avec une piste de déblocage, demande deux à trois sessions, dont la moitié pour faire suivre la finition dans toutes les fonctions SQL et la tester.
Chaque finition suivante coûte surtout son déblocage et ses tests, l'affichage est déjà là.

## Questions pour Kevin

- Quelle piste pour la négative : l'heure de minuit, le Temple à l'envers, ou la commande cachée ?
- Les finitions ont-elles un effet en jeu (classement, protection), ou seulement du prestige ?
- Combien en ouvrir pour la saison : la négative seule au départ, les autres en milieu de saison comme la sixième rune ?
