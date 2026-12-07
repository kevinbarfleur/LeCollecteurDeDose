# Le Temple · spécification (Autel collectif)

**Statut : développé le 6 décembre 2026, testable en local, pas encore en production.** Le nom du jeu est **le Temple**. « Autel collectif » reste seulement le nom de travail des anciens tickets. Elle remplace le premier pilote, qui passait par `!autel`, une manche de 45 secondes et une scène OBS. Ordre de livraison : `docs/FEUILLE_DE_ROUTE_ASCENDANCES.md`. Suivi : `doc-002`, task-005 à task-007.

## La promesse au joueur

« Seul devant l'Autel, tu hésites. Dans le temple du streamer, personne ne veut être celui qui se dégonfle. »

Le streamer ouvre une session du Temple. Il poste le lien dans le chat. Chacun y entre et pose une de ses cartes sur l'Autel, sous les yeux de tous. Quand le streamer juge qu'il a assez attendu, il ferme les portes et vaale sa propre carte. **Ce que subit sa carte, toutes les cartes posées le subissent.**

Personne n'est protégé, pas même le streamer. Ni bouclier Karui, ni sursis du Priest, ni recette de l'Explorer, ni Atlas Influence. Tout le monde y va dans le plus simple appareil.

## Déroulé d'une session

1. **Ouverture.** Un administrateur crée une session du Temple depuis l'admin. Elle est ouverte dès sa création. Chaque session a son identifiant et sa page, `/temple/<id>`, dont le bot poste le lien dans le chat. Il n'y a ni durée ni compte à rebours : le streamer décide. Une seule session ouverte à la fois, et aucune ouverture possible si l'Autel est fermé (`altar_open`) ou en maintenance.
2. **Pose.**
   - Avec le lien, un joueur connecté entre et pose **une** de ses cartes, normale ou foil. Il peut poser un dernier exemplaire, mais la page le prévient.
   - Tant que les portes sont ouvertes, il peut changer de carte ou la retirer.
   - La carte posée est mise sous séquestre : elle ne peut plus être vaalée, échangée ou perdue par un événement jusqu'à la fin de la session.
   - **La pose est gratuite** : le participant ne risque que sa carte.
3. **L'Autel en direct.** La page montre en temps réel toutes les cartes posées, avec le pseudo de chaque joueur. On peut inspecter chaque carte. À l'écran du stream, le streamer voit qui risque quoi.
4. **Fermeture des portes.** Le streamer ferme les portes. Plus personne ne peut entrer, poser, changer ou retirer une carte. Un joueur qui ouvre le lien voit que les portes sont fermées, puis le verdict une fois la session résolue.
5. **Le sacrifice.** Le streamer pose sa propre carte, normale ou foil, et la vaale avec une de ses orbes. Le tirage est celui de l'Autel solo, sans aucun modificateur.
6. **Le verdict.** L'issue est transposée à chaque carte posée (voir ci-dessous), puis la page révèle le sort de chaque carte. Le bot poste un message de verdict, tiré d'une bibliothèque de répliques modifiable dans l'admin.

**Annulation.** Tant que le sacrifice n'a pas eu lieu, l'admin peut annuler la session. Les cartes sont rendues et personne ne perd rien.

**Session vide.** Si personne n'a posé, le streamer peut quand même vaaler sa carte seul. C'est l'Autel solo devant le chat.

## Les archives du Temple

Chaque session reste consultable pour toujours, comme les sessions de l'Autel solo (`/altar/<id>`). C'est pour ça que l'identifiant compte.

- **La page `/temple/<id>` ne disparaît jamais.** Pendant la session, c'est la salle en direct. Une fois la session résolue, c'est son archive : date, carte du streamer et issue, liste des participants, chaque carte posée avec son sort et la carte obtenue en cas de transformation. Une session annulée reste visible comme annulée.
- **La page `/temple` liste les sessions**, de la plus récente à la plus ancienne, avec pour chacune le nombre de cartes posées et l'issue.
- **Le profil et la chronique d'un joueur** renvoient vers les sessions auxquelles il a participé.

## Transposer l'issue

