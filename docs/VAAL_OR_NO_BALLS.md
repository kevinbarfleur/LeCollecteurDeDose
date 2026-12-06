# Vaal or No Balls · spécification de saison

**Intégré le 7 décembre 2026** (sceau du Coffre, projection et verdict à l'Autel, d'après `design/sceau-vaal-bureau.design` et `sceau-vaal-mobile.design`) : voir `docs/CHANTIER_TECHNIQUE.md`. Le texte ci-dessous reste la spec de référence.

**Version de travail pour revue.** [Maquette Hideout : Coffre → Autel → résultat](../design/vaal-or-no-balls.design). La jauge se teste dans l’atelier de développement `/atelier-no-balls`, avec un inventaire fictif réinitialisé au rechargement. Le renommage de la commande est préparé dans le bot de saison. L’Autel réel, les tirages et les piques ne sont pas encore reliés à la jauge.

**Essai en trois gestes :** choisir le doublon à 68 points, confirmer sa destruction et constater le passage à 43 ; changer l’issue en « Carte intacte » et risquer le dernier exemplaire pour passer à 18 ; fermer l’Autel, avancer de 24 h et le rouvrir pour vérifier que les points n’ont pas augmenté pendant la fermeture. Pour tester une première journée, repartir de « Premier booster · 0 point » et avancer de 24 h puis de 1 h.

## La promesse au joueur

« Tu peux prendre tous tes boosters. Mais combien de temps vas-tu garder tes cartes sans en Vaal une ? » Le joueur risque la carte de son choix, y compris un doublon ordinaire. Le jeu récompense le geste : même une destruction fait baisser la jauge. La blague vise les cartes qui prennent la poussière, jamais la personne.

## Règles du premier essai

La première ouverture effective d’au moins un booster après activation démarre chaque joueur à zéro dans la saison. Aucun rattrapage pour les anciens comptes. Ensuite, la jauge gagne **1 point par heure réelle** écoulée, même hors ligne, et plafonne à 100. Une corruption réelle validée qui consomme une orbe **retire 25 points**, avec un plancher à zéro. Réclamer des orbes, essayer l’Autel en démo, revoir un rituel, annuler ou rejouer une requête ne retire rien.

| Points affichés (partie entière) | Niveau | Chance foil du tier × | Exemple T2 (base 8 %) |
|---|---|---:|---:|
| 0–24 | Aucun malus | 1,00 | 8 % |
| 25–49 | No Balls I | 0,85 | 6,8 % |
| 50–74 | No Balls II | 0,70 | 5,6 % |
| 75–100 | No Balls III | 0,55 | 4,4 % |

Réglage initial à tester. Appliquer le multiplicateur **après** le tirage de la carte, uniquement à sa finition. Ni quantité, ni rareté, ni garantie de tier, ni probabilités de l’Autel ne changent. Pour le premier événement pilote, **Einhar Approved automatique** garde sa cible et son tour : la conversion en foil réussit à 100 / 85 / 70 / 55 % selon le niveau. Sinon Einhar offre un exemplaire normal de la carte choisie. Pas de malus sur le gain d’orbes, les scénarios manuels ou les dons administratifs.

**Autel officiellement fermé :** suspendre l’accumulation et les malus, masquer les piques ; restaurer la valeur au retour, sans compter la fermeture. Une déconnexion individuelle ou un redémarrage du bot ne suspend pas l’horloge. Une nouvelle saison démarre sans dette.

## Parcours et textes

1. **Coffre.** Un sceau discret montre niveau, points et prochain palier (« No Balls II · 68/100 · Niveau III dans 7 h »). Le détail donne le multiplicateur et mène à l’Autel. Au plafond, remplacer le délai par « Maximum atteint ». Avant activation : expliquer la règle, sans compte à rebours fictif.
2. **Autel réel.** Après sélection d’une carte, près de la confirmation existante : « 68 → 43 · No Balls II → I ». Montrer quantité possédée et coût d’une orbe. Les doublons sont une suggestion, jamais sélectionnés ou sacrifiés automatiquement. Sans orbe : indiquer `!vaals`. Sans carte admissible : indiquer `!boosters`. En essai : « Démo · votre jauge ne change pas ».
3. **Résultat.** Afficher la carte obtenue/perdue et la baisse réellement appliquée, y compris en cas de destruction. À zéro : ne pas promettre −25 si rien n’a été retiré. En cas d’échec technique, relire le reçu avant de proposer de réessayer. Libellés et nombres restent lisibles sans couleur, animation ou son. Sur mobile, les trois informations (carte, points, confirmation) restent dans la même colonne.

