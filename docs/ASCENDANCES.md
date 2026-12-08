# Ascendances · spécification

**Statut : validée avec Yami le 6 décembre 2026, rien n'est développé.** Vision d'origine : `docs/ASCENDANCES_ET_ECHANGES.md`. Échanges : `docs/ECHANGES.md`. Ordre de livraison : `docs/FEUILLE_DE_ROUTE_ASCENDANCES.md`. Suivi : `doc-006`.

Les animations 3D viennent à la fin. Avant elles, chaque mécanique existe côté serveur, testée, avec une interface 2D maquettée dans Hideout.

## Décisions

- **Une ascendance active par joueur et par saison.** Le premier choix est gratuit.
- **Changer d'ascendance** est possible, mais seulement vers une ascendance dont le joueur a réussi l'exploit. Le prix est de **50 orbes**, soit deux jours de ration.
- **Le bouclier Karui n'expire pas.** Il reste actif jusqu'à la première menace.
- **Tous les chiffres se règlent dans l'admin** : prix, seuils, bonus, délais, tables de gains. Voir « Réglages » plus bas.
- **Aucun passif ne joue au Temple** (`docs/TEMPLE.md`). Ni bouclier, ni sursis, ni recette, pour les participants comme pour le streamer : tout le monde subit l'issue du streamer. Le bouclier d'un Karui reste intact après une session.
- **Un déblocage reste acquis.** Si l'admin relève un seuil, un joueur qui l'avait déjà atteint garde son ascendance. On enregistre donc chaque déblocage au moment où il est obtenu.

## Déblocage

1. **20 % du registre.** C'est le même calcul que `pages/collection.vue` sur le set actif. Il fait apparaître la page des ascendances : quatre sections anonymes, chacune avec son indice.
2. **L'exploit propre à chaque ascendance**, compté à partir de l'historique de la saison, sans compteur dupliqué :

| Ascendance | Exploit (réglage par défaut) | Source |
|---|---|---|
| Vaal Priest | 50 corruptions | `collector.corruptions` |
| Perandus Gambler | 5 foils posées à l'Autel, quel que soit le résultat | `collector.corruptions` où `foil` |
| Karui Guardian | Atteindre *No Balls II* : 50 points, soit 50 h sans toucher l'Autel | historique de la jauge |
| Kalguuran Explorer | 3 échanges conclus avec 3 joueurs différents | échanges conclus |

Quand le joueur approche de l'exploit, sa section affiche sa progression sans révéler le nom de l'ascendance. Le nom n'apparaît qu'au déblocage.

## Les quatre passifs

### Karui Guardian · le bouclier

- **Coût.** 10 orbes. Un seul bouclier actif à la fois.
- **Effet.** Quand une issue négative frappe le joueur, elle devient « rien », et le bouclier est consommé. Les issues positives ne deviennent pas plus probables.
- **Menaces à l'Autel :** `destroyed` et `lose_foil`. Par défaut, `transform` n'est pas une menace : c'est un pari, qui peut aussi bien rapporter une T0.
- **Menaces du chat :** les scénarios négatifs de `twitch-bot/season-scenarios.mjs` (`heist_tax`, `trade_scam`, `chris_wilson`, `sirus`, et les groupes destructeurs `melee_funeral`, `steelmage_rip`, `vaal_roulette`…). La liste des scénarios bloqués se règle dans l'admin.
- **Ce qui est enregistré.** La corruption est enregistrée avec l'issue « rien », mais garde l'issue qui a été bloquée. L'orbe de la Vaal reste dépensée : la Vaal compte comme une vraie corruption pour la jauge, les exploits et la chronique.
- **Répliques.** Une bibliothèque de variantes fidèles au lore, modifiable dans l'admin comme les messages d'événements. Une réplique est tirée au hasard, sur le site et dans le chat. Départ proposé :
  - « Sirus a voulu détruire une carte de {joueur}. Les ancêtres Karui ont dit non. »
  - « La volonté de Tukohama empêche sa destruction. »
  - « Hinekora refuse cette carte : son heure n'est pas venue. »
  - « Le bouclier de Kaom se lève. Rien ne passe. »
  - « Valako gronde, et l'orage dévie. »
  - « Ngamahu garde la flamme : la carte ne brûlera pas aujourd'hui. »
- **Au changement d'ascendance,** le bouclier actif est perdu, sans remboursement.

### Vaal Priest · la spirale

