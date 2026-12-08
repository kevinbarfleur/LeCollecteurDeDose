# Sacrifice en live · spécification de travail

**Statut : brouillon, à finaliser après alignement sur les ascendances.** Deuxième fonctionnalité live. Le streamer vaale une de ses cartes devant le chat, et le chat parie sur l'issue. Suivi : `doc-003`, `task-011` et `task-012`. Socle partagé : `docs/SOCLE_LIVE.md`.

## La promesse

Le streamer choisit une carte sur son Autel et clique sur « Sacrifice en live ». Une prédiction Twitch « Que va faire l'Autel ? » s'ouvre avec les vraies issues possibles. Le chat parie. Les paris se ferment, puis le streamer vaale. La prédiction se résout toute seule avec le vrai résultat.

## Déroulé

1. **Lancement.** Depuis l'Autel du site, le streamer choisit une carte et lance le sacrifice. Le serveur crée la prédiction avec les issues de cette carte :
   - carte normale : Rien, Foil, Détruite, Transformée, Dupliquée ;
   - carte foil : Synthétisée, Perd sa brillance, Détruite.
   Fenêtre de paris par défaut : 60 s.
2. **Verrouillage avant tirage (critique).** Le bouton Corrompre reste désactivé tant que les paris ne sont pas verrouillés. Le serveur passe la prédiction en `LOCKED`, puis seulement autorise le tirage. Personne ne peut parier en connaissant le résultat.
3. **Tirage.** Le tirage passe par la même fonction de corruption que l'Autel ordinaire (`collector.corrupt_card`, puis la fonction partagée d'application d'issue). Il compte comme une vraie corruption.
4. **Résolution.** Le serveur passe la prédiction en `RESOLVED` avec l'issue gagnante. En cas d'échec réseau, il réessaie à partir du résultat enregistré en base, jamais en relançant le tirage.
5. **Annulation.** Si rien ne se passe en 10 minutes, ou si la carte a disparu entre-temps, la prédiction passe en `CANCELED` : Twitch rembourse les points.

## Ce qu'on mise

- **Points de chaîne**, via la prédiction Twitch. C'est natif : rien à gérer côté jeu.
- **Orbes de Vaal** (option) : `!mise <issue> <n>`, de 1 à 5 orbes, une mise par joueur, annoncée publiquement. Cotes fixes, avec une « dîme de Vaal » qui ramène l'espérance à environ 80 % de la mise, pour que les paris ne fabriquent pas d'orbes :

  | Issue (carte normale) | Probabilité | Cote |
  |---|---|---|
  | Rien | 40 % | ×2 |
  | Foil | 20 % | ×4 |
  | Détruite | 15 % | ×5 |
  | Transformée | 15 % | ×5 |
  | Dupliquée | 10 % | ×8 |

  Les orbes misées ne font pas baisser la jauge *No Balls* : miser n'est pas vaaler. Pont possible plus tard : lier un doublon du parieur à la carte du streamer.

## Rôle streamer

- **Unique par nature.** L'API des prédictions exige le jeton du diffuseur lui-même (`broadcaster_id` égal à l'utilisateur du jeton).
- Attribué depuis l'admin. Le streamer autorise une fois l'application avec le scope `channel:manage:predictions`.
- **Nouveau :** jeton OAuth stocké côté serveur, chiffré, révocable, rafraîchi automatiquement. Aujourd'hui la connexion de saison ne garde aucun jeton Twitch (`server/utils/seasonTwitch.ts` ne vérifie qu'un id_token OIDC).

## Contraintes Twitch à respecter

- Titre ≤ 45 caractères, 2 à 10 issues de ≤ 25 caractères, fenêtre de 1 à 1800 s.
- Une seule prédiction active à la fois sur la chaîne : refuser le lancement si une autre est ouverte (Autel collectif en phase 2 compris).
- Points de chaîne : chaîne affiliée ou partenaire.
- `top_predictors` ne liste que les plus gros parieurs : on ne peut pas reconstruire tous les paris en points. Les mises en orbes restent donc dans notre base.

## Recette

| Situation | Résultat attendu |
|---|---|
| Le streamer clique sur Corrompre pendant la fenêtre de paris | Refusé : la prédiction doit être verrouillée. |
| Le tirage donne « Détruite » | Prédiction résolue sur « Détruite », une ligne de corruption, mises en orbes payées selon les cotes. |
| La résolution Twitch échoue | Nouvel essai avec le résultat enregistré, aucun nouveau tirage. |
| Le streamer ne vaale pas pendant 10 min | Prédiction annulée, points remboursés, mises en orbes rendues. |
| La carte a été vaalée ailleurs entre-temps | Prédiction annulée, mises rendues. |
| Une autre prédiction est déjà ouverte | Lancement refusé avec un message clair. |
| `!mise` deux fois | Une seule mise. |
| Jeton du streamer révoqué | Le bouton « Sacrifice en live » s'efface, le reste de l'Autel fonctionne. |

## À trancher

1. Mises en orbes à cotes fixes avec dîme, ou pot commun partagé entre les gagnants ?
2. Le rôle streamer donne-t-il aussi les droits d'admin, ou seulement les actions de streamer ?
3. Fenêtre de paris par défaut (60 s ?) au regard du décalage du stream.
4. Le Sacrifice peut-il viser une carte protégée par un bouclier Karui ou une recette de l'Explorer, si le streamer a une ascendance ?
