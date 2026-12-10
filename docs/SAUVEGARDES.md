# Les sauvegardes de la saison

## Ce qui protège les données

| Protection | Ce qu'elle couvre | Durée |
|---|---|---|
| Historique de Neon (offre gratuite) | Revenir à n'importe quel instant, depuis la console Neon (Backup & restore) | 6 heures |
| Export quotidien (`tools/backup/export.mjs`) | Toutes les tables de la saison, à l'instant de l'export | 35 jours |
| Snapshot manuel de Neon | La base entière, à prendre avant une opération risquée | Jusqu'à suppression (un seul sur l'offre gratuite) |
| Sauvegardes de l'admin (onglet Sauvegardes) | Les cartes des joueurs seulement, restaurées joueur par joueur | Les 20 dernières |

Les sauvegardes planifiées de Neon sont réservées aux offres payantes ; l'export quotidien les remplace.

## L'export quotidien

- Une tâche planifiée de Windows, « Collecteur de Dose - sauvegarde quotidienne », lance `node tools/backup/export.mjs` chaque jour à 5 h, ou dès que le PC s'allume s'il était éteint.
- Le fichier va dans `OneDrive\Sauvegardes Collecteur de Dose` (`collecteur-AAAA-MM-JJ-hh-mm-ss.json.gz`). Les fichiers de plus de 35 jours sont supprimés.
- L'export lit la production en une seule transaction en lecture seule : toutes les tables au même instant.
- Installer ou mettre à jour la tâche : `pwsh tools/backup/schedule.ps1`. La retirer : `pwsh tools/backup/schedule.ps1 -Remove`.
- Un export à la main : `node tools/backup/export.mjs`.

## Restaurer

1. Créer une branche Neon depuis `main` (console Neon, Branches), et prendre son adresse avec le rôle propriétaire.
2. `node tools/backup/restore.mjs <fichier.json.gz> <adresse de la branche>` : liste ce qui serait remis, sans rien changer.
3. Même commande avec `--confirm` : vide les tables de la saison et les remplit depuis la sauvegarde, en une transaction. Les déclencheurs sont coupés pendant la restauration et rallumés avant la fin.
4. Vérifier la branche, puis y brancher le site (Vercel) et le bot (appli), ou restaurer en production une fois sûr.

Vérifié le 10 décembre 2026 : export de la production, branche jetable abîmée (inventaires vidés, orbes faussées), restauration, puis comparaison table par table : 48 tables identiques à la sauvegarde.

## Le wipe avant l'ouverture

Vendredi, juste avant l'ouverture :
1. `node tools/backup/export.mjs` : un export de l'état de test, au cas où.
2. Un snapshot manuel de la branche `main` dans la console Neon (Backup & restore, Create snapshot).
3. `node --env-file=.env.production-db.local tools/catalog/reset-production-players.mjs` : liste ce qui sera vidé, sans rien changer.
4. Même commande avec `--confirm`. Le script garde la configuration de la saison (catalogue, réglages, répliques, contenu, admins, historique de saison, bêta-testeurs) et annule tout si le catalogue ou l'historique de saison venaient à manquer.
5. `NUXT_PUBLIC_PRELAUNCH=false` sur Vercel (production), puis déployer.
