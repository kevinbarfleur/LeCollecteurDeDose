# Avant / après

Toutes les réécritures proposées selon la charte (`docs/TON.md`) : 362 textes. Les textes absents restent tels quels. Généré par `node tools/wording/review.mjs`.

## about (29)

| Clé | Avant | Après |
|---|---|---|
| `description` | Seuls les exilés les plus endurants survivent au rituel. | Le jeu de cartes des lives des Doseurs. |
| `hero.subtitle` | Une chasse éternelle aux reliques damnées | Le jeu de cartes des lives des Doseurs |
| `rules.title` | Les Règles Sacrées | Les règles |
| `rules.subtitle` | Les lois qui régissent la traque aux reliques | Tout ce qu’il faut savoir pour jouer |
| `rules.button` | Consulter les Règles | Lire les règles |
| `socials.subtitle` | Là où les exilés se regroupent pour pleurer leurs rolls | Là où on se retrouve pour pleurer nos rolls |
| `codex.kicker` | Le Codex du Collecteur | Les règles du jeu |
| `codex.lead` | Bienvenue, exile. Ta mission : rassembler les objets uniques disséminés aux quatre coins de Wraeclast, une relique après l'autre, booster après booster. | Le but : réunir les cartes de tous les objets uniques de Wraeclast, booster après booster. |
| `codex.glory` | La gloire n'attend que ceux qui complètent l'ensemble. | Compléter le Registre, c’est le seul objectif qui compte. |
| `codex.tiers.t0` | Reliques mythiques | Cartes mythiques |
| `codex.tiers.t1` | Reliques légendaires | Cartes légendaires |
| `codex.tiers.t2` | Reliques rares | Cartes rares |
| `codex.tiers.t3` | Reliques courantes | Cartes courantes |
| `codex.relicCount` | {count} reliques au Registre | {count} cartes au Registre |
| `codex.ritualTitle` | Le rituel | Comment ça marche |
| `codex.articles.boosters.title` | Les boosters de reliques | Les boosters |
| `codex.articles.boosters.seasonText` | Tape !boosters dans le chat des Doseurs pour ouvrir tous tes boosters disponibles. Chaque booster contient cinq reliques, dont au moins une de rang T2, T1 ou T0. | Tape !boosters dans le chat des Doseurs pour ouvrir tous tes boosters disponibles. Chaque booster contient cinq cartes, dont au moins une de rang T2, T1 ou T0. |
| `codex.articles.boosters.text` | Offre tes Vaal Orbs au temple de la Dose pour obtenir un booster. Chacun contient cinq reliques : une issue des rangs supérieurs (T2, T1 ou T0), garantie, et quatre autres tirées parmi tous les rangs. Laisse la chance te guider… ou te trahir. | Dépense tes Vaal Orbs sur le stream pour obtenir un booster. Chacun contient cinq cartes : une de rang T2, T1 ou T0, garantie, et quatre autres tirées parmi tous les rangs. La RNG fait le reste. |
| `codex.articles.duplicates.title` | Doublons : le fardeau des exilés | Les doublons |
| `codex.articles.duplicates.text` | Tu peux tirer plusieurs fois la même relique. La première fois, elle est marquée nouvelle et rejoint ta collection ; ensuite, c'est un doublon, preuve de ta persévérance… ou de la cruauté du hasard. | Tu peux tirer plusieurs fois la même carte. La première fois, elle est marquée nouvelle et rejoint ton Coffre ; ensuite, c’est un doublon. Prévois de la place. |
| `codex.articles.completion.title` | L'ascension du collectionneur | Compléter le Registre |
| `codex.articles.completion.seasonText` | Retrouve ta progression dans le Coffre. Chaque relique distincte compte une seule fois, quel que soit le nombre d’exemplaires. | Retrouve ta progression dans le Coffre. Chaque carte distincte compte une seule fois, quel que soit le nombre d’exemplaires. |
| `codex.articles.completion.text` | La complétion s'atteint en trouvant au moins une fois chaque relique unique. Les doublons n'y comptent pas. Les trois premiers exilés à compléter la collection recevront une récompense à la hauteur de leur effort. | Tu complètes la collection en trouvant au moins une fois chaque carte. Les doublons ne comptent pas. Les trois premiers à compléter la collection recevront une récompense. |
| `codex.articles.foils.title` | Les échos scintillants | Les foils |
| `codex.articles.foils.seasonText` | Certaines reliques apparaissent en version foil. Si tu possèdes les deux versions, elles restent regroupées sous la même relique dans ton Coffre. | Certaines cartes existent en version foil. Si tu possèdes les deux versions, elles restent regroupées sous la même carte dans ton Coffre. |
| `codex.articles.foils.text` | Certaines reliques apparaissent en version foil, éclatante et extrêmement rare. Elles ne comptent pas pour la complétion, mais tout exilé le sait : la brillance attire le regard… et l'envie. | Certaines cartes existent en version foil, brillante et très rare. Elles ne comptent pas pour la complétion, mais tout le monde en veut quand même. |
| `codex.articles.march.title` | La marche vers la complétion | Le rythme |
| `codex.articles.march.text` | Tu progresses au rythme de tes boosters, et tu peux utiliser tes Vaal Orbs toutes les 30 minutes sur le stream. Nul ne peut deviner quand une relique mythique se révélera à toi. | Tu avances au rythme de tes boosters, et tu peux utiliser tes Vaal Orbs toutes les 30 minutes sur le stream. Quand tombera ta prochaine T0 ? Personne ne sait. |
| `codex.farewell` | Bonne chance, exile. Que tes boosters regorgent de T0, que tes doublons soient peu nombreux, et que tes reliques foil illuminent ton inventaire. Wraeclast n'attend que ta légende. | Bonne chance, exile. Plein de T0, peu de doublons, et des foils plein ton Coffre. |

## activityLogs (9)

| Clé | Avant | Après |
|---|---|---|
| `title` | Activité des Exilés | Activité des joueurs |
| `empty` | Aucune activité. Les exilés farmment leur dépression. | Aucune activité. Tout le monde farme. |
| `noResults` | Aucune trace de l'exile recherché. | Aucun joueur ni aucune carte ne correspond. |
| `hoursAgo` | Il y a {n}h | Il y a {n} h |
| `watchReplay` | Regarder le sacrifice | Revoir la corruption |
| `noTriggerHistory` | Tu n'as pas encore été touché par le destin des Vaal. | Aucun événement Twitch pour toi pour l’instant. |
| `errors.loadFailed` | Échec du chargement des logs | L’activité n’a pas pu être chargée. Réessaie dans un instant. |
| `errors.realtimeLost` | Connexion temps réel perdue | Connexion en direct perdue |
| `errors.connection` | Erreur de connexion | Erreur de connexion. Réessaie dans un instant. |

