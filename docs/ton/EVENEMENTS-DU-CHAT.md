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

Décidé par Kevin le 13 décembre 2026 :

- Un événement automatique sur sept est un événement de groupe, quand au moins trois personnes sont dans le chat.
- Le bot l'annonce à l'ouverture de sa fenêtre : « 🏹 Bow Meta arrive · Les arcs sont méta ce soir. Quelques archers du chat vont en profiter. »
- Trente secondes plus tard, il tombe sur plusieurs personnes tirées au hasard, comme pour un événement individuel : quatre au plus, jamais quelqu'un touché dans les quatre dernières heures, les moins touchés de la semaine d'abord. Parler dans le chat ne déclenche rien.
- Le résultat tient en une ligne : « 🏹 Bow Meta · 3 exilés : Lioneye's Glare (@seiknz), Death's Harp (@hazu_sc) et Quill Rain (@dolorki) passent foil. »
- Si personne n'est à portée : « 🏹 Bow Meta · Personne à portée cette fois. »
- Un événement mixte tire pile ou face pour chacun : « 🎰 Vaal Roulette · 2 exilés : Headhunter (@a) passe foil ; Mageblood (@b) part en fumée. »
- Dans le panneau, un seul événement « Groupe · 3 exilés », une ligne par personne.
- Les annonces sont dans `twitch-bot/season-event-messages.mjs` (`groupAnnouncements`) ; l'annonce et la fin se personnalisent dans l'administration.

## Les protections

Inchangées : la ligne du bouclier Karui et celle des runes de l'Explorateur restent celles des ascendances.

## Le panneau du site

L'onglet Twitch reprend la même identité, sans émoji (le site grave ses signes) : un sceau par effet (orbe gagnée, orbe perdue, carte offerte, foil, foil perdu, carte détruite, copie, échange, remplacement, Atlas), la couleur du ton (or pour un bonus, rouge pour un malus, violet pour un mixte), le nom de l'événement, et dans la phrase le joueur en clair et les cartes à la couleur de leur rang.
Un filtre Tous, Bonus, Malus, Mixte au-dessus.
