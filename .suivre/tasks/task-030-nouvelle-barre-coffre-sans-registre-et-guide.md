---
id: task-030
title: Nouvelle barre, Coffre sans Registre et Guide
status: done
order: a4
created: 2026-12-07T23:00:00.000Z
updated: 2026-12-07T23:00:00.000Z
---

La navigation du site, refaite à partir de la troisième proposition validée dans Hideout (`design/navigation.design`).

## Fait (7 décembre 2026)

- **La barre du haut** (`components/nav/AppNav.vue`) :
  - quatre entrées en lettres d'or sur la corniche : Mon Coffre, Jouer, Classement, Guide ;
  - l'entrée en cours allume ses arcades dans la corniche ;
  - « Jouer » descend un triptyque de vitraux, chacun avec son illustration dessinée à la main (`components/nav/art/`) : l'Autel avec les orbes du joueur, le Temple (porte entrouverte et point rouge quand une session est ouverte), le Labyrinthe avec l'ascendance portée allumée ;
  - à droite, les orbes et les cartes du joueur, et son emblème qui ouvre le compte (stats, Mon Coffre, Mon ascendance, Administration, déconnexion).
  - Les données viennent de `GET /api/sets/nav`.
- **Le téléphone** (`components/nav/AppTabbar.vue`) : quatre onglets sous le pouce ; « Jouer » ouvre un tiroir avec les trois vitraux.
- **Le Coffre sans Registre** : l'interrupteur « Afficher les cartes manquantes » met les cartes manquantes à leur place, en emplacements vides (rang et type d'objet, pas de nom ni d'image). Un clic donne l'indice, le texte d'ambiance de la carte (`components/card/MissingCardSlot.vue`). La page Registre est supprimée ; `/catalogue` mène au Coffre.
- **Le Guide** remplace « À propos » (`/guide`, `/about` y mène) :
  - wiki avec sommaire latéral par sections, recherche, plan de page, pages précédente et suivante ;
  - la Cave (Twitch, deux chaînes YouTube, livret d'origine) ;
  - le Collecteur dans sa niche et la citation d'Izaro.
  - Les articles s'écrivent bloc par bloc dans `i18n/locales/fr/guide.json` (`docs/TEXTES.md`).
  - **Aucun taux** : les chances restent secrètes, seuls les admins les voient. Le guide ne dévoile pas non plus le nom ni le pouvoir des ascendances, qui se découvrent au Labyrinthe.
- **Les tests** : `navigation.spec.ts`, et `collection.spec.ts` réécrit. 91 tests de bout en bout et 79 tests unitaires passent.