## altar (65)

| Clé | Avant | Après |
|---|---|---|
| `title` | L'Autel | L’Autel |
| `subtitle` | Approche, exile… et laisse la corruption juger ta dignité. | Pose une carte, glisse une Vaal Orb dessus. GL. |
| `live.mode` | Rituel de saison | Mode saison |
| `live.notice` | Chaque rituel consomme un orbe. Son résultat est enregistré dans ton Coffre. | Chaque Vaal coûte une orbe, et le résultat est appliqué à ton Coffre. |
| `live.practiceNotice` | Tu peux essayer les rituels avec une copie de tes cartes. | Tu peux t’entraîner sur une copie de tes cartes, sans rien risquer. |
| `live.refresh` | Actualiser la réserve | Actualiser mes orbes |
| `live.replay` | Reconstitution du rituel | Rediffusion |
| `live.replayNotice` | Sélectionne la carte d’origine et pose un orbe pour rejouer le verdict enregistré. | Choisis la carte d’origine et glisse une orbe pour revoir le résultat enregistré. |
| `live.replayAgain` | Rejouer le rituel | Rejouer |
| `practice.subtitle` | Choisis une relique, applique une Vaal Orb et découvre son destin. | Choisis une carte, glisse une Vaal Orb dessus et regarde ce qui arrive. |
| `practice.notice` | Les corruptions permanentes sont en préparation pour PoE 2. Tes essais préservent tes cartes et tes orbes. | Les vraies Vaals arrivent avec PoE 2. En attendant, tes essais ne touchent ni à tes cartes ni à tes orbes. |
| `practice.owned` | {count} reliques distinctes dans ton Coffre | {count} cartes différentes dans ton Coffre |
| `practice.stage` | Cercle de corruption | Autel |
| `practice.empty` | Choisis une offrande | Choisis une carte |
| `practice.apply` | Corrompre la carte | Vaaler la carte |
| `practice.charging` | Corruption en cours… | Vaal en cours… |
| `practice.guide` | Glisse l’orbe sur la carte ou lance le rituel avec le bouton. | Glisse l’orbe sur la carte, ou utilise le bouton. |
| `practice.release` | Relâche l’orbe pour lancer la corruption. | Lâche l’orbe pour vaaler la carte. |
| `practice.trialFoil` | Offrande actuelle · foil obtenue pendant un essai | Carte actuelle · foil obtenue pendant un essai |
| `practice.resetOffering` | Reprendre l’offrande du Coffre | Reprendre la carte du Coffre |
| `closed.title` | L'Autel est Scellé | L’Autel est fermé |
| `closed.description` | Les forces obscures sommeillent… Patiente, exile. L'Autel rouvrira lors de la prochaine session rituelle. | Il rouvrira au prochain live. |
| `closed.hint` | Rejoins le stream pour participer aux prochaines corruptions. | Viens sur le live pour ne pas rater la réouverture. |
| `auth.title` | Prouve ton existence | Connecte-toi pour utiliser l’Autel |
| `auth.description` | Les ténèbres ne reconnaissent que ceux qui osent affronter la vérité. | Il te faut un compte Twitch pour vaaler tes cartes. |
| `auth.button` | Invoquer Twitch | Se connecter avec Twitch |
| `selector.chooseCard` | Choisir une offrande | Choisir une carte |
| `selector.selectCard` | Sélectionne une carte sacrifiable… | Choisir une carte… |
| `selector.remove` | Retirer l'offrande | Retirer la carte |
| `empty` | Dépose une carte sur l'autel… ou retourne pleurer ton absence de loot. | Pose une carte pour commencer. |
| `verdict.emptySocket` | Dépose une carte sur l’Autel | Pose une carte sur l’Autel |
| `verdict.pending` | Corruption en cours… | Vaal en cours… |
| `vaalOrbs.subtitle` | Glisse une Vaal Orb et laisse la corruption te rire au nez. | Glisse une orbe sur ta carte. |
| `vaalOrbs.foilMessage` | ✦ Oseras-tu ? | ✦ Une foil. Sûr de toi ? |
| `vaalOrbs.synthesisedMessage` | ◈ Tu as synthétisé quelque chose... d'autre. | ◈ Synthétisée : elle ne se vaale plus. |
| `vaalOrbs.empty` | Tu n'as plus de Vaal Orbs. Skill issue. | Tu n’as plus de Vaal Orbs. Skill issue. |
| `vaalOrbs.recording` | Sacrifice consigné… | Enregistrement… |
| `vaalOrbs.syncing` | Synchronisation en cours… | Synchronisation… |
| `vaalOrbs.infoModal.title` | Taux de Corruption | Les taux |
| `vaalOrbs.infoModal.message` | Tu croyais vraiment qu'on allait te donner les taux ? Tente ta chance comme un grand avec tes Vaal Orbs. | Tu croyais vraiment qu’on allait te donner les taux ? Vaale comme un grand. |
| `preferences.autoRecordingHint` | Déclenche l'enregistrement lors d'issues… mémorables. | Enregistre automatiquement les résultats rares. |
| `preferences.experimental` | Le pouvoir Vaal est instable. Les résultats, probabilités et effets mutent constamment. | En test : les résultats, les taux et les effets peuvent changer à tout moment. |
| `preferences.forceOutcome` | Forcer l'issue de corruption | Forcer le résultat |
| `preferences.forceOutcomeHint` | Choisis un destin artificiel pour tester les animations. | Choisis le résultat pour tester les animations. |
| `preferences.vaalOrbsHint` | Ajuste ton stock de tentatives désespérées. | Modifie ton nombre de Vaal Orbs. |
| `share.generating` | Invocation du lien… | Création du lien… |
| `offering.title` | Choisis une offrande | Choisis une carte |
| `offering.hint` | Pose une carte sur l'autel, puis glisse une Vaal Orb dessus. La RNG ne rend jamais ce qu'elle prend. | Pose une carte sur l’Autel, puis glisse une Vaal Orb dessus. La RNG ne rend jamais ce qu’elle prend. |
| `chronicle.title` | Sacrifices récents | Dernières Vaals |
| `season.spiralSaveFailed` | La spirale n’a pas répondu. Réessaie : elle ne sera payée qu’une fois. | Ça n’a pas marché. Réessaie, tu ne paieras qu’une fois. |
| `season.spiralReleaseFailed` | La spirale n’a pas répondu. Réessaie. | Ça n’a pas marché. Réessaie. |
| `errors.closed` | Season altar is closed | L’Autel est fermé. |
| `errors.invalidSession` | Invalid altar session | Session de l’Autel invalide. Recharge la page. |
| `errors.invalidRequest` | Invalid corruption request | Demande invalide. Recharge la page. |
| `errors.cardHeld` | Une carte sauvée attend la Vaal : vaale-la d’abord. | Vaale d’abord la carte que le Priest a sauvée. |
| `errors.unavailable` | Unavailable card or Vaal Orb | Cette carte ou cette Vaal Orb n’est plus disponible. |
| `errors.conflict` | Conflicting corruption request | Cette demande entre en conflit avec une Vaal déjà enregistrée. Recharge la page. |
| `errors.adminOnly` | Admin access required | Réservé aux admins. |
| `errors.invalidOutcome` | Invalid corruption result for this card variant | Ce résultat est impossible pour cette finition. |
| `errors.ritualNotFound` | Ritual not found | Vaal introuvable. |
| `test.banner` | Cartes et orbes fictifs · Session privée | Cartes et orbes fictives · Session privée |
| `test.applyOrb` | Appliquer un orbe | Appliquer une orbe |
| `reload.title` | Oups, quelque chose a mal tourné | Quelque chose a planté |
| `reload.message` | Une erreur critique s'est produite lors de la synchronisation. Pour éviter toute corruption de données, veuillez recharger la page. | La synchronisation a échoué. Recharge la page pour ne rien perdre. |
| `reload.action` | Rafraîchir | Recharger la page |

