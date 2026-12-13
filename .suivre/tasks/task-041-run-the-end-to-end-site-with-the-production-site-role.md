---
id: task-041
title: Run the end-to-end site with the production site role
status: backlog
order: b12
created: 2026-12-13T19:19:57.271Z
updated: 2026-12-13T19:19:57.271Z
---

The end-to-end site connects with more rights than the site's role in production, so a missing grant passes every test and fails in production: after #58, every stele returned 500 (collector.players.login_observed_at was not granted; fixed in #59). The e2e build should use a role provisioned like production's (tools/catalog/admin-schema.mjs grants only), so a query the site cannot run fails in the tests.
