---
id: task-020
title: Construire le Karui Guardian
status: doing
order: b8
depends:
  - task-018
  - task-008
created: 2026-12-06T18:00:00.000Z
updated: 2026-12-07T09:00:00.000Z
---

Karui Guardian. Spec : docs/ASCENDANCES.md.

**Serveur fait le 7 décembre 2026** (`db/neon/013_ascendancies.sql`, tests `tools/db/ascendancies.test.mjs`, `tools/db/karui-events.test.mjs`) :
- bouclier à 10 orbes (`karui_buy_shield`), un seul actif, sans expiration, réservé au Karui ;
- à l'Autel : une destruction ou une perte de brillance devient « rien », le bouclier est consommé ; l'issue bloquée est gardée (`corruptions.blocked_outcome`) et renvoyée par `/api/sets/corrupt` sous `shielded` ; les issues positives et la transformation passent ;
- dans le chat : `threatenedCards` (`twitch-bot/season-event-store.mjs`) détecte une carte perdue pour de bon, une foil ternie ou une orbe perdue ; `karui_absorb` consomme le bouclier, retire l'effet et le bot annonce une réplique des ancêtres (`collector.ascendancy_lines`, kind `karui_shield`, variable `{username}`). Un échange de carte (swap) ou une nouvelle foil n'est pas une menace ;
- aucun effet au Temple (décision de l'utilisateur) ; bouclier perdu sans remboursement en changeant d'ascendance.

**API** : `POST /api/sets/ascendancies {action: 'shield', requestId}` ; état du bouclier dans `GET /api/sets/ascendancies` (`shield`, `shieldCost`).

**Reste** :
1. Interface à spécifier dans Hideout : achat et état du bouclier (près de l'Autel), message quand le bouclier se brise (`shielded` dans la réponse de la Vaal), réplique affichée sur le site.
2. Édition des répliques dans l'admin (table `ascendancy_lines`).
3. Animation 3D du bouclier sur l'Autel : task-024.
4. Vérifier sur le vrai chat lors de l'activation. Contexte technique complet : docs/CHANTIER_TECHNIQUE.md. Méthode : l'interface se spécifie d'abord avec l'utilisateur dans Hideout (`design/*.design`, CLI `node C:/Users/kbarf/AppData/Local/Programs/Hideout/resources/cli.cjs`), puis s'intègre ; les animations 3D viennent à la fin (task-024).

**Avancement (2026-12-07)** : le pouvoir est jouable en plein écran derrière sa porte (`components/ascendancy/AscendancyPower.vue`). L'objet 3D se clique, et le bandeau d'action et les registres latéraux utilisent le design system. Pour le Karui, l'Explorer et le Priest, l'effet est aussi affiché sous l'Autel réel (`AscendancyAltarNote.vue`) : bouclier tenu, sceau brisé, sursis avec rachat. Reste : la validation par l'utilisateur.