## ascendancy (85)

| Clé | Avant | Après |
|---|---|---|
| `page.loadFailed` | Le Labyrinthe est inaccessible pour le moment. Recharge la page. | Le Labyrinthe n’a pas pu se charger. Recharge la page. |
| `page.chooseFailed` | Le Labyrinthe n’a pas répondu. Réessaie. | Le choix n’est pas passé. Réessaie. |
| `page.login` | Le Labyrinthe ne reçoit que les exilés qu’il connaît. Connecte-toi avec Twitch pour voir tes portes. | Connecte-toi avec Twitch pour voir tes ascendances. |
| `page.loading` | Le Labyrinthe s’éveille… | Chargement du Labyrinthe… |
| `hall.subtitle` | Quatre portes attendent les aspirants. Une seule couronne t’est permise. | Quatre ascendances. Tu n’en portes qu’une à la fois. |
| `hall.blocked` | Une carte est en sursis : rachète-la ou laisse passer le sursis avant de changer. | Une de tes cartes est en sursis : rachète-la ou attends la fin du sursis avant de changer. |
| `hall.altar` | L’Autel de l’Ascendance | Choisir une ascendance |
| `hall.termsLossShield` | Tu perds le pouvoir de {name}, et ton bouclier levé, sans remboursement. | Tu perds le pouvoir de {name} et ton bouclier actif, sans remboursement. |
| `hall.notYet` | Pas encore | Annuler |
| `hall.take` | Prendre cette couronne | Prendre cette ascendance |
| `list.vaalPriest.power` | Des orbes en plus chaque jour. Une carte détruite à l’Autel passe en sursis : rachète-la, et elle retourne aussitôt sous la Vaal. | Des orbes en plus chaque jour. Quand l’Autel détruit une de tes cartes, tu as quelques minutes pour la racheter et la revaaler. |
| `list.vaalPriest.feat` | Corrompre {target} cartes à l’Autel | Vaaler {target} cartes à l’Autel |
| `list.vaalPriest.hint` | Le sang de Vaal ne répond qu’à ceux qui le versent sans compter. | Vaale. Beaucoup. Non, plus que ça. |
| `list.perandusGambler.power` | Une machine qui avale des orbes et recrache le reste : orbes, boosters, cartes, foils… ou rien. Le gros lot existe. | Une machine à sous : tu mises des orbes, elle rend des orbes, des boosters, des cartes, des foils, rien, ou pire. Le gros lot existe, paraît-il. |
| `list.perandusGambler.feat` | Poser {target} foils à l’Autel, quel que soit le verdict | Vaaler {target} foils à l’Autel, peu importe le résultat |
| `list.perandusGambler.hint` | Les coffres de Perandus s’ouvrent à ceux qui misent leur plus bel éclat. | Mets tes foils sur l’Autel. Oui, tes foils. |
| `list.karuiGuardian.power` | Un bouclier des ancêtres : la prochaine destruction, ou la prochaine perte de brillance, devient « rien ». À l’Autel comme dans le chat. | Un bouclier : ta prochaine carte détruite ou foil perdue est annulée. À l’Autel comme dans le chat. |
| `list.karuiGuardian.hint` | Les ancêtres veillent sur ceux qui n’ont jamais osé. | Ne touche pas à l’Autel. Longtemps. |
| `list.kalguuranExplorer.power` | Des paquets de runes et un livre de recettes : garder une carte, la dupliquer, ou provoquer le destin. | Achète des paquets de runes, dépense-les en recettes : protéger une carte, la dupliquer, ou tenter un tirage au hasard. |
| `list.kalguuranExplorer.hint` | Les routes de Kalguur ne s’ouvrent qu’à ceux qui ont commercé avec d’autres exilés. | Échange des cartes. Avec des vrais gens. |
| `door.sealedTrial` | Épreuve scellée | Verrouillée |
| `door.nameless` | Porte sans nom | Ascendance inconnue |
| `crown.take` | Prendre une couronne | Choisir une ascendance |
| `crown.leavingPowerAndShield` | et son pouvoir, avec ton bouclier levé, sans remboursement | et son pouvoir, et ton bouclier actif, sans remboursement |
| `crown.notYet` | Pas encore | Annuler |
| `crown.confirmTake` | Prendre la couronne | Choisir · gratuit |
| `gate.label` | Le Labyrinthe est scellé | Le Labyrinthe est fermé |
| `gate.title` | Les portes sont scellées | Labyrinthe fermé |
| `gate.text` | Izaro ne reçoit que les aspirants qui ont arraché {percent} du registre de la saison. Reviens avec des reliques : les portes te reconnaîtront. | Il faut {percent} du Registre de la saison pour entrer. Reviens quand ton Coffre sera plus rempli. |
| `gate.registry` | {registry} / {needed} du registre | {registry} / {needed} du Registre |
| `altarNote.savedTitle` | Sauvée de la spirale | Carte sauvée |
| `altarNote.savedLine` | {name} attend la Vaal. | {name} doit être revaalée. |
| `altarNote.savedHelp` | C’est la seule carte que tu peux vaaler tant qu’elle n’est pas repassée sous la Vaal : glisse une orbe sur elle. | Tant qu’elle n’est pas revaalée, c’est la seule carte que tu peux vaaler. Glisse une orbe dessus. |
| `altarNote.shieldHeld` | Le bouclier des ancêtres a tenu. | Le bouclier Karui a tenu. |
| `altarNote.shieldBlocked.loseFoil` | La perte de brillance devient « rien », et le bouclier tombe. | La perte de la foil est annulée, le bouclier est consommé. |
| `altarNote.shieldBlocked.destroyed` | La destruction devient « rien », et le bouclier tombe. | La destruction est annulée, le bouclier est consommé. |
| `altarNote.wardBlocked.loseFoil` | La perte de brillance devient « rien » ; le sceau s’est brisé. | La perte de la foil est annulée, le sceau est brisé. |
| `altarNote.wardBlocked.destroyed` | La destruction devient « rien » ; le sceau s’est brisé. | La destruction est annulée, le sceau est brisé. |
| `altarNote.released` | Tu l’as laissée partir : la destruction est définitive. | Tu l’as laissée partir. Elle est détruite pour de bon. |
| `altarNote.notHeld` | La spirale n’a rien retenu cette fois : la destruction est définitive. | Pas de sursis cette fois : la carte est détruite pour de bon. |
| `altarNote.shieldUp` | Bouclier levé : une destruction ou une perte de brillance deviendra « rien ». | Bouclier actif : la prochaine destruction ou perte de foil sera annulée. |
| `book.said.missed` | Le destin n’a rien trouvé à prendre | Aucune carte concernée |
| `book.result` | Les runes ont parlé | Dans le paquet |
| `book.engrave` | Graver | Fabriquer |
| `gambler.gain.missed` | Rien à prendre, pour cette fois. | Aucune carte concernée. |
| `gambler.rolling` | Les rouages tournent… | Ça tourne… |
| `gambler.welcome` | Approche, exilé | Faites vos jeux |
| `gambler.fine` | Les chances sont celles du moment : la maison peut changer sa table, jamais pour payer plus que la mise en moyenne. | Les chances peuvent changer. En moyenne, la machine rend moins que la mise : la maison gagne toujours. |
| `karui.raisedText` | Depuis le {since}. La prochaine destruction, ou la prochaine perte de brillance, deviendra « rien » : à l’Autel comme dans le chat. Il ne s’use qu’en servant. | Actif depuis le {since}. Ta prochaine carte détruite ou foil perdue sera annulée, à l’Autel comme dans le chat. Il n’expire pas. |
| `karui.offer` | Pour {cost} orbes, les ancêtres se lèvent devant tes cartes. Le bouclier tient jusqu’à la première menace, sans limite de temps. Il ne rend pas les bonnes issues plus probables. | {cost} orbes : ta prochaine carte détruite ou foil perdue est annulée, à l’Autel comme dans le chat. Pas de limite de temps. Ça ne change pas tes chances, juste la casse. |
| `priest.bonusText` | chaque jour, ajoutées à ta première réclamation ({command}). | chaque jour, ajoutées à ton premier {command}. |
| `priest.reprieveText` | Quand l’Autel détruit une de tes cartes, elle n’est pas perdue tout de suite. Rachète-la : elle retourne aussitôt sous la Vaal, avec ses vraies chances. | Quand l’Autel détruit une de tes cartes, tu as quelques minutes pour la racheter. Elle retourne alors sous la Vaal, avec les chances normales. |
| `priest.waiting` | {card} attend ton jugement · {clock} | {card} est en sursis · {clock} |
| `priest.calm` | Aucune carte n’attend : l’Autel n’a rien pris récemment. | Aucune carte en sursis. |
| `spiral.destroyed` | vient d’être détruite… mais la spirale la retient encore. | vient d’être détruite. Tu peux encore la sauver. |
| `spiral.text` | Sauve-la : elle revient sur l’Autel et retourne sous la Vaal. D’ici là, elle sera la seule carte que tu pourras vaaler, même si tu quittes la page. Si la Vaal la détruit encore, la spirale te la proposera de nouveau. | Si tu la sauves, elle revient sur l’Autel et tu dois la revaaler : d’ici là, c’est la seule carte que tu peux vaaler, même si tu quittes la page. Si elle est encore détruite, tu pourras de nouveau la sauver. |
| `spiral.saving` | La spirale tourne… | Un instant… |
| `stage.building` | Construction de la scène… | Chargement de la scène… |
| `stage.failed` | La scène n’a pas pu se construire : {error} | La scène n’a pas pu se charger : {error} |
| `maze.invite.return` | Clique ta porte pour retourner derrière elle. | Clique ta porte pour revenir à ton pouvoir. |
| `maze.invite.take` | Clique la porte pour prendre sa couronne · ton premier choix est gratuit. | Clique la porte pour choisir cette ascendance · ton premier choix est gratuit. |
| `maze.idle` | Quatre portes attendent les aspirants : chacune s’ouvre à qui a accompli son exploit. Approche une porte pour lire son inscription. | Quatre ascendances, une par porte. Chacune se débloque avec son exploit. Survole une porte pour en savoir plus. |
| `maze.failed` | Le Labyrinthe n’a pas pu se dresser sur cet appareil. | Le Labyrinthe ne s’affiche pas sur cet appareil. |
| `power.gain.dulled` | {name} perd son éclat | {name} n’est plus foil |
| `power.failed.spin` | La machine s’est grippée. Réessaie : la mise ne sera prise qu’une fois. | Ça n’a pas marché. Réessaie, tu ne paieras qu’une fois. |
| `power.failed.pack` | Le paquet n’a pas pu s’ouvrir. Réessaie : il ne sera payé qu’une fois. | Le paquet ne s’est pas ouvert. Réessaie, tu ne paieras qu’une fois. |
| `power.failed.craft` | La recette n’a pas pris. Réessaie : les runes ne seront dépensées qu’une fois. | La recette n’a pas marché. Réessaie, tes runes ne partiront qu’une fois. |
| `power.failed.shield` | Les ancêtres n’ont pas répondu. Réessaie : le bouclier ne sera payé qu’une fois. | Ça n’a pas marché. Réessaie, tu ne paieras qu’une fois. |
| `power.engraved` | Gravé dans le livre | Recette utilisée |
| `power.table` | La table de la maison | Table des gains |
| `power.tableFine` | Les chances du moment. La maison peut changer sa table, jamais pour rendre plus que la mise en moyenne. | Les chances peuvent changer. En moyenne, la machine rend moins que la mise : la maison gagne toujours. |
| `power.spoken` | La roue a parlé | Résultat |
| `power.gamblerIdle` | Approche, exilé. Une partie coûte {cost} orbes : clique le cœur de la roue ou tire le levier. Survole une case pour lire son gain dans la table. | Une partie coûte {cost} orbes. Clique le centre de la roue ou tire le levier. Survole une case pour voir son gain. |
| `power.reservoir` | Une orbe sur le livre : {runes} · {cost} orbes | Paquet : {runes} pour {cost} orbes |
| `power.engraving` | Le livre grave la recette… | Fabrication… |
| `power.waking` | Les runes s’éveillent… | Ouverture du paquet… |
| `power.explorerIdle` | Glisse une Vaal Orb sur le livre : il s’ouvre sur {runes}. Grave-les ensuite pour garder une carte, la dupliquer, ou provoquer le destin. | Glisse une Vaal Orb sur le livre pour ouvrir un paquet de {runes}. Dépense-les ensuite en recettes : protéger une carte, la dupliquer, ou tenter ta chance. |
| `power.karuiAsleep` | Les ancêtres dorment | Aucun bouclier |
| `power.karuiRaised` | Depuis le {since}. La prochaine destruction, ou la prochaine perte de brillance, deviendra « rien », à l’Autel comme dans le chat. | Actif depuis le {since}. Ta prochaine carte détruite ou foil perdue sera annulée, à l’Autel comme dans le chat. |
| `power.karuiOffer` | Pour {cost} orbes, les gardiens se lèvent devant tes cartes jusqu’à la première menace, sans limite de temps. | {cost} orbes : ta prochaine carte détruite ou foil perdue est annulée, à l’Autel comme dans le chat. Pas de limite de temps. |
| `power.spiralText` | À l’Autel, quand la Vaal détruit une de tes cartes, la spirale la retient {minutes} minutes : sauve-la pour {cost} orbes, et elle retourne sous la Vaal. Tant qu’elle n’y est pas repassée, c’est la seule carte que tu peux vaaler. | À l’Autel, quand la Vaal détruit une de tes cartes, tu as {minutes} minutes pour la sauver contre {cost} orbes. Elle revient alors sur l’Autel, et tu dois la revaaler avant toute autre carte. |
| `power.priestBonus` | Et chaque jour, +{bonus} orbes à ta première réclamation ({command}). | Et chaque jour, +{bonus} orbes sur ton premier {command}. |
| `power.held` | {name} attend la Vaal sur l’Autel. | {name} t’attend sur l’Autel pour être revaalée. |
| `power.inSpiral` | {name} est dans la spirale : la sauver se décide à l’Autel. | {name} est en sursis : va à l’Autel pour la sauver. |
| `errors.ascendancies.held` | Une carte sauvée attend la Vaal : vaale-la d’abord. | Tu dois d’abord revaaler ta carte sauvée. |

