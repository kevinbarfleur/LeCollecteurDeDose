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
- **Le rachat.** Il coûte **5 orbes**, plus **1 orbe** pour la revaaler aussitôt. Les deux se paient en une seule fois. La nouvelle Vaal est une vraie corruption, avec ses chances normales. Si elle détruit encore la carte, un nouveau sursis commence. Le joueur peut recommencer autant de fois qu'il veut.
- **Si le délai expire ou si le joueur renonce,** la destruction devient définitive.
- **On ne change pas d'ascendance** tant qu'une carte est en sursis.

### Perandus Gambler · la machine

- **Mise.** 5 orbes par partie. Les issues se tirent dans une table pondérée, réglable dans l'admin.
- **Garde-fou.** L'admin affiche l'espérance de la table et refuse d'enregistrer une table dont le gain moyen dépasse la mise.
- **À spécifier avant d'attaquer cette étape :** le contenu de la table. Pistes : orbes rendues, de 0 au gros lot ; boosters bonus ; carte au hasard ; passage d'une carte en foil ; punitions, comme une orbe perdue en plus ou un doublon détruit.

### Kalguuran Explorer · runes et recettes

- **Des paquets de runes tirées au hasard,** achetés en orbes. Un livre de recettes consomme des runes pour un effet garanti sur une carte : la protéger de la destruction, la dupliquer (la recette la plus chère), déclencher un événement positif garanti ou un événement au hasard.
- **Il dépense ses orbes hors de l'Autel,** donc sa jauge *No Balls* monte plus vite. C'est voulu.
- **À spécifier avant d'attaquer cette étape :** le catalogue des runes, le prix des paquets et les recettes.

## Réglages

Une table de réglages de jeu, qui remplace les constantes inscrites en dur, et une nouvelle vue **Réglages** dans l'admin.

- **Organisation par sections :** *No Balls*, Ascendances, Karui, Priest, Gambler, Explorer, Échanges.
- **Chaque valeur a des bornes.** Une saisie hors bornes est refusée, et chaque modification est tracée dans `collector.admin_audit`.
- **Les fonctions SQL lisent les réglages au moment de la transaction.** Une issue déjà appliquée ne change jamais après coup.

## Points de branchement

- **Issues de l'Autel :** la brique 1 de `docs/SOCLE_LIVE.md` (task-008). Bouclier, sursis et recettes s'appliquent à cet endroit, pour qu'aucun chemin ne les contourne.
- **Événements du chat :** au moment de l'application d'un scénario dans `twitch-bot/season-scenarios.mjs`, dans la même transaction que l'événement.
- **Bonus d'orbes :** `collector.claim_vaals`.
