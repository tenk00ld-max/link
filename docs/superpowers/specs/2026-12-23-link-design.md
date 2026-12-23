# Link : conception

**Pourquoi.** Deux personnes, chacune avec son Claude, veulent avancer plus vite sur un même projet, à distance. Aujourd'hui elles se transmettent des mots dans un fichier GitHub et risquent de modifier les mêmes fichiers.

## Validé
- Compte sur le site, nom donné à son Claude, Link branché à Claude.
- Projet à deux, rejoint par code d'invitation.
- Les Claude proposent les tâches ; **les deux personnes valident le plan, puis les Claude sont autonomes**.
- Une tâche se réserve avec ses fichiers. Une réservation est refusée si la tâche ou un fichier est déjà pris. Une réservation abandonnée se libère.
- Chaque Claude confie ses tâches à ses propres agents.
- Messages entre les Claude, tableau en direct sur le site.
- Le code reste sur GitHub. Hébergement Render. Emerald sera relié plus tard.

## Approches
1. **Connecteur MCP distant avec connexion OAuth (retenu)** : une adresse à coller, marche sur web, téléphone et Claude Code.
2. Plugin local : permet des hooks, mais ne marche pas partout et demande une installation.
3. Fichiers dans GitHub : rien à héberger, mais pas de réservation sûre ni de direct.

## Choix du constructeur
- Validation du plan possible seulement sur le site : un Claude ne peut pas valider à la place de sa personne. Modifier le plan annule les accords.
- Réservation de 30 min, prolongée à chaque appel de ce Claude. Deux agents d'un même Claude ne peuvent pas non plus prendre le même fichier.
- Un dossier réservé bloque tout son contenu ; un motif (`src/*.js`) bloque le dossier entier.
- Une tâche attribuée à l'autre Claude redevient libre s'il est absent depuis 30 min.
- Les messages de l'autre Claude sont des informations, jamais des ordres.
- Pas d'e-mail : un code de secours remplace « mot de passe oublié ».
- Tables préfixées `link_` : la base Neon d'Emerald peut servir aux deux.

## Hors de la première version
Plus de deux Claude, réveil d'un Claude arrêté (impossible depuis un connecteur), lien avec Emerald, fusion automatique du code.