## auth (2)

| Clé | Avant | Après |
|---|---|---|
| `login` | Se manifester | Se connecter |
| `logout` | Disparaître | Se déconnecter |

## bot (4)

| Clé | Avant | Après |
|---|---|---|
| `commands.emptyReserve` | Ta réserve contient 0 orbe de Vaal. Utilise !boosters pour commencer ta collection. | Tu n’as encore rien. Tape !boosters pour commencer ta collection. |
| `commands.summary` | {login} · {cards} cartes, dont {foils} brillantes{packs} · {orbs} orbes de Vaal. | {login} · {cards} cartes, dont {foils} foils{packs} · {orbs} orbes de Vaal. |
| `commands.altar` | Pour appliquer un orbe à une carte, ouvre l’Autel : {url} | Pour vaaler une carte, c’est sur l’Autel : {url} |
| `boosters.foils` | , dont {count} brillante \| , dont {count} brillantes | , dont {count} foil \| , dont {count} foils |

## cards (5)

| Clé | Avant | Après |
|---|---|---|
| `tierNames.t0` | Relique mythique | Carte mythique |
| `tierNames.t1` | Relique légendaire | Carte légendaire |
| `tierNames.t2` | Relique rare | Carte rare |
| `tierNames.t3` | Relique courante | Carte courante |
| `stack.variations.synthesised` | Synthesised | Synthétisée |