Les cartes posées peuvent être normales ou foils. Une carte synthétisée ne se pose pas, comme à l'Autel solo. L'issue du streamer se lit comme un **mouvement** : monter d'un cran, descendre d'un cran, détruire, transformer, dupliquer ou rien. Chaque carte posée subit ce même mouvement, depuis sa propre finition.

| Issue du streamer | Mouvement | Carte normale posée | Carte foil posée |
|---|---|---|---|
| Rien | rien | rien | rien |
| Foil (sa carte normale devient foil) | monte d'un cran | devient foil | devient synthétisée |
| Synthétisée (sa foil) | monte d'un cran | devient foil | devient synthétisée |
| Perd sa brillance (sa foil) | descend d'un cran | rien : elle n'a pas de brillance à perdre | redevient normale |
| Détruite | détruit | détruite | détruite |
| Transformée | transforme | devient une autre carte, normale | devient une autre carte, foil |
| Dupliquée | duplique | +1 exemplaire normal | +1 exemplaire foil |

En cas de transformation, chaque carte reçoit son propre remplaçant, tiré séparément.

## Ce qui compte

- **La Vaal du streamer** est une corruption ordinaire : elle consomme son orbe et compte pour sa jauge *No Balls*, ses exploits et la chronique.
- **Les cartes posées** sont enregistrées dans `collector.corruptions` avec leur issue, et marquées comme venant d'une session du Temple : la chronique les montre. Comme elles ne consomment aucune orbe, elles **ne font pas baisser la jauge *No Balls*** et **ne comptent pas pour les exploits d'ascendance**, sinon le Temple ferait débloquer les ascendances gratuitement.

## Contrat de mise en œuvre

- **Données.**
  - `collector.temples` : identifiant public (court et non devinable, comme `replay_id`), auteur, set, statut (ouverte, portes fermées, résolue, annulée), carte et finition du streamer, issue, horodatages d'ouverture, de fermeture et de résolution. C'est aussi l'archive : aucune ligne n'est jamais supprimée.
  - `collector.temple_entries` : session, joueur, carte, finition, statut, issue appliquée, carte obtenue, heure de pose. Clé primaire : (session, joueur).
- **Le statut de la base fait foi.** Une pose, un changement ou un retrait est refusé dès que les portes sont fermées, quoi qu'affiche le navigateur.
- **Séquestre.** Une pose réserve la carte (task-010), et un retrait ou une annulation la libère. La résolution consomme la réservation.
- **Résolution idempotente.** `collector.resolve_temple` relit le résultat s'il existe déjà. Sinon, elle tire une seule fois pour la carte du streamer et verrouille les joueurs dans un ordre stable. Elle applique ensuite le mouvement à chaque pose, par l'application d'issue extraite de `corrupt_card` (task-008), sans aucun modificateur d'ascendance. L'identifiant de requête de chaque corruption est dérivé de (session, joueur), et chaque corruption garde l'identifiant de sa session.
- **Temps réel.** La page interroge l'état de la session toutes les une à deux secondes. Une version de la session, incrémentée à chaque pose, permet de ne renvoyer que les changements. C'est suffisant pour quelques dizaines de joueurs, et ça ne demande aucune infrastructure de plus. On passera aux Server-Sent Events si le besoin s'en fait sentir.
- **Pilotage.** L'admin crée, ferme, sacrifie et annule depuis le site. La création et le verdict sont signalés au bot par `pg_notify`, comme les événements manuels : le bot poste le lien, puis le verdict.

## Recette

| Situation | Résultat attendu |
|---|---|
| Trois joueurs posent (deux normales, une foil) ; le streamer vaale une carte normale qui devient foil | Les deux normales deviennent foils, la foil devient synthétisée. Le streamer perd une orbe, les participants aucune. |
| Le streamer vaale une foil qui perd sa brillance | Les foils posées redeviennent normales ; les cartes normales restent intactes. |
| Issue « détruite » | Toutes les cartes posées et celle du streamer sont détruites, sans bouclier ni sursis. |
| Un Karui avec un bouclier actif pose une carte détruite | La carte est détruite et le bouclier reste actif. |
| Un joueur pose, puis tente de vaaler la même carte à l'Autel solo | Refusé, la carte est sous séquestre. S'il en a un autre exemplaire, il peut vaaler celui-là. |
| Un joueur change de carte, puis la retire avant la fermeture | Une seule réservation à la fois ; tout est libéré au retrait. |
| Pose une seconde après la fermeture des portes | Refusée, même si la page affichait encore les portes ouvertes. |
| Le lien est ouvert après la fermeture | « Les portes du temple sont fermées », puis le verdict. |
| Sacrifice demandé deux fois en parallèle | Un seul tirage, une seule orbe débitée, le même verdict pour les deux demandes. |
| Annulation avant le sacrifice | Toutes les cartes sont libérées, rien n'est débité. |
| Transformation avec quatre cartes posées | Quatre remplaçants tirés séparément, chacun dans la finition de sa carte. |

