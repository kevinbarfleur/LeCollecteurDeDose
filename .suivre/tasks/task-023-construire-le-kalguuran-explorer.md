---
id: task-023
title: Construire le Kalguuran Explorer
status: backlog
order: c3
depends:
  - task-018
  - task-014
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T03:40:00.000Z
---

Kalguuran Explorer : runes et livre de recettes. Spec : docs/ASCENDANCES.md.

**Bloqué tant que le contenu n'est pas défini avec l'utilisateur** : catalogue des runes, prix et composition des paquets, recettes (protéger une carte de la destruction, la dupliquer (la plus chère), événement positif garanti, événement aléatoire) et leur coût en runes.

Ensuite : tables des runes et de leur inventaire, achat de paquets (les orbes dépensées hors de l'Autel ne font pas baisser la jauge *No Balls* : voulu), recettes appliquées via la brique 1 (`apply_outcome`) et la corruption (`corrupt_card`, à l'endroit des passifs), aucun effet au Temple, tests, API, interface. Le livre de runes est une scène 3D à concevoir dans Hideout (task-024). L'exploit (3 partenaires d'échange) est déjà compté (`trade_partners`). @@CONTEXT@@
