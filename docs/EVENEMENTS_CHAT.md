# Événements du chat · Spécification PoE 2

Proposition pour la chaîne Les_Doseurs, habituellement fréquentée par 5 à 30 personnes. Le bot de saison gère aujourd’hui les boosters. Ce document définit la sélection à implémenter pour les cadeaux, les punitions et les scénarios de groupe.

## La règle du joueur

Après un cadeau **ou** une punition, un joueur est protégé pendant **quatre heures glissantes** contre les deux. S’il reçoit une carte à 22 h 10, il redevient sélectionnable à 02 h 10, même si minuit, un changement de pseudo ou un redémarrage du bot sont passés entre-temps. Être seul dans le chat ne raccourcit jamais la protection. Réclamer ses boosters quotidiens relève d’une autre mécanique.

Parmi les personnes disponibles, le bot donne d’abord leur tour à celles qui ont reçu le moins d’événements récemment. **À nombre égal, parler donne la priorité.** Une personne qui découvre la chaîne peut donc dire « salut » et recevoir l’événement quelques secondes plus tard. Une personne silencieuse qui attend son premier tour peut passer devant quelqu’un qui a déjà reçu plusieurs cadeaux.

## Déroulement d’un événement automatique

1. **Ouvrir une occasion de jeu.** Pendant le live, attendre entre 5 et 15 minutes après la fin de l’occasion précédente, puis préparer un seul effet selon les probabilités du jeu. Le bot écoute pendant 30 secondes au maximum. Une interruption du PC ne crée aucune file d’événements à rattraper.
2. **Construire la liste des personnes présentes.** Réunir les auteurs d’un message ordinaire des 10 dernières minutes et les comptes connectés au chat dans la dernière liste Twitch, dédupliqués par identifiant. Utiliser une liste complète vieille de 2 minutes au plus. Un message reçu après cette liste ajoute aussitôt son auteur. Un départ connu ou une déconnexion du bot invalide la présence correspondante. Les bots connus et le compte du bot sont exclus. Un message avec une emote compte. Une commande telle que `!booster` ne donne pas de priorité de parole.
3. **Appliquer les exclusions avant de comparer les joueurs.** Écarter toute personne protégée et toute personne à laquelle l’effet ne pourrait rien faire. Par exemple, une destruction exige une carte éligible. Un don de carte peut aller à une personne dont la collection est vide. Une fois ces exclusions faites, compter pour chaque candidat ses événements réellement appliqués sur les **7 derniers jours glissants**. Garder tous ceux qui ont le plus petit compte. Un nouveau joueur et un habitué qui n’a rien reçu cette semaine commencent tous deux à zéro.
4. **Réagir à la parole.** Dès qu’une personne de ce groupe écrit pendant les 30 secondes, laisser jusqu’à 2 secondes aux réponses simultanées, sans dépasser la fin de la fenêtre. Tirer au sort à chances égales parmi les auteurs admissibles qui ont parlé dans la fenêtre et qui le sont encore. Chaque identifiant a une voix, même après vingt messages. Recalculer le groupe à la décision pour inclure une arrivée ou une action administrateur entre-temps. Si aucun de ces auteurs ne reste admissible, poursuivre jusqu’à l’échéance.
5. **Donner aussi leur tour aux silencieux.** À l’échéance, recalculer le groupe de l’étape 3. Choisir à chances égales, d’abord parmi ses auteurs de la fenêtre, à défaut parmi ceux qui ont parlé dans les 10 dernières minutes, à défaut parmi ses autres membres présents. Si le groupe est vide, terminer cette occasion sans annonce ni effet. Programmer la prochaine normalement. Une liste vide à l’ouverture laisse les 30 secondes à un nouvel arrivant.

Les quatre heures constituent le minimum de protection demandé. Les sept jours de comparaison, la cadence et les fenêtres de parole et de présence sont des réglages de départ proposés. Avec cinq habitués et aucun nouvel arrivant, le maximum est de cinq joueurs touchés en quatre heures. Les occasions suivantes peuvent donc se passer en silence.

### Ce que Twitch permet d’observer

