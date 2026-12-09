---
id: task-030
title: Nouvelle barre, Coffre sans Registre et Guide
status: done
order: a4
created: 2026-12-07T23:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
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

## Point du 8 décembre 2026, en soirée

**Proposition dans Hideout, non intégrée** : le tiroir de « Jouer » sur téléphone (`design/tiroir-jouer.design`, atelier `/atelier-tiroir`).
Le tiroir actuel n'a ni les plaques du retable validé, ni la ligne de chaque lieu, ni le Marché.
A, une niche du vrai retable par écran, qu'on fait glisser ; B, une ligne par lieu, arche à gauche et plaque à droite (préférée).

**Reste à faire** : choisir A ou B, puis l'intégrer dans `components/nav/AppTabbar.vue`.

## Fin de soirée du 8 décembre 2026

**Décision de l'utilisateur : sur téléphone, on consulte, on ne joue pas.**
Sur téléphone et tablette, seuls le Coffre, le Guide et le Classement sont ouverts ; l'Autel, le Temple, le Labyrinthe et le Marché se jouent sur ordinateur.
- `composables/useHandheld.ts` : le serveur décide d'après l'user agent (aucune scène 3D construite, pas d'écart d'hydratation) ; le navigateur affine avec la règle de la barre (moins de 1024 px) et les écrans tactiles sans souris.
- Les pages de jeu déclarent `definePageMeta({ desktopOnly: true })` ; `app.vue` ne les monte pas et montre `components/ui/DesktopOnlyNotice.vue` (textes `nav.desktopOnly`).
- La barre du bas n'a plus que trois onglets (Coffre, Classement, Guide) ; le tiroir de « Jouer » est retiré. La barre du haut ne prépare plus les scènes 3D sur ces appareils.
- La proposition du tiroir (`design/tiroir-jouer.design`) est abandonnée et supprimée.
- Conséquence voulue : sur ordinateur, une fenêtre de moins de 1024 px de large voit aussi l'avis.

**À revoir avec l'utilisateur** : l'avis n'est pas passé par Hideout (composants du design system seulement).

## Clôture du 9 décembre 2026

Fait. La revue de l'avis « Ça se joue sur ordi » avec l'utilisateur continue dans task-032.
