---
id: task-001
title: Valider le rythme de Vaal or No Balls dans l'atelier
status: done
order: a0
created: 2026-12-05T14:28:21.793Z
updated: 2026-12-08T20:00:00.000Z
---

Valider avec l'utilisateur le rythme de *No Balls* dans l'atelier `/atelier-no-balls` (prototype client : `utils/noBalls.ts`, maquette `design/vaal-or-no-balls.design`). Scénario : doublon à 68 points, destruction → 43, dernier exemplaire → 18 ; premier palier à 25 h ; fermeture de l'Autel.

**État au 7 décembre 2026** : jamais confirmé explicitement par l'utilisateur. Le serveur de la jauge est fait (task-002 à task-004) avec les mêmes règles ; la validation peut se faire directement avec l'interface réelle (task-017). À fermer quand l'utilisateur a validé le rythme. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

## Point du 8 décembre 2026, avant la pause

**Validé par l'utilisateur** : le rythme de la jauge lui convient. Rien à changer.
