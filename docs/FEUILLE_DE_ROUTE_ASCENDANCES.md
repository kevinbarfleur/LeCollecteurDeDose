# Feuille de route · Temple, No Balls, ascendances et échanges

**Décidé le 6 décembre 2026.** On construit d'abord toute la base : le serveur, les données, les réglages, puis les interfaces sans 3D, maquettées dans Hideout avant d'être intégrées. Les animations 3D viennent **à la fin**, une fois que tout fonctionne. Specs : `docs/TEMPLE.md`, `docs/VAAL_OR_NO_BALLS.md`, `docs/ASCENDANCES.md`, `docs/ECHANGES.md`. Notes techniques : `docs/SOCLE_LIVE.md`.

| # | Étape | Contenu | Suivi |
|---|---|---|---|
| 1 | Application d'une issue | Séparer le tirage de l'application dans `corrupt_card`, avec un point d'accroche pour les modificateurs. L'Autel solo ne change pas. | task-008 |
| 2 | Réglages de jeu | Table de réglages bornés et tracés ; vue **Réglages** dans l'admin, maquettée dans Hideout. | task-016 |
| 3 | Séquestre | Quantité réservée par joueur, carte et finition, respectée par l'Autel, les événements et les échanges. | task-010 |
| 4 | Le Temple : serveur | Sessions `/temple/<id>`, poses gratuites sous séquestre, portes, sacrifice du streamer, issue transposée sans aucune protection, archives. | task-005 |
| 5 | Le Temple : pages et pilotage | Salle en direct (cartes posées en temps réel, inspection), archives et liste des sessions, commandes admin, lien et verdict postés par le bot. Maquettes Hideout, puis intégration 2D. | task-006 |
| 6 | Le Temple : premier live | Essai en stream, ajustements. | task-007 |
| 7 | *No Balls* côté serveur | Jauge par joueur et par saison, débit dans la transaction du rituel, fermeture de l'Autel. | task-002 |
| 8 | *No Balls* : malus et chat | Finition des boosters et Einhar ; `!boosters` et les piques. | task-003, task-004 |
| 9 | *No Balls* : interface | Sceau et barre des niveaux dans le Coffre, bandeau à l'Autel, résultat. La maquette Hideout existe déjà. | task-017 |
| 10 | Socle des ascendances | Ascendance par joueur et saison, déblocages enregistrés, choix gratuit, changement à 50 orbes, compteur d'exploits. | task-018 |
| 11 | Page des ascendances | Quatre sections anonymes, indices, progression, choix et changement. Maquette Hideout, puis intégration 2D. | task-019 |
| 12 | Karui Guardian | Bouclier côté serveur (Autel et événements du chat), répliques dans l'admin, interface 2D. | task-020 |
| 13 | Vaal Priest | +5 orbes par jour, sursis, rachat et revaal, interface 2D. | task-021 |
| 14 | Marketplace | Offres, échange atomique, expiration, interface 2D. | task-014 |
| 15 | Perandus Gambler | Table de gains réglable avec garde-fou sur l'espérance, logique serveur, interface provisoire. | task-022 |
| 16 | Kalguuran Explorer | Runes, paquets, livre de recettes, logique serveur, interface provisoire. | task-023 |
| 17 | Animations 3D | Rituel du Temple, bouclier Karui et rachat du Priest sur l'Autel 3D ; machine Perandus et livre de runes en nouvelles scènes ; passage de la 3D en production avec repli 2D. | task-024 |

## État au 7 décembre 2026

- **Fait, serveur et interface :** étapes 1 à 5 (application d'issue, Équilibrage, séquestre, Temple). Le Temple attend son essai en live (étape 6), donc la mise en production.
- **Fait côté serveur, interface à spécifier ensemble dans Hideout :** *No Balls* (7, 8), socle des ascendances (10), Karui (12), Priest (13), marketplace (14). Chaque fonctionnalité a son API et ses tests SQL.
- **À spécifier avant de coder :** le contenu du Perandus Gambler (15) et du Kalguuran Explorer (16).
- **À la fin :** les animations 3D (17).

## Conventions

- **Noms techniques en anglais :** routes, tables, fonctions, fichiers, identifiants. Le texte vu par les joueurs et les specs restent en français. Exemples : `/temple/<id>`, `/altar/<id>` (ancien `/rituel/<id>`, redirigé), `collector.temples`, `collector.game_settings`.
- **Chaque chiffre de jeu vit dans `collector.game_settings`**, jamais en dur, et se règle dans la vue **Réglages** de l'admin.
- **Chaque migration est un nouveau fichier** `db/neon/0NN_*.sql`, rejouable sans effet de bord (`IF NOT EXISTS`, `CREATE OR REPLACE`), ajouté à `tools/catalog/admin-schema.mjs`.
- **Le SQL se teste en local** sur un vrai Postgres embarqué (PGlite) : `npm run test:db`. Aucune base distante n'est nécessaire.
- **Les interfaces 2D se maquettent dans Hideout** (`design/*.design`) avant d'être intégrées.

**Hors de ce chantier :** le Sacrifice en live (task-009, task-011, task-012). Il réutilisera l'étape 1.
