---
id: task-026
title: Rendre les répliques du Temple modifiables dans l'admin
status: backlog
order: a6
depends:
  - task-006
created: 2026-12-06T23:30:00.000Z
updated: 2026-12-07T03:40:00.000Z
---

Rendre les répliques du bot modifiables dans l'admin : annonces du Temple (ouverture, verdict par issue, annulation ; variantes par défaut dans `twitch-bot/season-temple.mjs`) et répliques des ancêtres du Karui (table `collector.ascendancy_lines`, kind `karui_shield`, variable `{username}`). S'inspirer des messages d'événements (`collector.admin_event_messages`, `twitch-bot/season-event-messages.mjs`, vue admin Événements Twitch) sans faire apparaître le Temple comme un événement déclenchable. Interface admin à valider avec l'utilisateur. @@CONTEXT@@