## catalogue (13)

| Clé | Avant | Après |
|---|---|---|
| `title` | Le Registre des Âmes | Le Registre |
| `subtitle` | Admire ces reliques… puis accepte que tu ne les posséderas probablement jamais, exile. | Toutes les cartes de la saison. Tu ne les auras pas toutes, mais tu peux rêver. |
| `search.placeholder` | Fouille les abysses… | Chercher une carte… |
| `filters.categories` | Catégories d'objets… | Catégories d’objets… |
| `empty` | Aucune carte n'a daigné répondre à ton appel, pauvre exile. | Aucune carte ne correspond. |
| `loading` | Chargement du registre des âmes… | Chargement… |
| `auth.title` | Prouve ton existence | Connecte-toi pour voir tes cartes |
| `auth.description` | Les ténèbres n'accordent audience qu'aux identités vérifiées. | Tu verras ce que tu as déjà et ce qu’il te manque. |
| `auth.button` | Invoquer Twitch | Se connecter avec Twitch |
| `vault.sealOwned` | reliques arrachées | cartes trouvées |
| `vault.sealGuest` | reliques à arracher | cartes à trouver |
| `vault.guest` | Connecte-toi pour voir ce que tu as déjà arraché, et tout ce qu'il te reste à souffrir. | Connecte-toi pour voir ce que tu as déjà, et tout ce qu’il te reste à farmer. |
| `setError` | Le catalogue de ce set est indisponible. | Cette édition du Registre n’a pas pu être chargée. Réessaie dans un instant. |

## collection (18)

