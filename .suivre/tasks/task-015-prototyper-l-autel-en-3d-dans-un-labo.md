---
id: task-015
title: Prototyper l'Autel en 3D dans un labo
status: done
order: a1
created: 2026-12-06T12:00:00.000Z
updated: 2026-12-06T18:00:00.000Z
---

Refaire l'Autel existant en 3D, sans changer son design. Le sceau 3D (components/altar/AltarVaalSeal3D.vue, utils/altar3d/seal3d.ts) est construit à partir du SVG du sceau 2D : même plaque, mêmes gravures, mêmes fragments, avec une épaisseur, une empreinte creusée, des sceaux en relief et une vraie lumière. Mêmes props que AltarVaalSeal : remplaçable tel quel. Labo : /atelier-autel-3d. Depuis le 8 décembre 2026, le sceau 3D est le seul rendu de l'Autel de saison (accueil, Autel, Temple, rediffusions, test de l'admin) ; le SVG du sceau 2D reste la source dessinée de la pierre 3D et le repli sans WebGL. Pas de pixelisation pour l'instant. Ensuite : passer la carte en 3D pour mieux contrôler les animations d'issue.

Itération 2 : caméra inclinée de 8° avec parallaxe à la souris, carte HTML projetée sur le fond de l'empreinte, dalle épaissie, relief généré par le code (utils/altar3d/stoneMaps.ts : gravures creusées, bord usé, occlusion, bronze), biseau de l'empreinte, cœur lumineux sous la pierre, synthèse en éclats gros et petits (utils/altar3d/shatter.ts). À valider sur un vrai GPU : rendu, performance, alignement de la carte posée.

Itération 3 : le dessus de la pierre est un vrai relief déplacé (bord arrondi, gravures, biseau de l'empreinte, sceaux taillés), éclairage rasant depuis le haut à gauche. Lumières avec source visible : sceaux et carte pour la corruption, feu sous la dalle vu par les fissures, nuage électrostatique pour la synthèse (arcs, lumière du nuage, gros blocs, éclats de surface, poussière en champ d'astéroïdes).
