---
id: task-010
title: Mettre les cartes sous séquestre
status: done
order: a2
created: 2026-12-06T12:00:00.000Z
updated: 2026-12-06T22:10:00.000Z
---

Une carte réservée ne peut être ni vaalée, ni échangée, ni perdue par un événement. Prérequis du Temple et des échanges. Voir docs/SOCLE_LIVE.md, brique 3.

**Livrable**
- Table `collector.escrow` : une réservation par (joueur, carte, finition, détenteur), le détenteur étant une session du Temple ou une offre d'échange.
- Quantité disponible = quantité possédée − quantité réservée, respectée par `corrupt_card`, les événements du chat (`twitch-bot/season-event-store.mjs`, `season-scenarios.mjs`) et les opérations admin qui retirent des cartes.
- Le Coffre affiche les cartes réservées comme telles.

**Recette**
- Un joueur qui a 1 exemplaire réservé ne peut pas le vaaler ; avec 2 exemplaires dont 1 réservé, il peut vaaler l'autre.
- Un événement du chat ne retire jamais une carte réservée.
- Libérer une réservation rend la carte disponible tout de suite.

**Fait le 6 décembre 2026** (`db/neon/010_escrow.sql`, tests `tools/db/escrow.test.mjs`). Choix d'implémentation : la carte mise de côté **quitte l'inventaire** pour `collector.escrow` (au lieu d'une quantité soustraite partout) : l'Autel, les événements du chat et les échanges ne peuvent donc jamais l'atteindre, sans aucune modification de leur code. `escrow_take` / `escrow_release`. La vue `collector.owned_cards` compte toutes les copies possédées avec leur part réservée : Coffre (`/api/sets/catalog`, champs `reservedNormal` / `reservedFoil`), classement, `!stats`, recherche admin. L'Autel de saison exclut les copies réservées. Limite connue : une sauvegarde admin ne contient pas les cartes en séquestre au moment où elle est prise (une restauration n'enlève jamais rien).