## Twitch : une seule réponse

`!boosters`, sans quantité, ouvre **tout le solde quotidien** du set actif (jusqu’à dix boosters de cinq cartes). Le quota partagé avec la récompense Twitch se renouvelle à minuit, heure de Paris. À zéro, réponse de quota habituelle. Le singulier reste un alias de compatibilité non annoncé, sans message de correction ; `all` continue de fonctionner. L’aide et les écrans de saison enseignent uniquement `!boosters`.

Une pique peut être ajoutée **à la fin de la réponse existante**, après une ouverture effective, à partir de No Balls II. Aucun message dédié lors d’une montée de niveau ou d’un rituel. Deux délais **cumulatifs et glissants** : au plus une pique par joueur sur sept jours et une par chaîne sur deux heures. Pas de rattrapage. Exemple, uniquement si le solde le confirme : « Tes 12 orbes attendent toujours leur moment. » Sans donnée fiable, garder la réponse normale. Un refus, une rediffusion du même message ou une commande désactivée ne déclenche pas la vanne.

## Contrat de mise en œuvre

- **Horloge serveur.** Conserver par identité Twitch et saison la valeur non arrondie et son instant de référence. Calculer à la demande en UTC, en excluant les périodes de fermeture ; aucune tâche par joueur. Borner avant puis après chaque débit : à 100, le temps excédentaire ne constitue pas de dette cachée. Arrondir uniquement à l’affichage.
- **Écritures.** Débiter la jauge dans la transaction du rituel avec l’inventaire et l’orbe. Sérialiser les actions d’un même joueur ; un identifiant de rituel n’applique la baisse qu’une fois. Pour un lot, figer le niveau au tirage initial et conserver le résultat pour tout rejeu. Une récompense Twitch livrée en retard garde son jour et son set d’achat ; proposition : utiliser la jauge au traitement initial, sans modifier rétroactivement d’anciens tirages.
- **Points de branchement.** Tirage partagé : `collector.open_packs_at` dans `db/neon/001_sets.sql` (distinguer la provenance des dons admin). Autel réel : `components/altar/SeasonAltar.vue` et traitement serveur de saison. Événement : `twitch-bot/season-scenarios.mjs` et transaction de `season-event-store.mjs`. Réponse de chat : `twitch-bot/season-chat-commands.mjs`. Réserver les deux délais de pique de façon atomique et persistante avant l’annonce ; si l’annonce échoue, ne pas la renvoyer seule.

## Recette

| Situation | Résultat attendu |
|---|---|
| Première ouverture, puis 24 h 59 et 25 h précises | 0 au départ ; aucun malus à 24 h 59 ; niveau I à 25 h. |
| 68 points, deux corruptions réelles dont une destruction | 68 → 43 → 18 ; aucun malus à 18. Le même reçu relu laisse 18. |
| 100 points après une longue absence ; une Vaal, puis deux autres | 75 → 50 → 25 : **trois Vaals laissent le niveau I**. La quatrième ramène à zéro. |
| 12 points, une Vaal ; ou démo à 68 points | 12 → 0 en réel ; 68 → 68 en démo. |
| Fermeture à 49 pendant 48 h | Pas de malus ni de pique pendant la fermeture. Réouverture à 49 ; niveau II après une heure ouverte. |
| Trois boosters restants ; `!boosters`, rejeu, puis nouvelle commande | 15 cartes une fois ; aucune seconde annonce au rejeu ; quota épuisé à la nouvelle commande. |
| Deux joueurs niveau II réclament en même temps | Au plus une pique sur la chaîne. Le bénéficiaire ne peut pas en recevoir une autre avant sept jours, même après redémarrage. |
| Einhar automatique niveau III, puis Einhar manuel | En automatique : foil ou copie normale ; en manuel : conversion normale de l’événement. Les protections contre les événements restent identiques. |

Après les premiers lives, comparer la part des joueurs de `!boosters` qui tentent ensuite un vrai rituel, le temps passé au niveau III et le nombre de piques réellement envoyées. Ajuster le rythme ou les multiplicateurs si le rituel devient une corvée.