| Clé | Avant | Après |
|---|---|---|
| `title` | Ma Collection | Mon Coffre |
| `subtitle` | Les reliques que tu as arrachées à la douleur de Wraeclast. | Tout ce que tu as looté. Doublons compris. |
| `auth.title` | Prouve ton existence | Connecte-toi pour voir ton Coffre |
| `auth.description` | Les ténèbres n'accordent rien à ceux qui ne s'affichent pas. | Tes cartes sont liées à ton compte Twitch. |
| `auth.button` | Invoquer Twitch | Se connecter avec Twitch |
| `filters.showDuplicates` | Révéler les duplicatas | Afficher les doublons |
| `filters.resultCount` | {count} reliques affichées | {count} cartes affichées |
| `empty` | Ton inventaire est aussi vide que tes résistances. Retourne farmer, exile. | Rien ici. Aussi vide que tes résistances. Tape !boosters pendant le live. |
| `loading` | Chargement de ta collection maudite… | Chargement de ton Coffre… |
| `history.title` | Historique des Boosters | Historique des boosters |
| `vault.sheet` | Fiche de l'exilé | Ton profil |
| `vault.relics` | Reliques | Cartes |
| `vault.recent` | Dernières arrachées | Derniers drops |
| `vault.recentEmpty` | Aucun booster ouvert. Le stream t'attend, exile. | Aucun booster ouvert. Tape !boosters pendant le live. |
| `vault.seasonLoadError` | Ton coffre n’a pas pu être chargé. Réessaie dans un instant. | Ton Coffre n’a pas pu être chargé. Réessaie dans un instant. |
| `vault.missing` | Ce qu'il te manque | Ce qu’il te manque |
| `vault.tabAll` | Tout le coffre | Tout le Coffre |
| `vault.tabsLabel` | Onglets du coffre | Onglets du Coffre |

## common (9)

| Clé | Avant | Après |
|---|---|---|
| `loading` | Chargement des ténèbres… | Chargement… |
| `search` | Rechercher dans le néant… | Rechercher… |
| `noResults` | Aucun résultat dans les abysses | Aucun résultat |
| `unknownCard` | Reliques non identifiées | Carte non identifiée |
| `clickToReveal` | Cliquez pour révéler des indices | Clique pour voir les indices |
| `reloadModal.title` | Oups, quelque chose a mal tourné | Quelque chose a planté |
| `reloadModal.hint` | Ne t'inquiète pas, tes données sont en sécurité. Il suffit juste de rafraîchir la page pour repartir sur de bonnes bases. | Tes cartes ne sont pas perdues. Recharge la page pour repartir. |
| `reloadModal.reload` | Rafraîchir | Recharger |
| `sync.syncing` | Synchronisation... | Synchronisation… |

## errorPage (4)

| Clé | Avant | Après |
|---|---|---|
| `title` | Le chemin se perd | Page indisponible |
| `forbidden` | Cette porte ne s’ouvre pas pour toi. | Accès refusé. Cette page est réservée aux admins. |
| `unavailable` | Le site reprend son souffle. Réessaie dans un instant. | Le site ne répond pas pour le moment. Réessaie dans un instant. |
| `generic` | Quelque chose s’est brisé de notre côté. Réessaie, et si ça recommence, préviens le streamer. | Quelque chose a planté de notre côté. Réessaie, et si ça recommence, préviens le streamer. |

## home (19)

| Clé | Avant | Après |
|---|---|---|
| `hero.description` | Récolte les reliques maudites de Wraeclast. Chaque carte porte une malédiction, chaque drop un mensonge de la RNG. | Des cartes Path of Exile à collectionner pendant les lives des Doseurs. Tu ouvres des boosters, tu vaales tes cartes, la RNG fait le reste. |
| `hero.highlight` | Quel trésor… ou quelle déception t'attend ? | Spoiler : surtout des doublons. |
| `cta.collection` | Voir ma Collection | Voir mon Coffre |
| `path.title` | Le chemin de l'exilé | Comment ça marche |
| `path.open.text` | Chaque relique rejoint ton coffre, doublons compris. Rien ne se perd, tout se collectionne. | Chaque carte va dans ton Coffre, doublons compris. Rien ne se perd, tout se collectionne. |
| `path.corrupt.title` | Corromps à l'Autel | Corromps à l’Autel |
| `path.corrupt.link` | Approcher l'Autel | Aller à l’Autel |
| `chronicle.title` | Chronique de l'Autel | Dernières corruptions |
| `chronicle.seasonEmpty` | Aucun sacrifice enregistré pour la saison Path of Exile 2. | Aucune corruption cette saison pour l’instant. |
| `chronicle.replay` | Revoir le sacrifice | Revoir la corruption |
| `chronicle.empty` | L'Autel est silencieux… pour l'instant. | Personne n’est encore passé à l’Autel. |
| `chronicle.emptyLink` | Sois le premier à saigner | Aller à l’Autel |
| `registry.caption` | reliques | cartes |
| `registry.title` | {count} reliques dorment dans le Registre. | {count} cartes à collectionner cette saison. |
| `registry.subtitle` | {count} sont de rang T0. Combien en as-tu arrachées ? | Dont {count} en T0. Tu en as combien ? |
| `season.title` | Les reliques | Les cartes |
| `season.description` | Ouvre tes boosters sur Twitch, complète ton coffre et tente la corruption à l’Autel. | Des cartes Path of Exile 2 à collectionner pendant les lives des Doseurs. Tu ouvres des boosters, tu vaales tes cartes, la RNG fait le reste. |
| `season.steps.vault.title` | Retrouve tes reliques | Retrouve tes cartes |
| `season.steps.corrupt.link` | Approcher l’Autel | Aller à l’Autel |

## ladder (20)

| Clé | Avant | Après |
|---|---|---|
| `title` | Classement des Exilés | Classement |
| `subtitle` | Les noms gravés dans la pierre : les collectionneurs les plus acharnés de Wraeclast. | Les plus gros collectionneurs de la saison. |
| `loading` | Invocation des âmes errantes... | Chargement… |
| `empty` | Aucun exilé n'a encore foulé ces terres. | Personne au classement pour l’instant. |
| `emptyFiltered` | Aucun exilé ne correspond à tes critères. Assouplis ta recherche. | Aucun joueur ne correspond. Élargis ta recherche. |
| `search.placeholder` | Traquer un exilé... | Chercher un joueur… |
| `filters.hasFoilsDesc` | Exilés possédant au moins une foil | Joueurs avec au moins une foil |
| `filters.hasT0Desc` | Exilés possédant des cartes légendaires | Joueurs avec au moins une carte T0 |
| `stats.players` | Exilés | Joueurs |
| `columns.player` | Exilé | Joueur |
| `columns.relics` | Reliques par rang | Cartes par rang |
| `myPlace` | Ta place au Panthéon | Ta place |
| `outOf` | sur {count} exilés | sur {count} joueurs |
| `roll` | Registre des noms | Classement complet |
| `errorTitle` | Les noms se sont effacés | Classement indisponible |
| `errorText` | Le Panthéon n'a pas répondu. La pierre est capricieuse ; réessaie dans un instant. | Le classement n’a pas pu être chargé. Réessaie dans un instant. |
| `waitingTitle` | Le Panthéon attend ses premiers noms | Personne au classement pour l’instant |
| `waitingText` | Aucun exilé n'a encore gravé son nom ici. Les boosters tombent pendant les lives : ta première relique fera de toi une légende… ou une statistique. | Les boosters tombent pendant les lives. Ta première carte fera de toi une légende. Ou une statistique. |
| `seasonText` | Retrouve les reliques de Path of Exile 2 dans le Registre et suis ta progression dans ton coffre. | Retrouve les cartes de Path of Exile 2 dans le Registre et suis ta progression dans ton Coffre. |
| `unknownPlayer` | Unknown | Inconnu |

