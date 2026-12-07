---
id: task-026
title: Rendre les répliques du Temple modifiables dans l'admin
status: done
order: a6
depends:
  - task-006
created: 2026-12-06T23:30:00.000Z
updated: 2026-12-07T12:00:00.000Z
---

Rendre les répliques du bot modifiables dans l'admin : annonces du Temple (ouverture, verdict par issue, annulation ; variantes par défaut dans `twitch-bot/season-temple.mjs`) et répliques des ancêtres du Karui (table `collector.ascendancy_lines`, kind `karui_shield`, variable `{username}`). S'inspirer des messages d'événements (`collector.admin_event_messages`, `twitch-bot/season-event-messages.mjs`, vue admin Événements Twitch) sans faire apparaître le Temple comme un événement déclenchable. Interface admin à valider avec l'utilisateur. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**Fait le 7 décembre 2026.** Vue admin « Répliques du bot » (`components/admin/SeasonLines.vue`) : annonces du Temple (ouverture, verdict par issue, annulation), variantes personnalisées ou répliques par défaut, lien de la session toujours présent (scénario `temple` de `collector.admin_event_messages`) ; répliques des ancêtres du Karui et des runes de l'Explorer (`collector.admin_set_ascendancy_lines`, migration 017, tracé, jamais vide). Le bot lit les variantes à chaque annonce. Tests : `tools/db/bot-lines.test.mjs`.