## Vision du rendu final (à faire avec les animations, task-024)

Décidé avec l'utilisateur le 7 décembre 2026. Pour l'instant on construit les fonctionnalités ; le visuel doit être **vraiment impressionnant** et réutiliser la technologie 3D de l'Autel (`utils/altar3d`).

- **L'entrée du Temple : des portes inca-aztèques en 3D.** Elles sont fermées ou ouvertes selon l'état de la session.
- **L'ouverture par le streamer :** au milieu des portes, un **sceau**, dans le même esprit que le sceau de l'Autel. Le streamer clique dessus : le sceau vibre, les portes s'ouvrent, la caméra zoome à l'intérieur et la scène change.
- **L'intérieur : une vue d'ensemble.** Au centre, comme d'habitude, l'Autel du streamer. L'UX de gauche et de droite est à retravailler pour que tout tienne dans un écran : à droite de l'Autel, la liste de **toutes les cartes des participants, côte à côte et assez petites** pour ne pas prendre trop de place.
- **La fermeture :** les portes se referment (même langage visuel que l'ouverture).
- **Le sacrifice anime tout le Temple, pas seulement la carte du streamer.** Une idée par issue, dans le même esprit :
  - **Détruite :** l'Autel du streamer aspire ses cendres (l'animation « Thanos » existante), **et aussi les cendres de chaque carte des viewers** qui se désintègre.
  - **Foil :** la carte du streamer devient foil en premier ; puis la lumière foil émise par sa carte part en **rayons lumineux, de façon un peu erratique, vers chaque carte des viewers** pour les transformer en foil.
  - **Synthétisée, perd sa brillance, transformée, dupliquée, rien :** même principe, la carte du streamer réagit d'abord, puis l'effet se propage visiblement à chaque carte posée. À concevoir ensemble avant de coder.
- **Côté joueur :** sa propre carte subit l'animation de l'issue sur son Autel (déjà branché sur les animations 2D actuelles).

## Mise en œuvre (6 décembre 2026)

- **Base :** `db/neon/011_temple.sql`, séquestre `db/neon/010_escrow.sql`, application d'issue `db/neon/008_altar_outcomes.sql`. Tests : `npm run test:db`.
- **API :** `/api/sets/temple` et `/api/sets/temple/<id>`.
- **Pages :** `/temple` et `/temple/<id>`. Maquette : `design/temple.design`.
- **Bot :** `twitch-bot/season-temple.mjs`. Les répliques par défaut ne sont pas encore modifiables dans l'admin (task-026).
- **Le rituel 3D** sur l'Autel viendra avec les animations (task-024).

## La salle de l'Autel : deux propositions (6 décembre 2026)

Maquette : `design/temple-autel.design`, tirée du prototype `/atelier-temple-autel` (développement). **B retenue par l'utilisateur, avec l'Autel du streamer en satellite pour les joueurs, et intégrée à `/temple/<id>`** (mise en page commune : `assets/css/temple-room.css`).

