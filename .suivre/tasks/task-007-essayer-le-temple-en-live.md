---
id: task-007
title: Essayer le Temple en live
status: todo
order: a5
depends:
  - task-006
  - task-027
created: 2026-12-06T00:10:07.000Z
updated: 2026-12-07T03:40:00.000Z
---

Premier essai du Temple en stream, une fois en production (task-027). Mesurer : nombre de participants, lisibilité de la salle à l'écran du streamer, délai de rafraîchissement (1,5 s), annonces du bot (lien à l'ouverture, verdict, annulation : `twitch-bot/season-temple.mjs`, URL du site par `SEASON_SITE_URL`, par défaut https://le-collecteur-de-dose.vercel.app).

**Déjà validé en local par l'utilisateur le 7 décembre 2026** : salle sur le vrai Autel (même panneau d'offrande, même vol de carte, orbe glissée par le streamer une fois les portes fermées, verdict joué sur la carte de chaque joueur), plusieurs comptes dans des onglets côte à côte (`/auth/dev`). Le bot n'a été vérifié qu'avec un client d'écoute sur la base de dev, pas sur le vrai chat.

Points à observer : un onglet en arrière-plan se met en veille et rattrape l'état en une à deux secondes au retour ; si le bot n'est pas lancé à l'ouverture, le streamer peut copier le lien depuis la salle. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**Déroulé du premier live (prêt le 7 décembre 2026, une fois task-027 faite).**
1. Sur le site, connecté en streamer : `/temple`, pousser trois fois la porte. La session s'ouvre, la porte s'ouvre, on entre dans la salle ; le bot poste le lien dans le chat.
2. Les viewers cliquent le lien, se connectent avec Twitch, poussent la porte et posent une carte : leurs petits Autels apparaissent un à un autour du vôtre.
3. Choisir sa carte dans la colonne de gauche. Quand il y a assez de monde : « Fermer les portes » ; les orbes s'éveillent.
4. Glisser une orbe sur sa carte : le verdict se joue sur l'Autel et se propage à chaque satellite ; le bot annonce le verdict.
5. En cas de souci avant le sacrifice : « Annuler » rend toutes les cartes, rien n'est dépensé.
À observer : nombre de participants, lisibilité à l'écran du stream, fluidité (surtout avec `NUXT_PUBLIC_ALTAR_3D`), délai de rafraîchissement (1,5 s), annonces du bot.
