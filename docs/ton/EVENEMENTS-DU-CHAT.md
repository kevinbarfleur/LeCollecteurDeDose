# Les messages des événements du chat

Validé par Kevin le 13 décembre 2026 (icônes, émojis et phrases). Les phrases vivent dans `twitch-bot/season-event-messages.mjs` (`scenarioLines`).
Aujourd'hui, le bot écrit une phrase générique par effet : « Heist Tax · @seiknz perd une orbe de Vaal ».
En saison 1, chaque événement avait sa signature et plusieurs variantes.

## Le format

`{signe} {Nom de l'événement} · {ce qui se passe}. {la vanne}`

- Le signe est un émoji propre à l'événement : on le reconnaît d'un coup d'œil dans le chat.
- D'abord ce qui se passe, en une lecture ; ensuite une vanne courte (`docs/TON.md`).
- Plusieurs variantes par effet, tirées au hasard, pour que le chat ne lise pas toujours la même phrase.
- Les messages personnalisés dans l'administration (Événements) restent prioritaires : ce sont les messages par défaut.
- La finition « (normal) » disparaît ; une foil reste signalée.

Les jetons : `{username}` le joueur, `{card}` la carte, `{oldCard}` et `{newCard}` pour un remplacement, `{targetUsername}` celui qui reçoit.

## Événements individuels

### ✨ Blessing of RNGesus · bonus

- +1 orbe de Vaal pour @{username}. Va brick quelque chose avec.
- @{username} gagne une orbe de Vaal. La RNG t'aime, profite tant que ça dure.
- @{username} reçoit une orbe de Vaal. Gratuite, pour une fois.

### 🗺️ Cartographer's Gift · bonus

- {card} tombe dans le Coffre de @{username}. Loot gratuit, GG.
- @{username} reçoit {card}. Trouvée au fond d'une map, même pas de boss.
- @{username} loot {card}. Le Cartographe régale.

### 🐾 Einhar Approved · bonus

- {card} de @{username} devient foil. « Ha ha ! You are captured ! »
- Einhar capture {card} de @{username} et la rend foil. Belle bête.
- @{username} : {card} passe foil. Einhar valide.

### 💸 Heist Tax · malus

- @{username} se fait taxer une orbe de Vaal. Pas de reçu.
- −1 orbe de Vaal pour @{username}. Le Heist prend toujours sa part.
- @{username} perd une orbe de Vaal. Karst l'a « empruntée ».

### 🧪 Alch & Go Misclick · mixte

- @{username} : {oldCard} devient {newCard}. Mauvais clic, bonne pioche ?
- {oldCard} de @{username} se transforme en {newCard}. Personne n'a rien vu.
- @{username} voulait juste trier son Coffre. {oldCard} est maintenant {newCard}.

### 🌐 Atlas Influence · bonus

- @{username} gagne un bonus foil sur sa prochaine Vaal d'une carte standard. Fonce à l'Autel.
- L'Atlas penche du côté de @{username} : bonus foil sur sa prochaine Vaal d'une carte standard.
- @{username} : ta prochaine Vaal d'une carte standard a plus de chances de finir foil. Choisis bien.

### 🪞 Mirror-tier Moment · bonus

- @{username} reçoit une copie de {card}. Un mirror, en vrai.
- {card} de @{username} est dupliquée. Mirror-tier, littéralement.
- Un exemplaire de plus de {card} pour @{username}. Les doublons, ça se fête aussi.

### 🤝 Trade Scam · malus

- @{targetUsername} repart avec {card} de @{username}. Toujours relire la fenêtre d'échange.
- {card} passe de @{username} à @{targetUsername}. « ty », et il a quitté la party.
- @{username} se fait scam : {card} file chez @{targetUsername}.

### 👁️ Chris Wilson's Vision · malus

- @{username} : {card} redevient standard. Nerf prévu, nerf livré.
- {card} de @{username} perd son foil. C'était trop fort, apparemment.
- Le foil de {card} (@{username}) n'était « pas dans la vision du jeu ».

### 🌀 Sirus Voice Line · malus

