# Le Collecteur de Dose

Instructions communes à tous les agents (Claude Code, OpenCode, Codex). `CLAUDE.md` importe ce fichier.

## Montrer un fichier dans Rex

L'utilisateur travaille dans Rex. Quand la variable `REX_BLOCK` est définie, un explorateur Yazi peut s'afficher à droite de l'onglet de l'agent, avec l'aperçu du fichier sélectionné.

- Quand l'utilisateur demande à voir un fichier, ou quand un document qu'il doit lire est prêt, le montrer dans l'explorateur. Un seul fichier par réponse, sans voler le focus :

  ```powershell
  rex do voir chemin="<chemin absolu>" bloc="$env:REX_BLOCK"
  ```

- Quand une réponse cite un fichier que l'utilisateur voudra ouvrir, l'écrire en lien Markdown `[nom](rexvoir://open?b=<REX_BLOCK>&p=<chemin absolu>)`, avec `/` comme séparateur et les espaces en `%20`. Un clic l'ouvre dans l'explorateur.
- Hors de Rex (pas de `REX_BLOCK`), n'utiliser ni l'un ni l'autre.
