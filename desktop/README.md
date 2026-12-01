# Admin Collecteur de Dose

Application Windows x64 pour les administrateurs du Collecteur de Dose. La fenêtre principale affiche le tableau de bord hébergé du Collecteur. Utilise ton compte Twitch administrateur pour accéder au registre, à l’autel de test, aux joueurs, aux événements et aux sauvegardes.

Clique sur **Connexion Twitch** pour ouvrir ton navigateur par défaut. Après la connexion, clique sur **Revenir à l’application** et accepte d’ouvrir Admin Collecteur de Dose si ton navigateur te le demande. L’installeur enregistre le lien de retour auprès de Windows.

L’icône d’actualisation dans le bandeau met à jour les données de la vue en cours.

## Bot local

1. Ouvre **Bot et commandes** dans le menu latéral de l’administration.
2. Dans **Bot sur ce PC**, clique sur **Démarrer**. Le statut passe à **En ligne** quand le bot a rejoint le chat.
3. Sur un PC à configurer, ouvre **Configurer le bot** et renseigne le pseudo, la chaîne, le jeton du bot Twitch et son adresse PostgreSQL.

Les réglages sont enregistrés avec DPAPI dans `%LOCALAPPDATA%\fr.lecollecteurdedose.admin\bot.dat`. Au premier démarrage, l’application essaie les réglages sélectionnés dans la version précédente, les fichiers de configuration à côté du programme et le checkout du Collecteur sous `Documents\GitHub`. La reprise lit aussi l’identité Twitch référencée par l’ancienne configuration. Le runtime Node est inclus dans l’installeur.

La croix replie la fenêtre. L’ours est alors accessible près de l’horloge, parfois dans les icônes masquées. Un clic l’affiche à nouveau. Le menu contextuel affiche le statut local du bot et l’action pour quitter l’application. Cliquer sur le statut ouvre **Bot et commandes**. Laisse le PC allumé et hors veille pendant le live. Utilise un seul bot à la fois sur la chaîne, y compris si un terminal le lance déjà.

## Compiler

Sur Windows x64, utilise Node 22, Rust 1.92 ou supérieur, les outils de compilation C++ de Visual Studio avec le SDK Windows, et WebView2. Depuis le dépôt, installe d’abord les dépendances du site avec npm ci. Dans desktop, exécute npm ci, puis npm run build.

La phase de préparation vérifie l’empreinte du runtime Node officiel, produit les icônes à partir du logo du site et empaquette le bot avec ses dépendances et le catalogue. L’installeur x64 se trouve dans src-tauri/target/release/bundle/nsis. Les tests natifs se lancent avec cargo test --release --locked depuis src-tauri après la préparation.