- « Die. » {card} de @{username} part en fumée.
- @{username} perd {card}. Sirus ne s'est même pas levé.
- Un exemplaire de {card} disparaît du Coffre de @{username}. « Die. »

## Événements de groupe

Une ligne par joueur touché, avec le même signe. Leur forme est à repenser : ils ne sont jamais tirés automatiquement, et dans le chat on ne les distingue pas des événements individuels.

### 🏹 Bow Meta · bonus

- {card} de @{username} devient foil. Les arcs sont encore méta, rien de nouveau.
- @{username} : {card} passe foil. La ligue des archers continue.

### 🔮 Caster Supremacy · bonus

- {card} de @{username} devient foil. Les casters reprennent le pouvoir.
- @{username} : {card} passe foil. Il était temps qu'ils buffent les sorts.

### 🌟 Divine Blessing · bonus

- {card} de @{username} devient foil. Une Divine, en mieux.
- @{username} : {card} passe foil. Béni sans même avoir prié.

### ⚰️ Melee Funeral · malus

- @{username} perd {card}. Le mêlée est mort, encore.
- {card} de @{username} est enterrée. RIP mêlée, ligue après ligue.

### 🌾 Harvest Nerf · malus

- {card} de @{username} perd son foil. Harvest a encore pris cher.
- @{username} : {card} redevient standard. Le craft était trop bien, donc nerf.

### 💀 Aura Stacker RIP · malus

- Foil perdu : {card} de @{username} redevient standard. Les auras ne suffisaient plus.
- Carte détruite : @{username} perd {card}. Le build ne tenait qu'à un fil.

### 🎰 Vaal Roulette · mixte

- Foil : pile pour @{username}, {card} devient foil. La roulette a souri.
- Carte détruite : face pour @{username}, {card} part en fumée. La roulette ne pardonne pas.

### 🪞 Mirror of Kalandra · bonus

- @{username} reçoit une copie de {card}. Kalandra régale tout le monde.
- Un exemplaire de plus de {card} pour @{username}.

### 🚨 Heist Gone Wrong · malus

- {card} passe de @{username} à @{targetUsername}. Le plan était parfait, sur le papier.
- @{targetUsername} récupère {card} de @{username}. Le Heist a mal tourné.

### 🪦 Steelmage RIP · malus

- @{username} perd {card}. RIP, comme en Hardcore.
- {card} de @{username} est perdue pour de bon. Pas de checkpoint.

### 🚀 League Start · bonus

- @{username} reçoit {card}. Day one, Coffre plein.
- Kit de départ pour @{username} : {card}.

### 🔥 Fire Sale · mixte

- Foil : @{username}, {card} passe foil. Les soldes de fin de ligue.
- Carte détruite : @{username} perd {card}. Tout doit disparaître.

### ⏪ Flashback Event · bonus

- Carte offerte : @{username} reçoit {card}. Retour aux vieilles ligues.
- Foil : {card} de @{username} devient foil. C'était mieux avant.

### 🧮 Path of Math Drama · malus

- Carte transférée : {card} passe de @{username} à @{targetUsername}. Les maths ont parlé.
- Foil perdu : {card} de @{username} redevient standard. Recalcule tes DPS.

### 📜 Patch Notes · mixte

- Foil : {card} de @{username} devient foil. Buff dans les patch notes.
- Carte détruite : @{username} perd {card}. Nerf non documenté.

## Les protections

Inchangées : la ligne du bouclier Karui et celle des runes de l'Explorateur restent celles des ascendances.

## Le panneau du site

L'onglet Twitch reprend la même identité, sans émoji (le site grave ses signes) : un sceau par effet (orbe gagnée, orbe perdue, carte offerte, foil, foil perdu, carte détruite, copie, échange, remplacement, Atlas), la couleur du ton (or pour un bonus, rouge pour un malus, violet pour un mixte), le nom de l'événement, et dans la phrase le joueur en clair et les cartes à la couleur de leur rang.
Un filtre Tous, Bonus, Malus, Mixte au-dessus.
