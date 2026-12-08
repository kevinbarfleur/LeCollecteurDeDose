# Les textes du site (wordings)

Tous les textes que voit une personne sur le site de saison viennent d'un seul dictionnaire. Aucun n'est écrit dans le code. Changer un wording, c'est changer une ligne du dictionnaire : la page, le serveur et les tests suivent.

## Où sont les textes

- **Le dictionnaire** est dans `i18n/locales/fr/`, avec un fichier par espace de noms. Un nouveau fichier n'est pris en compte qu'au démarrage du serveur de dev : il faut l'arrêter puis relancer `npm run dev:sets`. Le fichier `temple.json` contient toutes les clés qui commencent par `temple.` ; `ascendancy.json` toutes celles qui commencent par `ascendancy.`, etc.
- **Une clé** décrit le sens du texte, pas son contenu. Par exemple, `temple.door.close` vaut « Fermer les portes ».

| Fichier | Contenu |
|---|---|
| `ascendancy.json` | Labyrinthe, portes, les quatre ascendances, leurs scènes, l'éditeur de leur contenu dans l'admin |
| `temple.json` | Temple : salle, portes, sacrifice, issues, messages de refus |
| `altar.json` | Autel (saison et ancien site) |
| `noBalls.json` | Jauge *Vaal or No Balls* |
| `vaalOutcomes.json` | Issues d'une corruption |
| `seasonAdmin.json` | Tableau d'administration : vue d'ensemble, joueurs, registre, réglages, sauvegardes, comptes, journal |
| `adminEvents.json` | Admin : événements Twitch, file, répliques du bot, connexion du bot |
| `adminBalance.json` | Admin : équilibrage, autel de test, aperçus de cartes |
| `home.json`, `collection.json`, `catalogue.json`, `ladder.json` | Pages publiques |
| `guide.json` | Le Guide, page par page (voir plus bas) |
| `nav.json`, `common.json`, `meta.json`, `footer.json`, `legal.json`… | Socle commun : navigation, boutons partagés, titres d'onglet, pied de page |
| `prelaunch.json`, `maintenance.json`, `errorPage.json`, `trades.json` | Page d'avant-lancement, maintenance, page d'erreur, refus des échanges |
| `bot.json` | Réponses du bot Twitch aux commandes du chat (`!boosters`, `!vaals`, `!vaal`, `!collection`, `!stats`…) |
| `admin.json`, `replay.json`, `gameOffline.json` | Ancien site (Supabase), conservés jusqu'à la mise en production |

## Trouver un texte

1. **Depuis l'écran.** En développement, ajoute `?textes=cles` à l'adresse d'une page, ou appuie sur **Alt + Maj + K**. Chaque texte est remplacé par sa clé : `⟦temple.door.close⟧`. Le mode suit de page en page. `?textes=normal` ou le même raccourci l'éteint.
2. **Depuis le texte.** `npm run wording -- --find "fermer les portes"` donne la clé, son fichier et les fichiers de code qui l'utilisent.

## Écrire un texte

Le ton suit la charte `docs/TON.md` : simple, sec, un peu troll, le vocabulaire du jeu et pas celui d'un grimoire. Pour réécrire beaucoup de textes à la fois, écris des propositions dans `docs/ton/propositions/<fichier>.json`. `node tools/wording/review.mjs` les vérifie et produit l'avant/après à relire ; `--apply` les verse ensuite dans le dictionnaire.


- **Une valeur** : `"Il te reste {count} orbes"`. Le code passe `{ count }`.
- **Le pluriel français** : deux formes séparées par `|`. `"{count} orbe | {count} orbes"` met 0 et 1 au singulier. Avec trois formes, `"aucune orbe | une orbe | {count} orbes"` distingue zéro, un et plusieurs.
- **Caractères réservés** : `@`, `{`, `}`, `|` et `$` ont un sens dans un message. Pour les afficher, écris `{'@'}`, `{'{'}`, etc.
- **La typographie est conservée telle quelle** : apostrophes ’, espaces insécables, points de suspension …, guillemets « ».
- **Le Guide** (`guide.json`) s'écrit bloc par bloc, dans l'ordre de la page, sous `guide.pages.<page>`. Le début de la clé dit ce qu'est le bloc : `h_` un titre (repris dans « Sur cette page »), `p_` un paragraphe, `list_` une liste et `steps_` des étapes numérotées (des clés `1`, `2`, `3`…), `note_` un encadré, `link_` un bouton vers un lieu du site, `goto_` un lien vers une autre page du guide, `widget_` un tableau dessiné par la page. `**mot**` met un mot en gras. Ajouter un paragraphe, c'est ajouter une clé à sa place. Les sections et l'ordre des pages sont dans `utils/guide.ts`. **Jamais de taux ni de pourcentage** : les chances de l'Autel restent secrètes, seuls les admins les voient. Le guide ne dévoile pas non plus le nom ni le pouvoir des ascendances.
- **Mise en forme dans une phrase** (un mot en gras, un lien) : la phrase reste un seul message, avec une valeur à l'endroit du mot. La page y place le mot mis en forme (composant `<i18n-t>`).

## Dans le code

- **Composant** : `const { t } = useI18n()`, puis `t('temple.door.close')` ou `t('temple.price', { cost })`.
- **Serveur** : `wording('temple.errors.closed')`, auto-importé depuis `server/utils/wording.ts`. Il lit le même dictionnaire, avec la même syntaxe.
- **Bot Twitch** : `wording('bot.vaals.claimed', { count, balance })` (`twitch-bot/wording.mjs`). Le serveur, le bot et les tests partagent la même lecture du dictionnaire : `i18n/format.js`.
- **Module partagé** (`utils/*.ts`) : il n'importe jamais le dictionnaire, il garde des clés. Une propriété en `…Key` (`labelKey: 'temple.outcomes.foil.label'`) ou une clé déduite d'un identifiant (`` t(`temple.outcomes.${outcome}.label`) ``). Les scènes 3D reçoivent leurs textes du composant.
- **Tests de bout en bout** : `w('temple.door.close')` (`tests/e2e/support/wording.ts`). Un test cherche donc un bouton par le texte réel, sans le recopier, et suit tout changement de wording.

## Le contrôle

`npm run wording` vérifie quatre points et échoue au moindre problème :

1. Chaque fichier du dictionnaire est bien formé, et chaque message est valide pour vue-i18n.
2. `i18n/dictionary.ts`, la copie du dictionnaire lue par le serveur, est régénérée si besoin.
3. Chaque clé demandée par le code existe, ainsi que chaque groupe d'une clé construite à la volée.
4. Aucun texte n'est écrit en dur dans le code. Le repérage lit les gabarits Vue et les expressions, plus les chaînes en français ou les libellés du code.

Options :
- `--all` montre tout ;
- `--unused` liste les clés que plus aucun code ne demande ;
- `--find <texte>` cherche un texte.

Un commentaire `wording-ignore` sur une ligne (ou la ligne du dessus) l'exclut du contrôle. Il est réservé à ce qui n'est pas un texte pour les gens : un identifiant, une donnée, un nom de police.

`tools/wording/config.mjs` liste les fichiers hors contrôle, avec leur raison :
- l'ancien site Supabase, qui disparaîtra à la mise en production ;
- les ateliers de développement.

## Hors du dictionnaire, volontairement

- **Les répliques du bot Twitch** (Temple, ascendances, événements) sont du contenu modifiable dans l'admin, onglet « Répliques du bot ». Elles sont rangées en base, pas dans le dictionnaire.
- **Les noms des cartes et leurs textes** viennent du catalogue (`catalog-data/`).
