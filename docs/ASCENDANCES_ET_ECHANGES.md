# Ascendances et échanges · la vision en une page

Vision validée avec Yami le 6 décembre 2026. Rien n'est encore développé. Les décisions sont à la fin.

## Les ascendances

Chaque joueur peut choisir une ascendance, qui lui donne un passif et change sa façon d'utiliser l'Autel. Les écrans s'adaptent à l'ascendance choisie. Pour situer les coûts : aujourd'hui, un joueur réclame **25 orbes par jour** et une Vaal coûte 1 orbe. 5 orbes représentent donc un cinquième de la ration du jour.

- **Vaal Priest.** +5 orbes par jour. Quand une de ses cartes est détruite à l'Autel, il peut payer 5 orbes pour la sauver. Il doit alors la vaaler de nouveau tout de suite, pour 1 orbe de plus. Il peut sauver la même carte autant de fois qu'il veut : c'est la spirale du joueur qui insiste.
- **Perandus Gambler.** Pour 5 orbes, il lance une machine à sous aux issues positives et négatives : cadeaux, punitions, gros lots. En moyenne, une partie rapporte moins que ses 5 orbes, pour que la machine ne fabrique pas d'orbes à l'infini.
- **Kalguuran Explorer.** Il achète en orbes des paquets de runes tirées au hasard. Un livre de recettes consomme ces runes pour obtenir un effet garanti sur une carte : la protéger de la destruction, la dupliquer (la recette la plus chère), déclencher un événement positif garanti ou un événement aléatoire. Comme il dépense ses orbes ailleurs qu'à l'Autel, sa jauge *No Balls* monte plus vite que celle des autres. En échange, il obtient des issues que personne d'autre ne peut garantir.
- **Karui Guardian.** Avant d'utiliser l'Autel, il active un bouclier pour 10 orbes. Une issue négative devient alors « rien » ; les issues positives ne deviennent pas plus probables. Le bouclier le protège aussi d'une punition des événements du chat : *« Sirus a voulu détruire une carte de Yami. Les ancêtres Karui ont dit non. » ou* "La volonté de Tukohama empêche sa destruction" il faut plusieurs variante lore accurate Il est consommé par la première menace, qu'elle vienne de l'Autel ou d'un événement.

## Comment on les débloque

**Objectif : un joueur assidu débloque une ascendance en 2 jours, 3 au maximum.** Au-delà, une partie des joueurs aura déjà décroché.

Le déblocage se fait en deux temps :

1. **20 % du registre, pour tout le monde.** Un joueur qui ouvre ses 10 boosters chaque jour y arrive vers le 2ᵉ jour. La page des ascendances apparaît alors, avec quatre sections anonymes et un indice chacune.
2. **Un exploit propre à chaque ascendance.** Quand le joueur s'en approche, sa section affiche sa progression sans dévoiler le nom de l'ascendance. Le nom n'apparaît qu'au déblocage.

| Ascendance | Exploit | Indice affiché | Délai estimé |
|---|---|---|---|
| Vaal Priest | Faire 50 corruptions | « Le sang de Vaal ne répond qu'à ceux qui le versent sans compter. » | environ 2 jours |
| Perandus Gambler | Poser 5 foils sur l'Autel, quel que soit le résultat | « Les coffres de Perandus s'ouvrent à ceux qui misent leur plus bel éclat. » | 1 à 2 jours |
| Karui Guardian | Atteindre *No Balls II* : 50 h sans toucher l'Autel | « Les ancêtres veillent sur ceux qui n'ont jamais osé. » | environ 2 jours |
| Kalguuran Explorer | Conclure 3 échanges avec 3 joueurs différents | « Les routes de Kalguur ne s'ouvrent qu'à ceux qui ont commercé avec d'autres exilés. » | dépend du marché |

Chaque exploit correspond au caractère de l'ascendance. Le Priest vaale beaucoup. Le Gambler risque ce qui a de la valeur. Le Karui est celui qui n'ose pas vaaler : la blague de *No Balls* devient une récompense. L'Explorer, qui manipulera runes et recettes, commence par commercer.

## La marketplace d'échanges

**Pourquoi.** Sur la saison PoE 1, même les joueurs qui ont pioché chaque jour pendant trois semaines n'ont jamais fini leur collection. Le registre progresse vite au début, puis presque plus : on tire surtout des doublons, et la chance de trouver la T0 ou la T1 qui manque devient quasi nulle. D'après une simulation sur le set actuel, un joueur assidu complète **11 % de son registre le premier jour, mais seulement 4 % par jour à partir du dixième**. Les échanges donnent de la valeur aux doublons, sans créer une seule carte de plus. En début de saison, ils changent peu de chose. En fin de saison, ils permettent aux joueurs investis d'aller chercher leurs dernières cartes.

**Les règles proposées pour une première version :**

- **On n'échange que des doublons normaux, contre une carte normale du même tier.** Ni foil ni synthétisée : les finitions restent un mérite gagné aux boosters ou à l'Autel. Comme on ne donne que des doublons, personne ne fait baisser son registre.
- **Le joueur qui propose ne choisit pas la carte qu'il recevra.** Il dit seulement : « J'échange ce doublon contre une carte de même tier que je n'ai pas. » Un autre joueur voit l'offre, avec la liste de ses propres doublons qui conviennent. Il en choisit un, et l'échange se fait d'un coup pour les deux.
- **La carte proposée est mise de côté** jusqu'à l'échange ou au retrait de l'offre : on ne peut ni la vaaler ni la perdre entre-temps. Une offre expire au bout de 7 jours et la carte revient à son propriétaire.
- **Contre les comptes secondaires** qui nourriraient un compte principal : pour échanger, il faut avoir soi-même 20 % de registre ; chaque joueur est limité à 3 échanges par jour ; l'Explorer exige 3 partenaires différents.

**Le point faible.** Avec 5 à 30 joueurs, le marché devrait fonctionner les premiers jours : tout le monde a des doublons T3 et des trous en T3. Plus tard dans la saison, un nouveau joueur risque d'attendre ses partenaires. C'est pourquoi l'Explorer demande 3 échanges plutôt que 5.

## Tranché avec Yami le 6 décembre 2026

1. Le bouclier Karui n'expire pas : il reste actif jusqu'à la première menace.
2. Une seule ascendance active. On peut en changer, vers une ascendance dont on a réussi l'exploit, pour 50 orbes (deux jours de ration).
3. Les échanges restent limités aux doublons normaux : aucune édition spéciale.
4. Les chiffres ci-dessus sont les réglages de départ, modifiables dans l'admin.

Specs détaillées : `docs/ASCENDANCES.md` et `docs/ECHANGES.md`. Ordre de livraison : `docs/FEUILLE_DE_ROUTE_ASCENDANCES.md`.
