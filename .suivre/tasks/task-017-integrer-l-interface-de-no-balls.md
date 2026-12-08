---
id: task-017
title: Intégrer l'interface de No Balls
status: done
order: b5
depends:
  - task-002
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-08T20:00:00.000Z
---

Interface de *No Balls*. Spec : docs/VAAL_OR_NO_BALLS.md (parcours Coffre → Autel → résultat, textes, mobile). **Maquettes de référence (les plus abouties, à suivre en priorité)** : `design/sceau-vaal-bureau.design` et `design/sceau-vaal-mobile.design` (« Le sceau de l'exilé », images dans `design/sceau-vaal.assets`), sept écrans chacune :
1. le Coffre, jauge au repos : la jauge occupe la seconde ligne de la **fiche de l'exilé** (« NO BALLS II · 68/100 » sous le pseudo), les statistiques et le sceau de complétion gardent leur place ;
2. le détail au survol (au toucher sur mobile) : popover « Effet de saison · Vaal or No Balls », barre graduée 0/25/50/75/100, « Foil d'un booster T2 : 8 % → 5,6 % », « Prochain palier : Niveau III dans 7 h », explication (« La jauge monte d'un point par heure. Risque une carte à l'Autel pour en retirer 25, même si elle est détruite. ») et lien « Choisir une offrande → » ;
3. choisir la carte avec le sélecteur du jeu ;
4. avant l'orbe : la conséquence du geste, projetée dans l'emplacement du verdict sous la carte ;
5. le verdict : carte détruite, risque reconnu, baisse appliquée dans la même zone ;
6. le Coffre au niveau I ;
7. après le rituel : l'effet sur les boosters.
Exemple simulé des maquettes : 68 points, 8 orbes, 3 exemplaires foil ; une orbe et une carte perdues, −25 points.

Autres maquettes plus anciennes : `design/vaal-or-no-balls.design` (3 écrans) et `design/vaal-integration.design` ; prototype client `utils/noBalls.ts` et `/atelier-no-balls`.

**Données disponibles (serveur fait, task-002 à task-004)** :
- `GET /api/sets/no-balls` → `enabled`, `started`, `points`, `level` (0 à 3), `multiplier` (part de foil conservée), `open` (Autel ouvert), `nextThreshold`, `hoursToNext`, `vaalDebit`, `peak` ;
- `POST /api/sets/corrupt` → `noBalls {before, after}` : la baisse réellement appliquée, `null` si la jauge ne s'applique pas ;
- seuils, multiplicateurs, débit et délais des piques dans Équilibrage → No Balls ; **la jauge est désactivée par défaut** (`no_balls.enabled` = 0). Pour tester, l'activer dans l'admin.

**À faire** :
1. Partir de `sceau-vaal-bureau/mobile.design` ; les revoir avec l'utilisateur dans Hideout si besoin (le sceau peut profiter de la 3D de l'Autel : à décider ensemble).
2. Coffre (`pages/collection.vue`, fiche de l'exilé) : ligne de jauge et popover de détail (« No Balls II · 68/100 · Niveau III dans 7 h », « Maximum atteint », règle expliquée avant le démarrage).
3. Autel réel (`components/altar/SeasonAltar.vue` / `LegacyAltar.vue`) : bandeau près de la confirmation (« 68 → 43 · No Balls II → I »), en démo « votre jauge ne change pas ».
4. Résultat : baisse réellement appliquée, y compris après une destruction ; ne pas promettre −25 à zéro.
5. Lisible sans couleur ni animation ; mobile en une colonne. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**Intégré le 7 décembre 2026, en attente du test de l'utilisateur.** Choix validés avec lui :
- niveau 0 « Aucun malus » ;
- jauge pas démarrée : « En attente », la règle expliquée, sans compte à rebours ;
- Autel fermé : « En pause », jauge grisée, aucun malus sur les boosters (le serveur le faisait déjà) ;
- jauge pleine : « Maximum atteint », avec une réplique moqueuse tirée au hasard (`fullGaugeLines` dans `utils/noBalls.ts`) ;
- rien du tout si la jauge est désactivée ;
- une baisse partielle est affichée telle quelle (« 12 → 0 ») ;
- sans orbe : « tape !vaals » ;
- bouclier ou garde : même bandeau ;
- la fiche « après le rituel » ne s'affiche que dans la même visite ;
- rien pour le streamer au Temple ;
- sur mobile, la fiche passe en plein écran sous un voile.

Fichiers : `components/noBalls/*`, `composables/useNoBalls.ts`, `utils/noBalls.ts`, `types/noBalls.ts`, emplacement `altar-note` et événement `corrupted` de `LegacyAltar.vue`, `SeasonAltar.vue`, `pages/collection.vue`. `no_balls_status` renvoie aussi `pointsPerHour`, `thresholds`, `multipliers` et `boosterFoil`.

Base de dev : jauge activée. `joueur_test_1` à 68 points, `joueur_test_2` à 100, `joueur_test_3` pas démarré.

Corrigé au passage : l'Autel solo n'affichait plus les orbes depuis l'adaptation au Temple. La prop booléenne `season-orbs`, absente, valait `false`. Elle est remplacée par `season-hide-orbs`.

## Point du 8 décembre 2026, avant la pause

**Terminé.** L'interface est intégrée depuis le 7 décembre et l'utilisateur l'a validée en jeu (fiche du Coffre, popover, bandeau de l'Autel, niveau maximum). Le rythme est validé aussi (task-001).

Il ne reste qu'un geste, à la mise en production : activer la jauge dans l'admin (Équilibrage › No Balls, `no_balls.enabled` = 1). En production elle est désactivée par défaut.
