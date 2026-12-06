# Marketplace d'échanges · spécification

**Statut : validée avec Yami le 6 décembre 2026, rien n'est développé.** Vision d'origine et justification : `docs/ASCENDANCES_ET_ECHANGES.md`. Suivi : `doc-007`, task-010 (séquestre), task-014 (marketplace).

Pas de 3D : l'interface se maquette dans Hideout, puis s'intègre en 2D.

## Règles

- **On n'échange que des doublons normaux.** Ni foil, ni synthétisée, ni aucune autre édition spéciale. Le joueur doit posséder au moins deux exemplaires normaux de la carte proposée, donc personne ne fait baisser son registre.
- **L'offre.** Le joueur dit : « J'échange ce doublon contre une carte du même tier que je n'ai pas. » Il ne choisit pas la carte qu'il recevra.
- **L'acceptation.** Un autre joueur voit l'offre, avec la liste de ses propres doublons normaux qui conviennent : même tier, et absents du registre de celui qui propose. Il en choisit un, et l'échange se fait d'un coup pour les deux.
- **Le séquestre.** La carte proposée est mise de côté jusqu'à l'échange ou au retrait de l'offre. Pendant ce temps, ni l'Autel, ni `!autel`, ni les événements du chat ne peuvent la toucher.
- **L'expiration.** Une offre expire au bout de 7 jours, et la carte revient à son propriétaire.

**Contre les comptes secondaires :**
- il faut soi-même 20 % de registre pour échanger ;
- chaque joueur est limité à 3 échanges conclus par jour ;
- l'exploit de l'Explorer exige 3 partenaires différents.

Tous ces chiffres se règlent dans l'admin.

## Contrat de mise en œuvre

- **Séquestre.** Une quantité réservée par joueur, par carte et par finition. L'Autel, les événements, `!autel` et le calcul des doublons voient la quantité possédée moins la quantité réservée.
- **Échange atomique.** Une seule transaction verrouille les deux joueurs, toujours dans le même ordre pour éviter les interblocages, puis revérifie :
  - l'offre ouverte ;
  - les doublons ;
  - la condition « que je n'ai pas » ;
  - le quota du jour.
  
  Elle déplace les deux cartes et écrit l'échange. Rejouer la même requête n'applique l'échange qu'une fois.
- **Expiration.** Elle est calculée à la lecture d'après `expires_at`. Une offre expirée libère sa carte sans tâche planifiée, comme pour la jauge *No Balls*.
- **Historique.** Chaque échange conclu est conservé avec les deux joueurs et les deux cartes. L'exploit de l'Explorer et le quota se calculent à partir de cet historique.
