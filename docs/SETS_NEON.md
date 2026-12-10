# Sets de cartes et environnement Neon

Au 29 novembre 2026, la branche de développement Neon `dev-card-sets` du projet `le-collecteur-de-dose` contient le schéma `collector`. Le set actif est `poe2`. Le bot local gère le nouveau lot quotidien de boosters en points de chaîne. autel les’autel, les classements, les anciennes récompenses et l’administration.

## Données et illustrations

| Ensemble | Cartes | Origine |
| --- | ---: | --- |
| Path of Exile | 500 | Sélection historique du jeu. Identifiants, tiers, poids et corrections éditoriales conservés. |
| Path of Exile 2 | 432 | Entrées uniques de l’index public consulté le 29 novembre. |
| Communauté | 6 | Cartes administrateur disponibles dans tous les sets, avec leur identité historique. |

Les deux index sont des sources d’import. Une consultation du catalogue charge le descriptif livré avec l’application et les images depuis son propre domaine. L’API lit les identifiants, tiers et quantités dans PostgreSQL. Les fichiers d’illustration ont une empreinte SHA-256 dans leur nom et un cache HTTP d’un an. Les requêtes d’images utilisent la bande passante de l’hébergeur du site. Les requêtes du jeu utilisent le calcul et les transferts du forfait Neon. [Index PoE 2](https://poe2db.tw/us/Unique_item) · [Index PoE 1](https://poedb.tw/us/Unique_item) · [Forfaits Neon](https://neon.com/docs/introduction/plans)

Le catalogue de référence est `catalog-data/cards.json`. Les images se trouvent dans `public/catalog/art/`. Les 21 illustrations qui résidaient dans le stockage Supabase ont été reprises. Les GIF conservent leur animation. NoBitches Herald et Ursarion utilisent leur illustration brillante en standard. Yami a un visuel d’attente. L’illustration brillante distincte de Voidforge a également été récupérée et embarquée.

Les cartes PoE 2 reçoivent un tier de jeu provisoire, reproductible à partir de leur identifiant, sauf indication dans `tools/catalog/poe2-ranks.json`. Le catalogue PoE 2 contient 36 T0, 53 T1, 121 T2 et 222 T3, auxquels s’ajoutent six cartes communautaires T0. Les poids des boosters du Collecteur sont indépendants des probabilités du jeu vidéo. Les modifications éditoriales dans `collector.cards` survivent aux imports. Comparer à nouveau l’index et les notes de version lors de la sortie 1.0.

## Identité des joueurs

La collection et le quota quotidien appartiennent à `collector.players.twitch_id`. Le chat fournit cet identifiant dans `user-id`, les achats dans `user_id` et le catalogue le lit dans la session Twitch authentifiée. Le pseudo sert à l’affichage. Lors d’une ouverture, seule une observation plus récente peut le mettre à jour. Un changement de pseudo conserve les cartes et le quota du compte. Un autre compte qui reprend le pseudo commence avec son propre inventaire.

Pour porter les événements, enregistrer l’identifiant Twitch de chaque joueur ciblé, y compris pour le bénéficiaire d’un transfert, le délai de protection et l’historique administrateur. Résoudre tout pseudo saisi par un administrateur vers l’identifiant Twitch actuel avant de valider l’action. Une collection historique dépourvue d’identifiant ne doit jamais être attribuée automatiquement au détenteur actuel du pseudo.

## Actualiser le catalogue

Depuis la racine du dépôt dans PowerShell, avec Python 3.12 et Node 22.20+ pour les outils d’installation Neon.

```powershell
python -m pip install -r tools/catalog/requirements.txt
python tools/catalog/import_cards.py --cache "$env:LOCALAPPDATA/Collecteur/catalog-cache"
npm ci
npm run db:sets
```

Lors d’un changement de version de PoE, ajouter `--refresh-art` pour télécharger à nouveau les images même si une URL a gardé le même nom. Examiner le diff des fiches et des règles avant publication. Le script rapproche les fiches et les illustrations, contrôle le format et les dimensions du fichier, déduplique les illustrations identiques et publie le manifeste après validation. Une disparition d’identifiant demande une revue. Le script conserve la dernière version du manifeste si l’import échoue. Pour archiver un objet retiré du jeu, conserver sa fiche et son illustration pour les collections historiques et désactiver ses futurs tirages dans `collector.cards.enabled`.

Pour ajouter une carte administrateur, ajouter sa fiche et un identifiant numérique libre dans `tools/catalog/community.json`. Pour une illustration fournie sur le PC, la placer dans `tools/catalog/community-art/` et renseigner par exemple `local:community-art/ma-carte.png` comme image source. Conserver son slug, son UID et sa provenance lors des mises à jour. Le fichier `legacy-overrides.json` porte les corrections de 18 cartes historiques. Le peuplement SQL refuse les collisions et conserve les règles éditées. Le snapshot actuel contient six cartes communes, dont « 8 morts 6 blessés », absente du JSON historique.

## Ouvrir l’environnement

La branche Git `codex/neon-card-sets` est installée dans le dossier frère `LeCollecteurDeDose-neon`. Les paramètres de développement et le secret de session se trouvent dans `.env.neon.local`, ignoré par Git. Dans un nouveau clone, lier explicitement le projet et la branche avant de tirer les variables PostgreSQL. Activer `NUXT_PUBLIC_CARD_SETS=true` dans cet environnement et définir un `NUXT_SESSION_PASSWORD` aléatoire d’au moins 32 caractères. Pour un build de saison, passer le même fichier à Nuxt lors de la construction et les mêmes variables au serveur en exécution.

```powershell
npm run dev:sets
node --env-file=.env.neon.local tools/catalog/test-boosters.mjs
```

Pour servir sur le PC une version déjà compilée, utiliser `npm run preview:sets` et ouvrir `http://127.0.0.1:43189/catalogue`. Les commandes locales de développement et de prévisualisation utilisent la boucle locale IPv4. Pour un démarrage direct de Nitro avec `.env.neon.local`, renseigner aussi `NITRO_HOST=127.0.0.1` dans ce fichier. Le bot ouvre lui-même une connexion chiffrée vers Twitch sur le port distant 443. Il peut fonctionner même quand le catalogue local est arrêté.

Ouvrir `/catalogue`, puis utiliser les liens de set, ou directement `/catalogue?set=poe1` et `/catalogue?set=poe2`. L’environnement de développement présente les illustrations en clair tant que Twitch OAuth n’y est pas configuré. Avec Twitch configuré, l’API retrouve les cartes possédées par l’identifiant Twitch de la session. Les accès aux anciennes mutations Supabase sont désactivés dans cet environnement.

Pour lancer le bot sur le PC, utiliser `npm run bot:sets`. Les variables de chat sont `TWITCH_BOT_USERNAME`, `TWITCH_BOT_OAUTH_TOKEN` et `TWITCH_CHANNEL_NAME`. Avec une récompense configurée, ajouter `TWITCH_DAILY_REWARD_ID`, `TWITCH_CHANNEL_ID` et `TWITCH_USER_TOKEN` (autorisation du diffuseur pour `channel:manage:redemptions`). Le fichier ignoré `.env.neon.local` peut indiquer un `TWITCH_BOT_ENV_FILE` contenant les identifiants déjà présents sur le PC. Pendant que le bouton Twitch est désactivé, `BOOSTER_CHAT_ENABLED=true` active la commande gratuite `!boosters`. Écrite seule, elle ouvre tous les boosters restants de la journée dans le set actif. Le quota est commun aux commandes et aux achats. Pour repasser exclusivement aux points de chaîne, régler la variable à `false` et relancer le bot. Un seul processus du bot suffit.

Chaque booster contient cinq tirages, dont une carte T0–T2 garantie. « Récupérer mes boosters du jour » coûte 110 points pour tous les boosters encore disponibles, jusqu’à dix par joueur entre deux minuits en heure de Paris. La consommation antérieure du jour compte. Si le solde est nul, le bot annule la nouvelle demande et Twitch rembourse les points.

La récompense de Les_Doseurs a été créée désactivée. Ses trois icônes de sachet d’origine sont dans `twitch-bot/reward-icons/`. Les importer depuis le tableau de bord de la chaîne et conserver la file de demandes activée pour que le bot puisse valider ou rembourser les achats. L’ancienne récompense « Acheter un Booster » reste distincte.

Le bot lit la file Twitch via HTTPS sortant toutes les quinze secondes et dès son démarrage. Garder les demandes dans la file pour qu’il les traite aussi après un arrêt du PC. Le jour et le set sont déterminés par l’heure d’achat envoyée par Twitch. Un nouvel essai après une interruption restitue les mêmes cartes via l’identifiant de la demande. Pour changer de set, modifier la ligne unique de `collector.season.active_set` avec `poe1` ou `poe2`. La base conserve les changements dans `collector.season_history`. Renouveler le secret Twitch historique signalé dans l’audit avant de remettre l’ancienne intégration OAuth en service.

## Activation de la progression de saison

Appliquer `npm run db:sets` sur la branche de vérification avant de basculer l’environnement du site. Le seed inclut `db/neon/002_season_altar.sql` et met à jour les rangs revus qui ont encore leur valeur d’import. Les illustrations et les identifiants restent ceux du catalogue. Les rangs hors de `tools/catalog/poe2-ranks.json` restent provisoires.

- `NUXT_PUBLIC_SETS_LIVE_ALTAR=true` active le rituel de saison, la Chronique, les reconstitutions et le classement. Le jeu commence en mode essai. Seul le mode réel consomme la réserve et modifie le Coffre.
- `!vaals` sans argument réclame les 25 orbes du quota quotidien standard en une fois. Si une partie du quota a déjà été utilisée, seul le solde restant est crédité. Le quota se renouvelle à minuit, heure de Paris. La commande est activée par défaut. `VAAL_CHAT_ENABLED=false` ou l’administration permettent de la désactiver.
- `!vaal` et `!booster` sont des synonymes de `!vaals` et `!boosters` : une lettre oubliée ne change jamais ce que le joueur reçoit.
- Le chat n'a que ces deux commandes, pour ne pas l'inonder : le Coffre, les orbes, le classement et l'Autel se consultent sur le site.
- Les lanceurs Windows et terminal de la saison réservent le même verrou PostgreSQL par chaîne avant de rejoindre Twitch. Un message Twitch reçu de nouveau conserve un seul tirage et une seule réponse.
- `NUXT_PUBLIC_PRELAUNCH=false` ouvre le site aux visiteurs. Le changement d’accès se fait séparément de l’activation de l’Autel et du bot.
- `SEASON_CHAT_TEST_TWITCH_ID` limite les réponses aux commandes `!boosters` et `!vaals` à un compte pendant la répétition. Le bot suspend les achats et les scénarios automatiques dans ce mode.

Vérifier l’URL de la branche avec les paramètres Vercel avant chaque migration. Le nom d’un fichier local ne garantit pas qu’il pointe vers une base de test.
Renseigner `COLLECTEUR_SITE_ROLE` avec le rôle PostgreSQL du site lors du seed pour accorder la lecture des nouveaux écrans et l’exécution de la fonction de corruption. Le rôle du site conserve ses droits de lecture sur l’inventaire.

## Événements du chat

La [spécification de sélection pour PoE 2](EVENEMENTS_CHAT.md) définit la protection de quatre heures, l’ordre de passage des joueurs et la priorité donnée à la parole. Le bot Neon charge le portage des 25 scénarios avec `SEASON_CHAT_EVENTS_ENABLED=true`. Les administrateurs configurés par identifiants Twitch dans `SEASON_EVENT_ADMIN_TWITCH_IDS` peuvent lancer `!evenement <identifiant> [@cible]`. Les identifiants se trouvent dans `twitch-bot/season-scenarios.mjs`. Les commandes de boosters et d’orbes restent indépendantes.

Le bot réutilise son jeton pour inclure les personnes silencieuses s’il a le droit `moderator:read:chatters` sur la chaîne. `TWITCH_CHATTERS_TOKEN` permet d’utiliser un autre jeton de modération. Sans ce droit, le bot utilise les personnes ayant écrit récemment. Les scénarios automatiques attendent que la chaîne soit en direct.

Le [catalogue des 25 scénarios et de leurs essais](EVENEMENTS_CHAT.md#scénarios-disponibles-dans-le-moteur-historique) décrit le moteur Supabase. Dans le portage, les réceptions et transferts enregistrent chaque personne touchée dans la même transaction que les effets. Le bonus Atlas modifie la prochaine corruption standard. Les corruptions et événements manipulent séparément les quantités de cartes standard, foil et synthétisées.

## Outils d’agent

Les sept skills officiels se trouvent dans `.agents/skills/`. Le fichier `skills-lock.json` identifie leur révision. `.codex/config.toml` déclare le serveur MCP OAuth de Neon pour ce projet. La session CLI et l’autorisation OAuth du MCP se gèrent séparément. `codex mcp list` affiche le statut du MCP et `neon skills status` vérifie les versions. [Skill officiel Neon](https://neon.com/.well-known/agent-skills/neon/SKILL.md) · [Connexion MCP](https://neon.com/docs/ai/connect-mcp-clients-to-neon)


La CLI a authentifié le MCP via OAuth et une négociation avec le serveur a retourné sa liste d’outils. Sur ce PC, la CLI Codex 0.145 a rencontré une erreur de validation d’émetteur. L’autorisation a réussi avec la version 0.172 exécutée ponctuellement via npm.

## Administration de saison

Le panneau est accessible à /admin avec la session Twitch du propriétaire. La variable serveur SEASON_ADMIN_TWITCH_IDS peut contenir les identifiants Twitch des administrateurs supplémentaires. La restriction de préouverture du site s’applique également à ce panneau.

Le Registre permet de retoucher les fiches et les règles de tirage actives. Les nouvelles cartes créées dans le panneau sont des easter eggs partagés. Une carte retirée du tirage reste dans les collections existantes. Les images du catalogue importé restent dans le dépôt. Les illustrations ajoutées dans le panneau sont servies par une URL immuable calculée à partir du fichier.

L’onglet Joueurs retrouve les comptes par identifiant Twitch ou pseudo enregistré. Les ouvertures administrateur utilisent le quota du jour. Le renouvellement des quotas conserve l’historique des demandes. La restauration d’une collection réintègre les quantités sauvegardées sans supprimer les cartes reçues depuis.

Appliquer la migration d’administration avant de publier le site. Utiliser une URL PostgreSQL directe et définir COLLECTEUR_SITE_ROLE et COLLECTEUR_BOT_ROLE avec les rôles déjà en service. Dans un environnement de test, la commande npm run db:admin -- --dry-run vérifie la migration et l’annule. La commande npm run db:admin l’applique.

**Déclencher maintenant** prévient le bot par sa connexion PostgreSQL dès le clic. Le bot annonce le résultat dans Twitch, y compris si aucun joueur n’est éligible. L’administration actualise le résultat automatiquement. Il faut un bot à jour, connecté et hors répétition privée ; un bot qui démarre plus tard ne rejoue pas le clic.
