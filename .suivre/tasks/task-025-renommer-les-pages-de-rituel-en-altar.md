---
id: task-025
title: Renommer les pages de rituel en /altar/<id>
status: done
order: a0
created: 2026-12-06T19:30:00.000Z
updated: 2026-12-06T19:30:00.000Z
---

Les noms techniques sont en anglais. pages/rituel/[id].vue devient pages/altar/[id].vue (et pages/altar.vue devient pages/altar/index.vue). La chronique pointe vers /altar/<id>, et les anciens liens /rituel/** sont redirigés en 301 par routeRules dans nuxt.config.ts.
