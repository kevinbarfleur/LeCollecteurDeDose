# Admin Collecteur de Dose

Application Windows x64 pour les administrateurs du Collecteur de Dose. La fenêtre principale affiche le tableau de bord hébergé du Collecteur. Utilise ton compte Twitch administrateur pour accéder au registre, à l’autel de test, aux joueurs, aux événements et aux sauvegardes.

Clique sur **Connexion Twitch** pour ouvrir ton navigateur par défaut. Après la connexion, clique sur **Revenir à l’application** et accepte d’ouvrir Admin Collecteur de Dose si ton navigateur te le demande. L’installeur enregistre le lien de retour auprès de Windows.

L’icône d’actualisation dans le bandeau met à jour les données de la vue en cours.

## Bot local

1. Ouvre **Bot et commandes** dans le menu latéral de l’administration.
2. Dans **Bot sur ce PC**, clique sur **Démarrer**. Le statut passe à **En ligne** quand le bot a rejoint le chat.
3. Sur un PC à configurer, ouvre **Configurer le bot** et renseigne le pseudo, la chaîne, le jeton du bot Twitch et son adresse PostgreSQL.

Les réglages sont enregistrés avec DPAPI dans `%LOCALAPPDATA%\fr.lecollecteurdedose.admin\bot.dat`. Au premier démarrage, l’application essaie les réglages sélectionnés dans la version précédente, les fichiers de configuration à côté du programme et le checkout du Collecteur sous `Documents\GitHub`. La reprise lit aussi l’identité Twitch référencée par l’ancienne configuration. Le runtime Node est inclus dans l’installeur.

La croix replie la fenêtre. L’ours près de l’horloge porte un point vert quand le bot local est connecté à Twitch. Un clic gauche rouvre l’administration. Le clic droit permet de **Démarrer le bot** ou de **l’arrêter** sur place. Cliquer sur le statut ouvre **Bot et commandes**. Laisse le PC allumé et hors veille pendant le live. Utilise un seul bot à la fois sur la chaîne, y compris si un terminal le lance déjà.

## Mises à jour

À partir de la version 0.4.2, l’administration recherche une version plus récente sur GitHub au démarrage, toutes les heures et lors d’une actualisation. Le bouton **Installer** apparaît dans la barre de fenêtre. L’application télécharge et vérifie l’installeur signé. Si le bot local tourne, elle attend qu’il s’arrête et propose **Annuler** pendant l’attente. Elle rouvre ensuite l’administration. Le bot se démarre depuis **Bot et commandes**.

## Compiler

Sur Windows x64, utilise Node 22, Rust 1.92 ou supérieur, les outils de compilation C++ de Visual Studio avec le SDK Windows, et WebView2. Depuis le dépôt, installe les dépendances avec `npm ci`, puis `npm ci --prefix desktop`. Dans `desktop`, `npm run dev` lance le développement et `npm exec -- tauri build --no-bundle -- --locked` compile l’exécutable de test.

La phase de préparation vérifie l’empreinte du runtime Node officiel, produit les icônes à partir du logo du site et empaquette le bot avec ses dépendances et le catalogue. L’installeur x64 se trouve dans src-tauri/target/release/bundle/nsis. Les tests natifs se lancent avec cargo test --release --locked depuis src-tauri après la préparation.

## Publier une version Windows

Incrémente la version dans `desktop/package.json`, `desktop/package-lock.json`, `desktop/src-tauri/Cargo.toml`, le paquet de l’application dans `Cargo.lock` et `tauri.conf.json`. Pousse le commit sur `main`, puis crée un tag annoté `desktop-vX.Y.Z` avec les notes de version et pousse ce tag. Le workflow **Version Windows** génère et signe l’installeur, puis publie la version et le manifeste sur GitHub Releases. La clé de signature et son mot de passe sont fournis par les secrets Actions `COLLECTEUR_UPDATER_KEY` et `COLLECTEUR_UPDATER_PASSWORD`.
