# Admin Collecteur de Dose

Application Windows x64 pour les administrateurs du Collecteur de Dose. La fenêtre principale affiche le tableau de bord hébergé du Collecteur. Utilise ton compte Twitch administrateur pour accéder au registre, à l’autel de test, aux joueurs, aux événements et aux sauvegardes.

Clique sur **Connexion Twitch** pour ouvrir ton navigateur par défaut. Après la connexion, clique sur **Revenir à l’application** et accepte d’ouvrir Admin Collecteur de Dose si ton navigateur te le demande. L’installeur enregistre le lien de retour auprès de Windows.

## Bot local

1. Clique sur **Bot Twitch** dans la barre de fenêtre.
2. Choisis le fichier .env du bot, par exemple le fichier .env.neon.local d’une installation déjà configurée.
3. Clique sur **Démarrer**. Le statut passe à **En ligne sur Twitch** quand le compte bot a rejoint le chat.

Le bot utilise les valeurs DATABASE_URL, TWITCH_BOT_USERNAME, TWITCH_BOT_OAUTH_TOKEN et TWITCH_CHANNEL_NAME. Le fichier peut aussi désigner un fichier de connexion Twitch avec TWITCH_BOT_ENV_FILE. La console mémorise uniquement le chemin du fichier choisi. Le runtime Node est inclus dans l’installeur. Les droits Twitch et le rôle de base du bot sont propres à la configuration de la machine.

La croix replie la fenêtre. L’ours est alors accessible près de l’horloge, parfois dans les icônes masquées. Un clic l’affiche à nouveau. **Arrêter le bot** coupe le processus local et **Quitter et arrêter le bot** ferme également l’application. Laisse le PC allumé et hors veille pendant le live. Utilise un seul bot à la fois sur la chaîne, y compris si un terminal le lance déjà.

## Compiler

Sur Windows x64, utilise Node 22, Rust 1.92 ou supérieur, les outils de compilation C++ de Visual Studio avec le SDK Windows, et WebView2. Depuis le dépôt, installe d’abord les dépendances du site avec npm ci. Dans desktop, exécute npm ci, puis npm run build.

La phase de préparation vérifie l’empreinte du runtime Node officiel, produit les icônes à partir du logo du site et empaquette le bot avec ses dépendances et le catalogue. L’installeur x64 se trouve dans src-tauri/target/release/bundle/nsis. Les tests natifs se lancent avec cargo test --release --locked depuis src-tauri après la préparation.
