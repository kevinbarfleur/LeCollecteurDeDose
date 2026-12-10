---
id: task-032
title: Revoir les interfaces intégrées sans Hideout
status: todo
order: c5
created: 2026-12-09T02:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
---

Deux interfaces ont été intégrées sans planche Hideout, faute de crédits, avec les seuls composants du design system :
1. La page du Marché (`/trades`) : marché, « Proposer », « Mes offres » (task-014). Sa niche dans le Coffre, elle, a été validée dans Hideout.
2. L'avis « Ça se joue sur ordi » sur téléphone (`components/ui/DesktopOnlyNotice.vue`, task-030).

À revoir avec l'utilisateur ; si elles ne lui plaisent pas, les reprendre dans Hideout (`design/*.design`) avant de les changer.
À faire après la refonte visuelle en cours.

## Fait (10 décembre 2026)

Marché revu : un marché vide invite à proposer son premier doublon (bouton vers l'onglet « Proposer ») ; l'onglet « Proposer » trie les doublons par rang puis par nom et se filtre par rang (seuls les rangs où le joueur a des doublons). Tests du Marché et tour des pages : 65/65.

Reste : l'avis « ça se joue sur ordi » sur téléphone. À noter : pendant le chargement des lieux 3D, le panneau « Préparation des lieux » (sceau de la corniche) couvre le titre des pages ; il disparaît à la fin du chargement.