- **+5 orbes par jour**, ajoutées à la première réclamation du jour (`collector.claim_vaals`).
- **Le sursis.** Quand l'Autel détruit une carte du Priest, elle n'est pas effacée : elle passe en sursis pendant **10 minutes** (réglable). Pendant ce temps, elle est retirée de l'inventaire, donc on ne peut ni l'échanger, ni la vaaler, ni la perdre par un événement.
- **Le choix, tout de suite, à l'Autel** (migration 018, `components/ascendancy/PriestSaveDialog.vue`). Dès que la Vaal détruit une carte du Priest, une fenêtre lui demande :
  - **la laisser partir** (`priest_release`) : la destruction est définitive ;
  - **la sauver** pour le prix réglé dans l'admin (`priest.redeem_cost`, 5 orbes ; il faut en plus 1 orbe en poche pour la Vaal qu'elle doit) (`priest_save`). La carte revient sur l'Autel, **retenue** : c'est la seule carte que le joueur peut vaaler tant qu'elle n'est pas repassée sous la Vaal. Quitter la page n'y change rien : un déclencheur sur `corruptions` refuse toute autre corruption tant qu'une carte est retenue (`priest_hold`, `priest_hold_guard`).
- **La boucle.** Si la Vaal détruit encore la carte retenue, un nouveau sursis commence, et la même question revient.
- **Si le délai expire sans réponse,** la destruction devient définitive.
- **On ne change pas d'ascendance** tant qu'une carte est en sursis.

### Perandus Gambler · la machine