Le bot reçoit déjà les messages du canal avec l’identifiant de l’auteur. Pour inclure quelqu’un qui n’a encore rien écrit, l’API *Get Chatters* liste les comptes connectés au chat. Les arrivées et départs y apparaissent avec un délai. Un spectateur anonyme ne peut pas être identifié par cette méthode. La lecture demande l’autorisation `moderator:read:chatters` pour le diffuseur ou un modérateur de la chaîne. Si cette autorisation manque ou que la liste est périmée, le bot peut fonctionner avec les seuls auteurs récents. Une ancienne collection ne prouve jamais la présence au live. [Documentation Twitch – Get Chatters](https://dev.twitch.tv/docs/api/reference/chat/#get-chatters)

## Déclenchement administrateur, groupes et transferts

- **Admin.** Un déclenchement manuel utilise les mêmes protections et conditions d’effet. « Cible aléatoire » applique le classement et la priorité aux auteurs récents au moment du clic. Pour une cible explicitement nommée, vérifier son identifiant, sa présence, sa protection et la faisabilité. Ce choix explicite dispense du classement. Si la cible est protégée, retourner l’heure de sa prochaine éligibilité à l’admin.
- **Groupe.** Pour un tirage de quatre personnes, répéter la sélection sans remise, en retirant chaque cible retenue et en recalculant le minimum parmi les restantes. Deux personnes admissibles pour un scénario qui en accepte de une à quatre donnent deux participants. Si le scénario exige un binôme et qu’il manque quelqu’un, il passe son tour.
- **Transfert.** Le donneur et le bénéficiaire sont deux identifiants distincts. Tous deux doivent être présents, admissibles pour leur rôle et hors protection. Appliquer le classement aux donneurs qui ont au moins un partenaire possible, puis l’appliquer aux bénéficiaires possibles du donneur retenu. Une fois le transfert réussi, chacun reçoit quatre heures de protection et une participation dans son historique.
- **Scénarios à plusieurs actions.** Un scénario annoncé comme un seul événement compte une fois par joueur effectivement touché. Préparer ses effets ensemble et vérifier leurs préconditions avant de les appliquer. Une annonce, une tentative vide ou un échec technique ne consomme jamais le tour d’un joueur.

## Contrat pour le moteur

Neon conserve l’identifiant de l’événement, la chaîne, l’origine automatique ou administrateur, l’effet, les identifiants Twitch touchés et l’heure d’application. Le compteur sur sept jours compte les événements distincts par joueur et par chaîne, cadeaux et punitions confondus. Le pseudo reste un libellé d’affichage. Le texte des messages n’est pas nécessaire. Le bot peut conserver temporairement le dernier instant de parole par identifiant et repartir avec une présence vide après une reconnexion.

Dans une seule transaction, verrouiller la sélection finale sur la chaîne, relire les protections et les conditions de l’effet, appliquer les changements et inscrire le résultat. La base fournit l’heure de référence en UTC. Si un autre tirage vient de prendre la cible, reprendre la sélection parmi les candidats encore valides ou terminer sans effet. Un identifiant d’événement déjà traité restitue son résultat. Une coupure après validation, y compris avant l’annonce Twitch, ne doit jamais pouvoir redonner ou retirer une deuxième carte. L’administration pourra soumettre ses demandes dans Neon, que le bot local consulte en connexion sortante.

## Critères de recette

| Situation | Résultat attendu |
| --- | --- |
| Seul, choisi à 20 h 00, le joueur parle à 23 h 59 puis à 00 h 00. | À 23 h 59 il reste protégé. À 00 h 00 il peut recevoir un événement si une occasion est ouverte. |
| Deux joueurs à zéro sont présents, l’un vient de parler et l’autre écoute. | L’auteur du message passe devant le silencieux. Vingt messages du même compte valent une voix. |
| Un habitué a déjà reçu deux événements cette semaine, le dernier il y a cinq heures. Une personne silencieuse présente en a reçu zéro. | À effet compatible, la personne à zéro est choisie, même si l’habitué parle. |
| Les cinq joueurs du chat sont protégés. Une sixième personne arrive et parle pendant la fenêtre. | Elle peut gagner le tirage immédiatement. Sans cette arrivée, l’occasion expire. |
| La seule personne a parlé il y a onze minutes et Twitch ne fournit aucune liste fraîche. | Aucune cible. Si Twitch la confirme encore connectée dans une liste fraîche, elle participe comme silencieuse. |
| Un cadeau manuel et une punition automatique arrivent ensemble pour la même cible. | Un seul effet la touche. Le second tirage respecte la nouvelle protection. |
| Le bot redémarre, le joueur change de pseudo ou un achat de boosters intervient entre deux événements. | L’heure de fin de protection initiale est conservée. |
| Un transfert vise un donneur admissible et un bénéficiaire protégé, sans autre partenaire. | Aucune carte ne bouge et aucun délai ne démarre. |
| Le bot rejoue un événement de groupe déjà validé. | Les mêmes participants et le même résultat sont retrouvés. Les inventaires et échéances restent ceux de la première exécution. |
