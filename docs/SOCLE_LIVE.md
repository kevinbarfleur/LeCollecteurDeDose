# Socle commun des fonctionnalités live · réflexions techniques

**Statut : notes de conception, rien n'est développé.** Ce document rassemble les décisions techniques communes à *Vaal or No Balls*, à l'Autel collectif, au Sacrifice en live, aux ascendances et aux échanges. Le but : construire chaque brique une seule fois, puis livrer les fonctionnalités l'une après l'autre. Suivi : `doc-005`, `task-008` à `task-015`.

## Les specs concernées

| Fonctionnalité | Document | Statut |
|---|---|---|
| Vaal or No Balls (jauge) | `docs/VAAL_OR_NO_BALLS.md` | prototype dans l'atelier |
| Le Temple (ex-Autel collectif) | `docs/TEMPLE.md` | refondu, étapes 4 à 6 de la feuille de route |
| Sacrifice en live | `docs/SACRIFICE_EN_LIVE.md` | brouillon |
| Ascendances et échanges | `docs/ASCENDANCES.md`, `docs/ECHANGES.md` | validées, ordre dans `docs/FEUILLE_DE_ROUTE_ASCENDANCES.md` |

## Les briques partagées

### 1. Application d'une issue à une carte

Extraire de `collector.corrupt_card` (`db/neon/002_season_altar.sql`) la partie qui applique une issue à l'inventaire : foil, destruction, transformation, duplication, synthèse, perte de brillance. Le tirage reste à part.

Tout passe ensuite par elle : l'Autel solo, l'Autel collectif (un tirage, N applications), le Sacrifice en live. C'est aussi là que vivent les modificateurs d'ascendance, pour qu'aucun chemin ne les contourne :

- **Karui** : si un bouclier est actif et que l'issue est négative (détruite, perd sa brillance ; transformée à confirmer), l'issue devient « rien » et le bouclier est consommé. Les issues positives ne changent pas.
- **Priest** : une destruction laisse une fenêtre de sauvetage (5 orbes, puis re-vaal immédiat pour 1 orbe). À modéliser comme un état « en sursis » sur la corruption, pas comme une carte retirée puis recréée.
- **Explorer** : une recette active (protection, duplication garantie) court-circuite le tirage ou l'issue.

Chaque application écrit une ligne dans `collector.corruptions`, avec un identifiant de requête dérivé quand elle vient d'une manche. La chronique, le classement, la jauge *No Balls* et les exploits d'ascendance la comptent comme une vraie corruption.

### 2. Moteur de manche

Une fenêtre ouverte par l'admin, fermée par l'heure de la base (`closes_at`), des participations, une résolution idempotente déclenchable par le bot, la scène OBS ou l'admin. Il sert à l'Autel collectif d'abord. Les idées encore en réserve (Enchère maudite, Siège de Sirus) le réutiliseraient.

### 3. Mise sous séquestre

Une carte réservée ne peut être ni vaalée, ni échangée, ni perdue par un événement. Deux usages : la pose de l'Autel collectif (option, si on choisit de bloquer à la pose plutôt que de revérifier à la fermeture) et l'offre d'échange (obligatoire : la carte attend 7 jours au plus). À implémenter une fois, comme une quantité réservée par (joueur, carte, finition), que l'Autel, les événements et `!autel` respectent.

### 4. Scène OBS

Une page du site sur fond transparent, ajoutée une fois comme source navigateur. Elle affiche l'état de la fonctionnalité live en cours : manche ouverte, révélation, verdict, sacrifice, prédiction. La scène est filmée dans le stream, donc visible dans les clips et les rediffusions, contrairement à une extension. Le futur rendu 3D de l'Autel (labo `pages/atelier-autel-3d.vue`) pourra servir ici.

### 5. Pilotage admin → bot

Même chemin que les événements manuels : l'admin écrit côté serveur, puis `pg_notify` (comme `collector_manual_event`). Le bot écoute avec `LISTEN` (`twitch-bot/season-bot-instance.mjs`) et annonce. Les commandes de chat (`!autel`, `!mise`) passent par le reçu de message existant (`collector.chat_command_receipts`).

### 6. Rôle streamer et jeton Twitch

Nouveau rôle, distinct d'admin (`collector.season_admin_accounts` ne connaît qu'un rôle). Le streamer autorise une fois `channel:manage:predictions`. Le serveur garde un jeton chiffré, révocable, rafraîchi. Sert au Sacrifice en live et à la prédiction optionnelle de l'Autel collectif. Une seule prédiction à la fois sur la chaîne : un verrou côté serveur arbitre entre les deux.

### 7. Compteur d'exploits

Les déblocages d'ascendance comptent des faits déjà enregistrés : corruptions (`collector.corruptions`), foils posées à l'Autel, heures sans Autel (jauge *No Balls*), échanges conclus avec des partenaires distincts. Préférer des requêtes ou une vue sur ces tables à des compteurs dupliqués, pour qu'un exploit ne puisse pas diverger de l'historique. Le seuil de 20 % de registre reprend le calcul de `pages/collection.vue`.

## Points de contact entre fonctionnalités

- **No Balls et ascendances.** Le Karui se débloque à *No Balls II* : la jauge doit exister avant. L'Explorer dépense ses orbes hors de l'Autel : sa jauge monte plus vite, c'est voulu.
- **No Balls et paris.** Miser des orbes au Sacrifice ne compte pas comme vaaler.
- **Temple et ascendances.** Tranché : aucun passif ne joue au Temple, ni pour les participants ni pour le streamer. L'application d'issue doit donc accepter un mode « sans modificateur ».
- **Événements du chat et Karui.** Le moteur d'événements (`twitch-bot/season-scenarios.mjs`) choisit ses cibles puis applique. Le bouclier s'insère à l'application : l'effet négatif est remplacé par une annonce (« Les ancêtres Karui ont dit non ») et le bouclier est consommé. Scénarios négatifs concernés : `heist_tax`, `trade_scam`, `chris_wilson`, `sirus` et les groupes destructeurs (`melee_funeral`, `steelmage_rip`, `vaal_roulette`…).
- **Échanges et séquestre.** Une carte en offre est invisible pour l'Autel, `!autel` et les événements.
- **Échanges et Explorer.** L'exploit compte des partenaires distincts, pour freiner les comptes secondaires.

## Extension Twitch : ce qu'on sait

- Elle n'est justifiée que pour choisir une carte, faire des choix secrets simultanés ou identifier le spectateur. Le reste passe par le chat, les prédictions et la scène OBS.
- En test local ou hébergé, seuls les comptes de test autorisés la voient. Pour les spectateurs, il faut la revue Twitch : URL de politique de confidentialité, conditions d'utilisation, logo, visuels et guide pour l'examinateur.
- Interdit : jeux d'argent avec des Bits. Autorisé : butin aléatoire sans valeur monétaire.
- Les clips et rediffusions ne capturent pas l'extension : la scène OBS reste nécessaire.

## Ordre de livraison

Décidé le 6 décembre 2026 : *No Balls*, les ascendances et les échanges passent d'abord, dans l'ordre de `docs/FEUILLE_DE_ROUTE_ASCENDANCES.md`. On fait toute la base et les interfaces 2D, puis les animations 3D à la fin. Les fonctionnalités live (Autel collectif, Sacrifice en live) suivent et réutiliseront la brique 1.