- **Mise.** 5 orbes par partie, réglable (`gambler.stake`). Une partie tire une ligne de la table « Machine du Perandus Gambler ».
- **Garde-fou.** L'admin affiche le gain moyen de la table et la part de la mise rendue en moyenne. Il refuse une table dont le gain moyen atteint la mise, et refuse aussi de baisser la mise sous ce gain.
- **Première table (remplacée par la migration 019, plus dure ; la table en vigueur se lit dans l'admin) :**

  | Ligne | Poids | Effet |
  |---|---|---|
  | Rien | 20 | — |
  | 2 orbes | 15 | +2 orbes |
  | 5 orbes, la mise rendue | 25 | +5 orbes |
  | 10 orbes | 10 | +10 orbes |
  | Gros lot | 2 | +25 orbes |
  | Un booster | 8 | ouvert aussitôt, en plus du quota du jour |
  | Une carte au hasard | 8 | tirée comme dans un booster |
  | Une carte devient foil | 5 | — |
  | 3 orbes perdues en plus | 4 | — |
  | Un doublon détruit | 3 | jamais le dernier exemplaire |

  Gain moyen : 3,57 orbes pour 5 misées.


**Les pertes (migration 019).** Deux effets négatifs s'ajoutent à la machine, aux paquets et aux recettes :
- **« Détruire une carte » (`destroy_card`)** : une carte du joueur, quelle qu'elle soit, perd un exemplaire, même le dernier ;
- **« Ternir une foil » (`dull_card`)** : une foil redevient normale.

Les deux frappent une carte tirée au sort. Une carte sous un sceau de garde de l'Explorer y survit, et le sceau se brise. La table de départ de la machine rend « rien » ou une perte près d'une fois sur deux : orbes perdues, foil ternie, doublon détruit, carte détruite. Le gain moyen reste bien sous la mise.

### Kalguuran Explorer · runes et recettes

- **Paquets.** Achetés en orbes : 5 orbes, 3 runes, réglables (`explorer.pack_cost`, `explorer.pack_size`). Chaque rune est tirée dans la table « Paquet de runes ». Ces orbes dépensées hors de l'Autel ne font pas baisser la jauge *No Balls* : c'est voulu.
- **Recettes.** Une recette consomme des runes pour un effet garanti. Celles qui agissent sur une carte (garde, duplication, passage en foil) s'appliquent à la carte choisie par le joueur.
- **La garde.** Une carte gardée survit à sa prochaine destruction, à l'Autel comme par un événement du chat. La garde ne protège pas de la perte de brillance, n'agit pas au Temple, et reste sur la carte si le joueur change d'ascendance. À l'Autel, elle passe avant le bouclier Karui.
- **Contenu de départ, modifiable à volonté :**
  - Runes : garde, fer, brume, écho, destin, de la plus commune à la plus rare.
  - *Sceau de garde* (2 garde + 1 fer) : garde la carte choisie.
  - *Écho runique* (3 écho + 1 destin) : duplique la carte choisie. C'est la recette la plus chère.
  - *Bénédiction de Kalguur* (2 brume + 1 destin) : un tirage dans la table « Événement favorable ».
  - *Tempête runique* (2 brume) : un tirage dans la table « Événement au hasard ».

### Le moteur commun et son édition

Le Gambler et l'Explorer reposent sur un seul moteur : des **tables pondérées d'effets** (`db/neon/015_gambler_explorer.sql`).
- **Effets disponibles :** rien ; gagner ou perdre des orbes ; ouvrir des boosters ; recevoir des cartes, d'un tier et d'une finition donnés si besoin ; passer une carte en foil ; dupliquer une carte ; détruire un doublon ; garder une carte ; recevoir des runes ; tirer dans une autre table.
- **Le dernier effet fait les « événements ».** Une ligne ou une recette peut tirer dans une autre table, sur trois niveaux au plus et sans boucle.
- **Tout s'édite dans l'admin,** onglets *Perandus Gambler* et *Kalguuran Explorer* de la vue Équilibrage :
  - pour chaque ligne : libellé, réplique, effet, quantité, poids, et la valeur estimée en orbes, qui sert au gain moyen ;
  - pour l'Explorer : les runes et les recettes.
- **Une rune retirée n'est jamais effacée.** Les joueurs gardent celles qu'ils ont.
- **Chaque enregistrement est inscrit au journal admin.** Une table n'est modifiée qu'entière et validée.
- **Ajouter un nouveau type d'effet** demande d'enseigner `collector.apply_effect`, puis de l'ajouter à `utils/ascendancyEffects.ts`.

## Réglages

Une table de réglages de jeu, qui remplace les constantes inscrites en dur, et une nouvelle vue **Réglages** dans l'admin.

- **Organisation par sections :** *No Balls*, Ascendances, Karui, Priest, Gambler, Explorer, Échanges.
- **Chaque valeur a des bornes.** Une saisie hors bornes est refusée, et chaque modification est tracée dans `collector.admin_audit`.
- **Les fonctions SQL lisent les réglages au moment de la transaction.** Une issue déjà appliquée ne change jamais après coup.

## Points de branchement

- **Issues de l'Autel :** la brique 1 de `docs/SOCLE_LIVE.md` (task-008). Bouclier, sursis et recettes s'appliquent à cet endroit, pour qu'aucun chemin ne les contourne.
- **Événements du chat :** au moment de l'application d'un scénario dans `twitch-bot/season-scenarios.mjs`, dans la même transaction que l'événement.
- **Bonus d'orbes :** `collector.claim_vaals`.

## La page du Labyrinthe (`/ascendances`)

La page fonctionne comme la porte du Temple : une scène 3D plein écran entre le header et le bas de la fenêtre, sans boîte autour (`components/ascendancy/LabyrinthView.vue`).

- **La salle des portes.** Quatre portes gravées dans un mur maçonné (`utils/labyrinth3d/labyrinth.ts`). Sous chaque porte, son inscription : son nom une fois l'exploit accompli, ou « Porte scellée », et trois sigils pour les tiers de l'exploit. La porte survolée frémit et perd un peu de poussière. La porte lue (survolée ou cliquée) se raconte dans le bandeau du bas : l'indice ou le pouvoir, la progression, et le bouton pour prendre la couronne. Le cadrage s'adapte au format de l'écran pour que les quatre portes tiennent toujours en largeur.
- **Le registre.** Sous le seuil du registre, les quatre portes restent scellées, et le bandeau montre la barre du registre avec un lien vers le Coffre.
- **Les emblèmes.** Chaque ascendance a un emblème, le même partout (`utils/ascendancyEmblems.ts`, rendu par `components/ascendancy/AscendancyEmblem.vue`) : le masque du grand prêtre Vaal (pyramide à degrés, larme de sang), la roue de fortune frappée en pièce de Perandus (pointeur doré), le bouclier de guerre karui (deux korus, plumes), le livre de Kalguur d'où monte une rune. Les mêmes tracés sont gravés dans la clé de voûte de chaque porte. On les retrouve dans le blason derrière la porte, le bandeau de lecture, la modale de changement, la popup de la spirale, la note sous l'Autel et la fiche joueur de l'admin. Maquette : `design/ascendances-emblemes.design`, atelier `/atelier-emblemes`.
- **Derrière chaque porte, un passage.** Un couloir voûté de la même pierre, éclairé près de l'entrée par un feu à la couleur de l'ascendance, se perd dans le noir. Une porte connue le laisse deviner par sa fente ; la porte portée, grande ouverte, en répand la lumière sur ses battants et sur le sol de la salle.
- **Prendre une couronne.** La confirmation passe par la modale du design system. Ensuite, comme à la porte du Temple, la caméra traverse la porte d'un seul mouvement et s'enfonce dans le passage jusqu'à ce que le noir se referme. La scène du pouvoir sort de ce noir, sa caméra toujours en marche jusqu'à son cadre. La sortie est le même trajet, à l'envers.
- **Derrière la porte.** Le joueur qui porte une ascendance arrive directement dans la scène de son pouvoir, en plein écran (`components/ascendancy/AscendancyPower.vue`) :
  - en haut, le blason : le nom, l'épithète, les orbes, et le bouton « Changer d'ascendance », qui fait ressortir la caméra par la porte ;
  - en bas, le bandeau : l'état, le verdict et l'action principale.
- **La scène est l'interface.** Son objet répond à la main. Au survol, une inscription suit le pointeur ; au clic, l'action se lance. Les objets sont marqués par `userData.action` et le picking est fait par `LabStage.pick` :
  - la roue du Gambler : seules ses icônes sont peintes ; survoler une case met sa ligne en relief dans la table de la maison (et inversement), et c'est l'îlot du centre, ou le bouton du bas, qui lance la roue ;
  - le livre de l'Explorer : ouvrir ou fermer les recettes ;
  - les stèles et le bouclier du Karui : lever le bouclier ;
  - le Priest n'a rien à manipuler derrière sa porte : son pouvoir agit à l'Autel.
- **Les registres latéraux.** Le Gambler a sa table des gains, toujours visible, chaque ligne précédée de l'icône de sa case sur la roue (`utils/prizeIcons.ts`) ; seul l'intérieur des boîtes défile, leur cadre et ses ornements restent fixes ; l'Explorer a ses runes à gauche et son livre de recettes à droite. Les deux sont faits de `RunicBox`, `RunicButton` et `RunicSelect`.
- **Le Karui.** Deux stèles de pierre gravées comme l'Autel (l'emblème karui, une épine de jade, des korus, les dents du taniwha) encadrent le bouclier lui-même : l'emblème de l'ascendance en pounamu incrusté d'or, un jade taillé au cœur, deux plumes de huia, posé dans un berceau de bronze (`utils/labyrinth3d/karui.ts`). Lever le bouclier (au moment de l'achat seulement) : le jade monte les stèles, le feu des ancêtres s'allume en vert à leur tête, deux fils d'esprit rejoignent le bouclier, qui s'élève. Puis ses éclats de lumière s'assemblent en un quadrillage (les dents du taniwha) qui couvre toute la vue, éclatant, avant de s'apaiser en un voile à peine visible : chaque trait a sa propre présence, la plupart presque éteints, et des nappes d'énergie le traversent lentement. Un bouclier déjà actif est déjà levé quand la page s'ouvre : l'animation ne se rejoue pas à chaque visite (action `raised` de la scène). Une menace le brûle en rouge depuis le point d'impact et le fait voler en éclats ; le bouclier retombe dans son berceau, les feux s'éteignent.
- **Le Priest.** L'autel de vénération (`utils/labyrinth3d/veneration.ts`) : un autel à degrés de pierre sombre, le masque du grand prêtre gravé sur sa face, des runes de sang de chaque côté, du sang coulé de sa table jusque sur les marches. Deux cornes de bronze noir y tiennent, sans la toucher, une seule Vaal Orb en lévitation (l'image du site, toujours face au joueur). Un rayon rouge tombe de la voûte sur elle : il l'éclaire par le haut, jette son ombre sur l'anneau de runes de la table et bat lentement comme un cœur (deux coups, un repos), avec les runes. Des bougies de cire rouge et noire, consumées, couvrent les marches. Le bandeau explique le pouvoir et renvoie à l'Autel quand une carte est en sursis ou retenue. Le sablier (`priest.ts`) reste dans l'atelier.

## Sur l'Autel

Sous l'Autel réel, `components/ascendancy/AscendancyAltarNote.vue` dit ce que l'ascendance a changé au rituel :
- **Karui :** le bouclier levé avant l'orbe, puis « Le bouclier des ancêtres a tenu » quand il a servi.
- **Explorer :** la carte gardée par un sceau, puis le sceau brisé quand il a servi.
- **Priest :** la carte détruite ouvre aussitôt la fenêtre de la spirale (la laisser partir, ou la sauver). Une carte sauvée revient sur l'Autel, retenue ; la note rappelle qu'elle est la seule carte qu'on peut vaaler tant qu'elle n'y est pas repassée.

## Tester en local

- **Changer d'ascendance :** admin → *Joueurs* → choisir le compte, puis le sélecteur « Ascendance ». Il débloque et équipe l'ascendance, sans exploit ni coût.
- **Mettre une carte du streamer en sursis :** `COLLECTEUR_ALLOW_TEST_PLAYERS=1 npm run db:test-reprieve`. Le script passe aussi le streamer en Vaal Priest.
