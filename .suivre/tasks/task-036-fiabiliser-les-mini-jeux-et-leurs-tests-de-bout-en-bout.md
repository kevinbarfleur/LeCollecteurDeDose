---
id: task-036
title: Fiabiliser les mini-jeux et leurs tests de bout en bout
status: done
order: a0
created: 2026-12-10T03:30:00.000Z
updated: 2026-12-10T03:30:00.000Z
---

Dernier gros chantier avant l'ouverture du 11 décembre.
Un joueur ne doit jamais croire qu'une action a réussi quand elle a échoué, ni l'inverse, ni rester bloqué, ni payer deux fois.
Les tests de bout en bout doivent le prouver pour chaque mini-jeu, avec les journaux du serveur et l'état de la base joints à chaque échec.

Audit du 10 décembre 2026 (lecture du code, sans modification) : les chemins heureux sont testés de bout en bout ; presque tous les refus, courses et pannes ne le sont qu'en SQL ou pas du tout.

## 1. Défauts qui trompent le joueur (à corriger d'abord)

- Autel : un échec affiche 0 orbe dans l'en-tête et jette le message du serveur (« Autel fermé », « carte indisponible », « carte retenue ») pour un « Résultat non confirmé » générique (`components/altar/LegacyAltar.vue`, rattrapage de `applyOrbToCard`).
- Réussite annoncée comme un échec : le rechargement qui suit l'action est dans le même `try` que l'action. Concerne le Temple (poser, retirer, fermer, sacrifier), le Gambler, l'Explorer (paquet, recette), le bouclier Karui, le rachat du Priest.
- Temple : fermer deux fois après une réponse perdue répond 409 alors que les portes sont fermées ; le Coffre vide de la salle s'affiche sans message quand le catalogue ne charge pas.
- Marché : retirer une offre déjà prise affiche « retirée » ; réessayer avec une autre carte après une coupure donne un refus générique.
- Aucun délai maximal sur les requêtes : une requête pendue laisse « Vaal en cours… » indéfiniment.
- Plusieurs refus du serveur sans message : vérifier qu'aucun texte anglais ou technique n'arrive au joueur.

## 2. Outillage des tests

- Issues forcées dans le build de test seulement (`import.meta.e2e`, comptes de test seulement) : Autel réel, Gambler, Explorer, Temple.
- Pannes injectées (`page.route`) : erreur 5xx, coupure réseau, réponse perdue après enregistrement.
- Journaux du serveur et état de la base du compte joints au rapport de chaque test en échec.
- Aides communes : glisser l'orbe, poser une carte, attendre un verdict, comparer l'inventaire avant et après.
- Réglages globaux partagés entre fichiers (coût du bouclier Karui) : supprimer la course entre `admin.spec.ts` et `ascendancies.spec.ts`.

## 3. Couverture

Chaque issue et chaque refus de chaque mini-jeu, à l'écran et en base : Autel (issues normales et foil, Karui, garde de l'Explorer, Priest, No Balls), Temple (retrait, course à la fermeture, annulation par l'hôte), Gambler (chaque lot), Explorer (paquet, recettes, refus), Marché (créer, retirer, accepter, refus, offre déjà prise).

## Fait (10 décembre 2026)

- Autel : un refus du serveur affiche sa raison sous le verdict (plus de « Résultat non confirmé » muet) ; « plus d'orbe » a son propre message. Un échec ne met plus la réserve à 0 : l'Autel relit la réserve sur le serveur et garde le verdict affiché. Délai maximal de 20 secondes sur la Vaal.
- Autel : le compteur d'orbes de l'en-tête suit les vraies Vaals ; « Dernières Vaals » lit la chronique de la saison (elle restait toujours vide).
- Réussite annoncée comme échec : corrigé pour le Gambler, l'Explorer (paquet, recette), le bouclier Karui, le rachat et le lâcher du Priest, le Temple (poser, retirer, fermer, annuler, sacrifier). L'action enregistrée n'est plus jamais présentée comme ratée parce que le rechargement qui suit a échoué.
- Temple : fermer ou annuler après une réponse perdue relit la session et confirme ; l'annulation par l'hôte passe par la fenêtre de confirmation du site (plus de `confirm()` du navigateur) ; un Coffre illisible dans la salle le dit.
- Marché : retirer une offre déjà prise est refusé avec « Cette offre n'est plus disponible » (migration 028) ; une réponse perdue dit de vérifier, sans jamais compter deux fois ; accepter avec une autre carte après une coupure est un nouveau geste.
- Chaque refus des jeux a un message en français (`common.errors.request.*`, `trades.errors.*`).
- Outillage : issue de l'Autel imposée dans le build de test seulement, pour les comptes de test (`x-test-outcome`, migration 029) ; pannes injectées par `page.route` ; journal du serveur des tests (`tests/e2e/.results/server.log`) et état en base des comptes joints à chaque test en échec ; connexion des tests à la base en pool (une coupure de Neon faisait tomber tout le passage).
- Tests ajoutés : 3 pannes de l'Autel (refus, coupure, réponse perdue après enregistrement), 8 issues de l'Autel (5 sur carte normale, 3 sur foil), compteur et chronique après une Vaal, retrait d'une offre prise (SQL), roll imposé (SQL).
- Gambler : lot imposé dans le build de test (`x-test-entry`, migration 030, `server/utils/testOverride.ts`) ; tests de 4 lots (gain, perte, rien, carte détruite) et d'une réponse perdue suivie d'une relance qui ne paie qu'une fois.
- Course supprimée : le test de l'admin modifie le bonus quotidien du Priest, lu par aucun autre test ; le coût du bouclier Karui est lu en base.
- Migrations 026 à 030 appliquées en dev et en production. Suite complète : 120/120, puis 19/19 sur les fichiers modifiés ensuite.

- Explorer : tests de la Tempête runique (perte imposée, runes et orbes), du Sceau de garde (carte choisie gardée), d'une recette sans assez de runes, et d'un refus du serveur qui ne retire rien.
- Temple : issue imposée dans le build de test (`x-test-outcome` sur le sacrifice) ; le scénario complet vérifie que chaque carte posée devient foil et revient à son propriétaire ; l'hôte annule depuis la salle par la fenêtre du site, aux libellés clairs (« Annuler la session » / « Continuer la session »).
- Toutes les fenêtres du site (`RunicModal`) sont maintenant de vrais dialogues pour les lecteurs d'écran (`role=dialog`, nom = titre).
- Marché : tests de la mise en vente et du retrait par le joueur, et du retrait d'une offre qu'un autre vient de prendre.
- Suite complète : 132/132 ; `npm test` 102/102.

- Explorer sans WebGL : un paquet s'achète au bouton (il était impossible à ouvrir) ; test de bout en bout avec runes imposées.
- Contrôle inverse fait : avec l'ancien comportement de l'Autel, les trois tests de panne échouent.
- Suite complète : 133/133.
