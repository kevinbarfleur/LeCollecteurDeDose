# Sets de cartes et environnement Neon

Au 29 novembre 2026, la branche de développement Neon `dev-card-sets` du projet `le-collecteur-de-dose` contient le schéma `collector`. Le set actif est `poe2`. La saison prépare le catalogue et les boosters Twitch. Le déploiement historique gère encore l’autel, les classements, les récompenses en points de chaîne et l’administration.

## Données et illustrations

| Ensemble | Cartes | Origine |
| --- | ---: | --- |
| Path of Exile | 500 | Sélection historique du jeu. Identifiants, tiers, poids et corrections éditoriales conservés. |
| Path of Exile 2 | 432 | Entrées uniques de l’index public consulté le 29 novembre. |
| Communauté | 6 | Cartes administrateur disponibles dans tous les sets, avec leur identité historique. |

Les deux index sont des sources d’import. Une consultation du catalogue charge le descriptif livré avec l’application et les images depuis son propre domaine. L’API lit les identifiants, tiers et quantités dans PostgreSQL. Les fichiers d’illustration ont une empreinte SHA-256 dans leur nom et un cache HTTP d’un an. Les requêtes d’images utilisent la bande passante de l’hébergeur du site. Les requêtes du jeu utilisent le calcul et les transferts du forfait Neon. [Index PoE 2](https://poe2db.tw/us/Unique_item) · [Index PoE 1](https://poedb.tw/us/Unique_item) · [Forfaits Neon](https://neon.com/docs/introduction/plans)

Le catalogue de référence est `catalog-data/cards.json`. Les images se trouvent dans `public/catalog/art/`. Les 21 illustrations qui résidaient dans le stockage Supabase ont été reprises. Les GIF conservent leur animation. NoBitches Herald et Ursarion utilisent leur illustration brillante en standard. Yami a un visuel d’attente. L’illustration brillante distincte de Voidforge a également été récupérée et embarquée.

Les cartes PoE 2 reçoivent un tier de jeu provisoire, reproductible à partir de leur identifiant. La distribution actuelle est de 29 T0, 53 T1, 124 T2 et 226 T3. Les probabilités de drop du jeu vidéo sont indépendantes de ce choix. Une correction de tier, de poids ou d’éligibilité faite dans `collector.cards` survit au prochain import. L’index actuel devra être comparé aux données publiées lors de la sortie 1.0.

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

Pour faire tourner le bot de boosters sur le PC, placer les identifiants actuels dans `.env` ou dans les variables du processus (`TWITCH_BOT_USERNAME`, `TWITCH_BOT_OAUTH_TOKEN`, `TWITCH_CHANNEL_NAME`), puis lancer `npm run bot:sets`. Faire tourner un seul bot de récompense pour la chaîne. Le mode saison traite `!booster`, `!booster N` et `!booster all`. Le bot et le poste doivent rester allumés pour traiter le chat.

Chaque booster contient cinq tirages, dont une carte T0–T2 garantie. La limite est de dix boosters par joueur et par période, avec remise à zéro à 21 h de Paris. Un événement Twitch rejoué restitue le même résultat. La transaction regroupe la réservation du quota, les cartes et l’inventaire. Pour changer de set dans cet environnement, modifier la ligne unique de `collector.season.active_set` avec `poe1` ou `poe2`. La préparation de production inclut le portage des autres commandes du bot, de l’autel et de ses replays, des récompenses de chaîne et de l’administration. Renouveler le secret Twitch signalé dans l’audit avant la mise en ligne.

## Outils d’agent

Les sept skills officiels se trouvent dans `.agents/skills/`. Le fichier `skills-lock.json` identifie leur révision. `.codex/config.toml` déclare le serveur MCP OAuth de Neon pour ce projet. La session CLI et l’autorisation OAuth du MCP se gèrent séparément. `codex mcp list` affiche le statut du MCP et `neon skills status` vérifie les versions. [Skill officiel Neon](https://neon.com/.well-known/agent-skills/neon/SKILL.md) · [Connexion MCP](https://neon.com/docs/ai/connect-mcp-clients-to-neon)


La CLI a authentifié le MCP via OAuth et une négociation avec le serveur a retourné sa liste d’outils. Sur ce PC, la CLI Codex 0.145 a rencontré une erreur de validation d’émetteur. L’autorisation a réussi avec la version 0.172 exécutée ponctuellement via npm.
