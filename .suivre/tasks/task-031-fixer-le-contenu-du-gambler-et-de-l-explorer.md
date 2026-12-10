---
id: task-031
title: Fixer le contenu du Gambler et de l'Explorer
status: done
order: c4
created: 2026-12-09T02:00:00.000Z
updated: 2026-12-09T02:00:00.000Z
---

Le moteur est fait et modulable (task-022, task-023) ; le contenu de départ est un brouillon assumé.
Avec l'utilisateur, directement dans l'admin :
1. Perandus Gambler : la table de la roue (Équilibrage › Perandus Gambler).
2. Kalguuran Explorer : les runes, les recettes, les paquets (Équilibrage › Kalguuran Explorer).

Aucun développement n'est prévu : l'admin vérifie déjà chaque ligne et refuse une machine qui paie la mise ou plus.

## Fait (10 décembre 2026)

Contenu de l'ouverture décidé avec l'utilisateur et appliqué en dev puis en production par `tools/catalog/content-season2-launch.mjs` (fonctions de l'admin, contrôles compris) :
- runes aux noms de Path of Exile 2 : pierre, fer, vision, renaissance, Héritage d'Aldur ;
- 9 recettes (Sceau de pierre, Forge de Kalguur, Polissage runique, Renaissance, Abondance, Bénédiction, Tempête, Fonte des runes, Pacte d'Aldur) : le fer sert à six recettes ;
- Gambler : retour moyen 4,16 orbes pour une mise de 5 (contre environ 1,5), pertes au-delà de la mise dans 14 % des parties (contre 31 %) ;
- Bénédiction et Tempête revues à la hausse.

Une sixième rune est gardée en réserve pour le milieu de saison.