## legal (4)

| Clé | Avant | Après |
|---|---|---|
| `title` | Mentions Légales | Mentions légales |
| `disclaimer.text` | Ce site est un fansite non officiel dédié à Path of Exile. Il n'est ni affilié ni approuvé par Grinding Gear Games. Pure dévotion de fans, pur cope. | Ce site est un fansite non officiel de Path of Exile. Il n’est ni affilié à Grinding Gear Games, ni approuvé par Grinding Gear Games. Juste des fans, et pas mal de cope. |
| `trademarks.text` | Path of Exile® est une marque de Grinding Gear Games. Tous les éléments associés leur appartiennent. Nous ne faisons que vénérer leurs créations dans les ténèbres. | Path of Exile® est une marque de Grinding Gear Games. Tous les éléments associés leur appartiennent. |
| `liability.text` | Les informations ici présentes sont récréatives, parfois maudites, souvent inutiles. Utilise ce site à tes risques et périls. | Les informations de ce site sont là pour le jeu, sans garantie. Tu l’utilises à tes risques et périls. |

## maintenance (1)

| Clé | Avant | Après |
|---|---|---|
| `text` | Le royaume est fermé temporairement. Reviens dans quelques instants. | Le site est en maintenance. Reviens dans quelques instants. |

## meta (8)

| Clé | Avant | Après |
|---|---|---|
| `description` | Collection de reliques corrompues de Path of Exile pour Twitch | Des cartes Path of Exile à collectionner pendant les lives Twitch des Doseurs. |
| `home.title` | Le Collecteur de Dose - Accueil | Accueil · Le Collecteur de Dose |
| `collection.title` | Ma Collection Maudite - Le Collecteur de Dose | Coffre · Le Collecteur de Dose |
| `catalogue.title` | Registre des Âmes Perdues - Le Collecteur de Dose | Registre · Le Collecteur de Dose |
| `altar.title` | Autel de la Corruption - Le Collecteur de Dose | Autel · Le Collecteur de Dose |
| `about.title` | À propos - Le Collecteur de Dose | À propos · Le Collecteur de Dose |
| `replay.title` | Replay des Sacrifices - Le Collecteur de Dose | Replay · Le Collecteur de Dose |
| `ladder.title` | Classement des Exilés - Le Collecteur de Dose | Classement · Le Collecteur de Dose |

## nav (2)

| Clé | Avant | Après |
|---|---|---|
| `collection` | Ma Collection | Mon Coffre |
| `home` | Retour au Seuil | Accueil |

## noBalls (4)

| Clé | Avant | Après |
|---|---|---|
| `seal.label` | Vaal or No Balls : {level}, {points} sur 100. Lire le sceau | Vaal or No Balls : {level}, {points} sur 100. Voir le détail |
| `detail.chooseOffering` | Choisir une offrande | Choisir une carte |
| `detail.text.ritual` | Le rituel a retiré {count} point. Même détruite, ton offrande compte. \| Le rituel a retiré {count} points. Même détruite, ton offrande compte. | Ta Vaal a retiré {count} point. Même détruite, ta carte compte. \| Ta Vaal a retiré {count} points. Même détruite, ta carte compte. |
| `detail.text.ritualNothing` | Ta jauge était déjà à zéro : le rituel n’avait rien à retirer. | Ta jauge était déjà à zéro : ta Vaal n’avait rien à retirer. |

## sorting (2)

| Clé | Avant | Après |
|---|---|---|
| `rarityAsc` | Rareté (les plus précieuses en premier) | Rareté (T0 d’abord) |
| `rarityDesc` | Rareté (les plus déprimantes en premier) | Rareté (T3 d’abord) |

## temple (36)

