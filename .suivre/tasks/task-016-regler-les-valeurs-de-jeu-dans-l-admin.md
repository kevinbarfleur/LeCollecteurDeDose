---
id: task-016
title: Régler les valeurs de jeu dans l'admin
status: done
order: a1
depends:
  - task-008
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-06T21:50:00.000Z
---

Rendre chaque chiffre de jeu réglable depuis l'admin. Spec : docs/ASCENDANCES.md, section Réglages.

**Livrable**
- Table `collector.game_settings` : clé, section, valeur, bornes, auteur et date de la dernière modification.
- Lecture par les fonctions SQL dans la transaction en cours, via une fonction `collector.setting(key)`.
- Modification par une fonction admin qui refuse une valeur hors bornes et trace l'ancienne et la nouvelle valeur dans `collector.admin_audit`.
- Premiers réglages : les chances de l'Autel (table normale, table foil, bonus Atlas), puis ceux des fonctionnalités à mesure qu'elles arrivent (Temple, No Balls, ascendances, échanges).
- Vue **Réglages** dans l'admin, par sections, maquettée dans Hideout, avec les valeurs par défaut et un retour à la valeur par défaut.

**Recette**
- Une valeur hors bornes est refusée, rien n'est écrit.
- Changer une chance de l'Autel modifie les tirages suivants, jamais une corruption déjà enregistrée.
- Chaque modification apparaît dans le journal admin.
- Les chances d'une table totalisent toujours 100 %.

**Fait le 6 décembre 2026**
- Migration `db/neon/009_game_settings.sql` : table, `collector.setting`, `collector.admin_set_game_settings` (lot de valeurs, bornes, totaux à 100, bonus Atlas ≤ « rien », audit), chances de l'Autel lues en base (tirages identiques avec les valeurs par défaut, vérifié sur 720 cas).
- API : `GET /api/sets/admin?view=balance`, action `game_settings` (`server/utils/gameSettings.ts`).
- Vue **Équilibrage** dans l'admin (groupe Saison) : `components/admin/SeasonBalance.vue`. Maquette : `design/administration-equilibrage.design`.
- Atelier local sur le vrai SQL (PGlite) : `/atelier-equilibrage`. Tests : `npm run test:db`.
- À déployer : `npm run db:admin` applique 008 et 009 sur Neon.