- **Rôles.** Le joueur n'a que le choix de sa carte, qui apparaît sur son Autel : ni orbes, ni sacrifices récents. Le streamer a son offrande et son réservoir d'orbes de Vaal, sous l'offrande. Tout le monde voit en petit chaque participant et sa carte. Le grand en-tête devient une seule ligne (titre, statut, commandes du streamer) pour que la salle tienne dans un écran.
- **A · l'Assemblée** (`components/temple/TempleAssembly.vue`) : à droite de l'Autel, une colonne de miniatures (illustration encadrée à la couleur du tier, reflet si foil) avec le pseudo ; la carte du joueur est marquée « toi » ; survol = carte en grand.
- **B · les satellites** (`components/temple/TempleSatellites.vue`, idée de l'utilisateur) : chaque participant est un petit Autel en orbite autour du grand, en arrière-plan. Trois orbites concentriques dans la même perspective, légèrement inclinées en sens alternés, tournant lentement ; les satellites du fond sont plus petits et plus sombres. Un nouveau venu rejoint l'orbite la moins remplie (une orbite extérieure s'ouvre à 70 % des intérieures), à la place la plus en avant qui reste visible hors de la silhouette du grand Autel, dans un éclat ; les autres glissent pour garder un espacement égal. Survol : les orbites s'arrêtent, infobulle tier, carte et finition. Clic : la carte en grand. Portes fermées : orbites presque immobiles et rougeoyantes, un sceau sur chaque satellite.

**Intégration de B (6 décembre 2026).**
- Pendant la session, `/temple/<id>` est la salle : une ligne d'état (titre, statut, participants, Copier le lien, et pour le streamer Fermer les portes et Annuler), l'offrande à gauche (et les orbes du streamer dessous), l'Autel et ses satellites sur le reste de l'écran. Après le verdict, la ligne d'état donne l'issue, le mouvement et le décompte ; chaque satellite affiche le sort de sa carte.
- Pour un joueur, son Autel est le grand ; au-dessus plane l'Autel du streamer, plus grand et immobile, socle vide jusqu'au sacrifice (`temple_view` renvoie désormais `openedBy`, le pseudo de celui qui a ouvert la session). Les satellites sont les autres participants.
- Sous 1280 px de large, pas d'orbites : l'Assemblée (proposition A) en grille sous l'Autel.
- Pour essayer seul (développement uniquement) : en streamer (`/auth/dev`), ouvrir une session depuis `/temple`. Dix joueurs de test la rejoignent d'eux-mêmes, un toutes les deux à cinq secondes, chacun avec une de ses cartes ; le lien « dev · +10 joueurs » de la ligne d'état en fait venir dix de plus (jusqu'à 60 comptes de test, créés avec quelques boosters s'il le faut). Ils s'arrêtent dès que les portes se ferment (`server/utils/templeTestCrowd.ts`). En ligne de commande, `COLLECTEUR_ALLOW_TEST_PLAYERS=1 npm run db:test-temple -- 20` remplit d'un coup la session en cours.
- Dans la salle, les messages de confirmation flottent quelques secondes au-dessus de l'Autel sans déplacer la page ; les erreurs restent jusqu'à l'action suivante.
- **Le verdict sur les satellites**, dans le langage et au rythme de l'Autel maître (décidé avec l'utilisateur : même qualité, même type d'animation). Les satellites suivent les signaux de l'Autel 3D (`utils/altar3d/signals.ts` : prêt, rituel, charge, explosion, foil), avec des repères de secours pour le sceau 2D. Chaque petit Autel porte la vraie carte en miniature, avec son vrai rendu foil ou synthétisé. Rien n'est écrit sous les pseudos ; le verdict est dit dans la ligne d'état.
  - **Détruite** : quand la pierre s'ouvre, chaque carte brûle comme celle du streamer (d'un coin à l'autre, par plaques, grisée juste avant de partir) ; chaque plaque devient un grain de poussière de sa couleur, soufflé, puis aspiré en spirale dans la pierre, avalé quand elle claque.
  - **Synthétisée** : pendant la charge, les petits Autels tremblent ; à l'explosion, de vrais éclairs (cœur blanc, halo bleu, ramifications, scintillement) frappent chacun d'eux ; il se brise en éclats flottants dans une brume bleue, sa carte devient synthétisée, et des arcs statiques crépitent ensuite autour.
  - **Foil** : quand la carte devient foil, un faisceau courbe de la lumière du tier bénit chaque petit Autel, qui s'embrase et garde l'éclat.
  - **Transformée** : la carte se retourne sur la nouvelle. **Dupliquée** : une seconde carte se soulève derrière. **Perd sa brillance, rien** : une onde part de la pierre.
  - Performances : positions écrites directement dans les éléments, orbites tracées au redimensionnement, un seul canevas pour tous les effets (poussière en tableaux typés), qui ne dessine que lorsqu'il le faut.
- **Le chargement** : la construction de l'Autel 3D (relief de la pierre, pièces) est découpée pour laisser respirer la page, et les shaders se compilent en arrière-plan quand le navigateur le permet. Rien ne bouge avant que la pierre soit prête : les orbes tombent ensuite dans leur boîte, et les satellites apparaissent un à un.
- **Forcer l'issue (développement uniquement)** : le streamer choisit l'issue dans les préférences de ses orbes (la roue), comme en mode test à l'Autel solo. Le serveur la transmet au tirage pour la seule transaction du sacrifice (`collector.test_outcome`, vérifiée selon la finition ; migration `db/neon/016_temple_room.sql`, qui ajoute aussi `openedBy` à `temple_view`) ; en production, elle est ignorée. **Un sacrifice forcé est une répétition** : tout est calculé, le verdict revient pour les animations, puis la transaction est annulée. Ni orbe ni carte ne bougent, les portes restent fermées ; « Rejouer » (ou recharger la page) permet de recommencer sur la même salle autant de fois qu'on veut.
- Prototype : `/atelier-temple-autel?proposition=b&vue=streamer&etat=ferme` puis `window.__templeVerdict('destroyed')` (`window.__templeSlow = .15` pour ralentir les satellites).
- **L'Autel 3D** : en développement, la salle utilise l'Autel 3D du labo (`/atelier-autel-3d`) et son rituel ; ailleurs, le sceau 2D. Le passage en production de la 3D, avec repli 2D, reste prévu à la fin (task-024). En destruction, la poussière des satellites arrive dans la pierre pendant qu'elle aspire la carte du streamer, avant qu'elle claque (ouverture à 0,7 s, fermeture à 2,5 s).
- Reste : l'entrée par les portes 3D.

## L'entrée par la porte, l'archive, et prêt pour le live (7 décembre 2026)

- **Une seule page** `pages/temple/[[id]].vue` pour `/temple` et `/temple/<id>`, gardée vivante de l'une à l'autre (`definePageMeta({ key: 'temple' })`) : la porte reste en place pendant que la session s'ouvre et qu'on la traverse. La session elle-même est `components/temple/TempleSession.vue`, la porte `components/temple/TempleDoor.vue`.
- **Sans session** : la porte est scellée. Sous la main, elle frémit et lâche un peu de poussière ; chaque poussée la secoue, fait tomber de la poussière et allume un de ses trois sigils (`act('tease')`, `act('push')` dans `utils/labyrinth3d/door.ts`). À la troisième, la session s'ouvre, la salle se monte derrière, la porte s'ouvre et le streamer la traverse. Les autres lisent que le Temple est scellé et trouvent les sessions passées.
- **Session en cours** : `/temple` mène à elle. La porte attend, sigils allumés ; une poussée l'ouvre et on la traverse jusqu'au vrai Autel de la salle. Une fois traversée dans un onglet, on arrive directement dans la salle. Sans connexion : la porte et le bouton Twitch.
- **Session jugée** : sa salle, figée sur le verdict (carte du streamer telle que le sacrifice l'a laissée, chaque satellite dans son sort final, le verdict dans la colonne de gauche).
- **Replis** : sans WebGL, la porte cède la place à un simple panneau avec les mêmes boutons ; avec les animations réduites (réglage du système), pas de porte, et le streamer ouvre sa session depuis la liste.
- **Les répliques du bot** se modifient dans l'admin, vue « Répliques du bot » (task-026).
- **L'Autel 3D en production** est un réglage : `NUXT_PUBLIC_ALTAR_3D=true` sur Vercel (désactivé par défaut ; le sceau 2D sinon, avec les mêmes satellites).
- **Test de bout en bout** : `npm run e2e:temple` (site de développement lancé) joue une session entière à plusieurs comptes et vérifie chaque règle, les notifications du bot et ses répliques. Il passe entièrement.
- **Build de production vérifié** : `npx nuxt build --dotenv .env.neon.local` puis `npm run preview:sets` ; les pages du Temple répondent, les ateliers et la connexion de test n'existent pas, l'ouverture est refusée aux anonymes.