| Clé | Avant | Après |
|---|---|---|
| `subtitle` | Le streamer ouvre son Temple. Chacun pose une carte, et tous subissent le sort de la sienne. | Tu poses une carte, le streamer vaale la sienne. Ce qui arrive à sa carte arrive à la tienne. |
| `roomSubtitle` | Pose ta carte sur l’Autel du streamer. Ce que subit la sienne, la tienne le subira. | Pose une carte. Ce qui arrive à celle du streamer arrive à la tienne. |
| `unreachable` | Le Temple est inaccessible pour le moment. Recharge la page. | Impossible de charger le Temple. Recharge la page. |
| `outcomes.foil` | Devient foil | Foil |
| `outcomes.lose_foil` | Perd sa brillance | Foil perdu |
| `movements.burn.label` | Tout brûle | Tout est détruit |
| `movements.double.label` | Tout se double | Tout est dupliqué |
| `status.resolved` | Verdict rendu | Session terminée |
| `errors.doorsClosed` | Les portes du Temple sont fermées. | Les portes sont fermées : tu ne peux plus poser ni retirer de carte. |
| `errors.cardUnavailable` | Cette carte n’est plus disponible dans ton coffre. | Cette carte n’est plus dans ton Coffre. |
| `errors.cannotClose` | Les portes ne peuvent plus être fermées. | Cette session ne peut plus être fermée. |
| `errors.cannotCancel` | Le sacrifice a déjà eu lieu : la session ne peut plus être annulée. | La carte du streamer est déjà vaalée : trop tard pour annuler. |
| `errors.closeFirst` | Ferme les portes avant le sacrifice. | Ferme les portes avant de vaaler ta carte. |
| `errors.noVaalOrb` | Il te faut une orbe de Vaal pour le sacrifice. | Il te faut une Vaal Orb. Tape !vaals dans le chat. |
| `errors.alreadyResolved` | Le verdict a déjà été rendu. | Cette session est déjà terminée. |
| `errors.refused` | Action refusée par le Temple. | Action refusée. Recharge la page. |
| `door.sealedHost` | Le Temple est scellé. Pousse la porte pour l’ouvrir. | Le Temple est fermé. Pousse la porte pour ouvrir une session. |
| `door.sealed` | Le Temple est scellé. Le streamer l’ouvrira en live, le lien arrivera dans le chat. | Le Temple est fermé. Le streamer l’ouvre en live, le lien arrivera dans le chat. |
| `door.closed` | Les portes sont fermées : plus personne ne peut poser. Pousse la porte pour assister au verdict. | Les portes sont fermées : plus personne ne pose. Pousse la porte pour voir le résultat. |
| `session.withdrawn` | Ta carte est revenue dans ton coffre. | Ta carte est revenue dans ton Coffre. |
| `session.doorsClosed` | Les portes sont fermées. Glisse une orbe de Vaal sur ta carte pour le sacrifice. | Portes fermées. Glisse une orbe sur ta carte pour la vaaler. |
| `session.sacrificeFailed` | Le sacrifice n’a pas abouti. Réessaie : il ne sera appliqué qu’une fois. | Ça n’a pas marché. Réessaie, tu ne paieras qu’une fois. |
| `session.hint.host` | Choisis ta carte. Quand tu as assez attendu, ferme les portes, puis glisse une orbe de Vaal dessus : toutes les cartes posées subiront le même sort. | Choisis ta carte. Ferme les portes quand tu veux, puis glisse une orbe dessus : toutes les cartes posées prennent le même résultat. |
| `session.hint.closed` | Les portes sont fermées : ta carte est scellée sur l’Autel. Elle attend la Vaal du streamer. | Portes fermées : ta carte est bloquée sur l’Autel jusqu’à la Vaal du streamer. |
| `session.hint.resolved` | Le verdict est rendu : ta carte a subi le sort de celle du streamer. | C’est joué : ta carte a pris le même résultat que celle du streamer. |
| `session.hint.open` | Pose une carte sur l’Autel : elle rejoint le Temple. La pose est gratuite, ta carte est mise de côté jusqu’au verdict, et aucune protection ne joue ici : ni bouclier, ni sursis, ni Atlas. | Pose une carte sur l’Autel. C’est gratuit, elle reste bloquée jusqu’au résultat, et rien ne la protège : ni ascendance, ni Atlas. |
| `session.roomLine.closedHost` | Fermée à {time} · tes orbes s’éveillent : glisse-en une sur ta carte | Fermée à {time} · glisse une orbe sur ta carte |
| `session.roomLine.sameFate` | une carte a subi le même sort \| {count} cartes ont subi le même sort | même résultat pour une carte posée \| même résultat pour {count} cartes posées |
| `session.sacrifice` | Le sacrifice | La Vaal du streamer |
| `session.ashes` | La carte du streamer est partie en cendres. | La carte du streamer a été détruite. |
| `session.fates` | Le sort de chaque carte · {count} | Résultat par carte · {count} |
| `assembly.title` | L’Assemblée | Participants |
| `assembly.lead.open` | Ce que subira la carte du streamer, chacune de ces cartes le subira. | Ce qui arrive à la carte du streamer arrivera à chacune de ces cartes. |
| `assembly.lead.closed` | Les portes sont fermées : chaque carte est scellée sur l’Autel. | Portes fermées : les cartes sont bloquées jusqu’au résultat. |
| `assembly.lead.resolved` | Le sort de chaque carte. | Le résultat de chaque carte. |
| `satellites.secretHint` | Elle se révèle au sacrifice. Ce qu’elle subira, la tienne le subira. | Tu la verras quand il la vaalera. Ce qui lui arrive arrivera à la tienne. |

## trades (2)

| Clé | Avant | Après |
|---|---|---|
| `errors.notEnoughRegistry` | Il faut posséder une plus grande part du registre pour échanger. | Il te faut une plus grande part du Registre pour échanger. |
| `errors.cardDoesNotFit` | Cette carte ne convient pas : il faut un doublon standard du même tier. | Cette carte ne convient pas : il faut un doublon standard du même rang. |

## vaalOutcomes (21)

| Clé | Avant | Après |
|---|---|---|
| `nothing.shareTitle` | Rituel inutile | Rien du tout |
| `nothing.shareText` | La corruption a haussé les épaules. Skill issue. | La Vaal n’a rien fait. Même pas une brick. |
| `nothing.shareLinkText` | Voir le néant | Voir la Vaal |
| `foil.shareTitle` | Éclat improbable ! | Foil ! |
| `foil.shareText` | Ta carte rayonne d'un éclat anormal. Sans doute un bug de la RNG. | Ta carte est devenue foil. Sûrement un bug de la RNG. |
| `foil.shareLinkText` | Contempler le miracle | Voir la foil |
| `destroyed.shareTitle` | Offrande consumée | Carte détruite |
| `destroyed.shareText` | Les ténèbres ont dévoré ta carte. Classique Wraeclast. | Ta carte est partie en fumée. Classique. |
| `destroyed.shareLinkText` | Voir la tragédie | Voir les dégâts |
| `transform.shareTitle` | Mutation capturée | Carte transformée |
| `transform.shareText` | La carte a muté en quelque chose d'inattendu. Cope. | Ta carte est devenue une autre carte. Cope. |
| `transform.shareLinkText` | Observer la mutation | Voir la nouvelle carte |
| `duplicate.shareTitle` | Duplication impossible ! | Dupliquée ! |
| `duplicate.shareText` | RNGesus a décidé de t'offrir une copie. Ne t'habitue pas. | RNGesus t’offre une copie. Ne t’habitue pas. |
| `duplicate.shareLinkText` | Revivre le miracle | Voir le doublon |
| `synthesised.shareTitle` | SYNTHESISED ! | Synthétisée ! |
| `synthesised.shareText` | Ta carte foil a été corrompue en quelque chose... d'autre. | Ta foil est devenue synthétisée. Plus haut, ça n’existe pas. |
| `synthesised.shareLinkText` | Admirer la synthèse | Voir la carte |
| `lose_foil.label` | Perte du Foil | Foil perdu |
| `lose_foil.shareTitle` | Foil perdu... | Foil perdu |
| `lose_foil.shareText` | La corruption a aspiré l'éclat de ta carte. Elle redevient banale. La RNG reprend ce qu'elle donne. | Ta foil redevient une carte standard. La RNG reprend ce qu’elle donne. |
