# Sets de cartes et environnement Neon

Au 29 novembre 2026, la branche de développement Neon `dev-card-sets` du projet `le-collecteur-de-dose` contient le schéma `collector`. Le set actif est `poe2`. Le bot local gère le nouveau lot quotidien de boosters en points de chaîne. Le déploiement historique porte encore l’autel, les classements, les anciennes récompenses et l’administration.

## Données et illustrations

| Ensemble | Cartes | Origine |
| --- | ---: | --- |
| Path of Exile | 500 | Sélection historique du jeu. Identifiants, tiers, poids et corrections éditoriales conservés. |
| Path of Exile 2 | 432 | Entrées uniques de l’index public consulté le 29 novembre. |
| Communauté | 6 | Cartes administrateur disponibles dans tous les sets, avec leur identité historique. |

Les deux index sont des sources d’import. Une consultation du catalogue charge le descriptif livré avec l’application et les images depuis son propre domaine. L’API lit les identifiants, tiers et quantités dans PostgreSQL. Les fichiers d’illustration ont une empreinte SHA-256 dans leur nom et un cache HTTP d’un an. Les requêtes d’images utilisent la bande passante de l’hébergeur du site. Les requêtes du jeu utilisent le calcul et les transferts du forfait Neon. [Index PoE 2](https://poe2db.tw/us/Unique_item) · [Index PoE 1](https://poedb.tw/us/Unique_item) · [Forfaits Neon](https://neon.com/docs/introduction/plans)

Le catalogue de référence est `catalog-data/cards.json`. Les images se trouvent dans `public/catalog/art/`. Les 21 illustrations qui résidaient dans le stockage Supabase ont été reprises. Les GIF conservent leur animation. NoBitches Herald et Ursarion utilisent leur illustration brillante en standard. Yami a un visuel d’attente. L’illustration brillante distincte de Voidforge a également été récupérée et embarquée.

Les cartes PoE 2 reçoivent un tier de jeu provisoire, reproductible à partir de leur identifiant. La distribution actuelle est de 29 T0, 53 T1, 124 T2 et 226 T3. Les probabilités de drop du jeu vidéo sont indépendantes de ce choix. Une correction de tier, de poids ou d’éligibilité faite dans `collector.cards` survit au prochain import. L’index actuel devra être comparé aux données publiées lors de la sortie 1.0.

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

Pour lancer le bot sur le PC, utiliser `npm run bot:sets`. Les variables de chat sont `TWITCH_BOT_USERNAME`, `TWITCH_BOT_OAUTH_TOKEN` et `TWITCH_CHANNEL_NAME`. Avec une récompense configurée, ajouter `TWITCH_DAILY_REWARD_ID`, `TWITCH_CHANNEL_ID` et `TWITCH_USER_TOKEN` (autorisation du diffuseur pour `channel:manage:redemptions`). Le fichier ignoré `.env.neon.local` peut indiquer un `TWITCH_BOT_ENV_FILE` contenant les identifiants déjà présents sur le PC. Pendant que le bouton Twitch est désactivé, `BOOSTER_CHAT_ENABLED=true` active la commande gratuite `!booster`. Écrite seule, elle ouvre tous les boosters restants de la journée dans le set actif. Le quota est commun aux commandes et aux achats. Pour repasser exclusivement aux points de chaîne, régler la variable à `false` et relancer le bot. Un seul processus du bot suffit.

Chaque booster contient cinq tirages, dont une carte T0–T2 garantie. « Récupérer mes boosters du jour » coûte 110 points pour tous les boosters encore disponibles, jusqu’à dix par joueur entre deux minuits en heure de Paris. La consommation antérieure du jour compte. Si le solde est nul, le bot annule la nouvelle demande et Twitch rembourse les points.

La récompense de Les_Doseurs a été créée désactivée. Ses trois icônes de sachet d’origine sont dans `twitch-bot/reward-icons/`. Les importer depuis le tableau de bord de la chaîne et conserver la file de demandes activée pour que le bot puisse valider ou rembourser les achats. L’ancienne récompense « Acheter un Booster » reste distincte.

Le bot lit la file Twitch via HTTPS sortant toutes les quinze secondes et dès son démarrage. Garder les demandes dans la file pour qu’il les traite aussi après un arrêt du PC. Le jour et le set sont déterminés par l’heure d’achat envoyée par Twitch. Un nouvel essai après une interruption restitue les mêmes cartes via l’identifiant de la demande. Pour changer de set, modifier la ligne unique de `collector.season.active_set` avec `poe1` ou `poe2`. La base conserve les changements dans `collector.season_history`. L’autel, ses replays, les autres commandes et l’administration restent à porter. Renouveler le secret Twitch historique signalé dans l’audit avant de remettre l’ancienne intégration OAuth en service.

## Événements du chat

La [spécification de sélection pour PoE 2](EVENEMENTS_CHAT.md) définit la protection de quatre heures, l’ordre de passage des joueurs et la priorité donnée à la parole.

Le bot local de la saison PoE 2 traite les boosters. Le planificateur, les effets et les commandes administrateur des événements se trouvent dans l’ancien bot Supabase. Son planificateur choisit une cible à intervalles aléatoires parmi les participants suivis. Pour les événements de groupe, la requête historique sélectionne les joueurs qui possèdent des cartes, même si leur dernier message est ancien.

Lors d’un essai local du moteur historique avec deux joueurs fictifs, les dix effets individuels ont produit l’effet attendu sur les cartes, les orbes ou le bonus d’autel. Sur quinze scénarios de groupe, treize ont exécuté toutes leurs actions. Le don de carte de `league_start` et de `flashback_event` échoue avec les migrations du dépôt. Deux fonctions SQL portent le nom `give_random_card_to_user` et l’appel de groupe omet le paramètre qui les distingue.

Deux cas à couvrir avant d’activer les événements de la saison sont le dernier participant dont l’activité a expiré et le groupe dont tous les membres sont encore protégés. Dans les deux cas, l’ancien moteur peut sélectionner une cible. Le portage devra revérifier l’éligibilité au moment du tirage, reporter l’événement si la liste est vide et conserver les délais de protection par identifiant Twitch après un redémarrage. Une même demande d’administration ou de planification doit produire un seul résultat de jeu, y compris après une coupure.

## Outils d’agent

Les sept skills officiels se trouvent dans `.agents/skills/`. Le fichier `skills-lock.json` identifie leur révision. `.codex/config.toml` déclare le serveur MCP OAuth de Neon pour ce projet. La session CLI et l’autorisation OAuth du MCP se gèrent séparément. `codex mcp list` affiche le statut du MCP et `neon skills status` vérifie les versions. [Skill officiel Neon](https://neon.com/.well-known/agent-skills/neon/SKILL.md) · [Connexion MCP](https://neon.com/docs/ai/connect-mcp-clients-to-neon)


La CLI a authentifié le MCP via OAuth et une négociation avec le serveur a retourné sa liste d’outils. Sur ce PC, la CLI Codex 0.145 a rencontré une erreur de validation d’émetteur. L’autorisation a réussi avec la version 0.172 exécutée ponctuellement via npm.
