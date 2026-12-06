---
id: task-027
title: Mettre le chantier en production
status: todo
order: a1
depends:
  - task-006
created: 2026-12-07T03:40:00.000Z
updated: 2026-12-07T03:40:00.000Z
---

**Sur feu vert explicite de l'utilisateur uniquement** (action sur la production).

1. Relire la branche `feat/autel-3d-et-temple` et la fusionner dans `main` (pull request), après `npm run test:db` et la vérification des types.
2. Appliquer les migrations 008 à 014 sur la branche Neon `main` : `npm run db:admin` avec les accès de production (d'abord `-- --dry-run`). Les rôles de production : rôle du site `COLLECTEUR_SITE_ROLE`, rôle du bot `COLLECTEUR_BOT_ROLE` (les droits sont accordés par `tools/catalog/admin-schema.mjs`). Vérifier que la chronique (colonnes `temple_id`, `source`, `no_balls_*`, `blocked_outcome`, `reprieve_id` accordées au rôle du site) et `!boosters` fonctionnent après coup.
3. Déployer le site (Vercel) et relancer le bot (application Windows) pour qu'il écoute `collector_temple`.
4. *No Balls* reste désactivé (`no_balls.enabled` = 0) jusqu'à la livraison de son interface (task-017).
5. Puis l'essai du Temple en live (task-007).

Points d'attention : la connexion de test `/auth/dev` et l'atelier `/api/sets/atelier-balance` ne répondent qu'en développement (`import.meta.dev`) ; l'Autel d'entraînement du navigateur garde ses chances codées en dur (`types/vaalOutcome.ts`), identiques aux valeurs par défaut. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).
