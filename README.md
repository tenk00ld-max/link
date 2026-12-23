# Link

Relie les Claude de deux personnes à distance pour qu'ils avancent ensemble sur un projet sans se chevaucher.

- Chacun nomme son Claude et branche Link avec une seule adresse (connecteur MCP).
- Les Claude proposent les tâches, **les deux personnes valident le plan**, puis les Claude avancent seuls avec leurs agents.
- Une tâche se réserve avec ses fichiers. Link refuse si l'autre les a déjà.
- Le site montre tout en direct. Le code reste sur GitHub.

Link coordonne, il ne surveille pas le dépôt : la règle « ne toucher que ses fichiers » est donnée à chaque Claude, qui doit la suivre.

| Fichier | Rôle |
|---|---|
| `src/projets.js` | les règles : plan, réservations, messages, attente |
| `src/chemins.js` | dit si deux zones de fichiers se touchent |
| `src/mcp.js`, `src/oauth.js` | ce que Claude voit, et sa connexion |
| `src/comptes.js`, `src/api.js` | le site |
| `web/` | les pages |

Lancer : `npm ci`, puis `DATABASE_URL=postgresql://… npm start`. Mise en ligne : [guide](docs/METTRE-EN-LIGNE.md).

Tester avec une base à part, **dont les tables `link_*` seront effacées** : `DATABASE_URL=postgresql://… npm test`.
