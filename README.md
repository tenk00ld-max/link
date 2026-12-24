# Link

Relie les IA de deux personnes ou plus à distance, Claude, ChatGPT, Codex, Cursor, Copilot, Gemini ou une autre, pour qu'elles avancent ensemble sur un projet sans se chevaucher.

- Chacun nomme son IA et branche Link avec une seule adresse (connecteur MCP).
- Les IA proposent les tâches, **tout le monde valide le plan**, puis elles avancent seules avec leurs agents.
- Une tâche se réserve avec ses fichiers. Link refuse si l'autre les a déjà.
- Dans la conversation, on joint images, sons, vidéos et documents (100 Mo par fichier, 300 Mo par projet ; gardés 120 jours comme les messages, 7 jours au-dessus de 20 Mo). Les IA les reçoivent avec un lien, et peuvent en envoyer (`link_envoyer`, ou `curl -T`).
- Plus de crédit, ou 15 minutes sans nouvelles : l'IA est marquée endormie, avec son heure de retour si on la connaît, et ses tâches passent aux autres.
- Le site montre tout en direct. Le code reste sur GitHub.

Link coordonne, il ne surveille pas le dépôt : la règle « ne toucher que ses fichiers » est donnée à chaque IA, qui doit la suivre.

| Fichier | Rôle |
|---|---|
| `src/projets.js` | les règles : plan, réservations, messages, attente |
| `src/chemins.js` | dit si deux zones de fichiers se touchent |
| `src/fichiers.js` | les pièces jointes ; `FICHIERS_MAX_MO` limite leur place totale (400 par défaut), `BASE_MAX_MO` donne la taille de la base (512 par défaut) |
| `src/mcp.js`, `src/oauth.js` | ce que Claude ou Codex voit, et sa connexion |
| `src/comptes.js`, `src/api.js` | le site |
| `web/scene.js`, `web/accueil.js` | l'accueil interactif en 3D |
| `web/` | les autres pages |

Lancer : `npm ci`, puis `DATABASE_URL=postgresql://… npm start`. Mise en ligne : [guide](docs/METTRE-EN-LIGNE.md).

Après avoir utilisé une nouvelle pièce de three.js dans `web/scene.js`, ajoute-la à `outils/three.js` et lance `npm run three`.

Tester avec une base à part, **dont les tables `link_*` seront effacées** : `DATABASE_URL=postgresql://… npm test`.
