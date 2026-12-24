# Mettre Link en ligne

1. **Base.** Dans [Neon](https://neon.tech), copie l'adresse de connexion (`postgresql://…`). La base d'Emerald convient : les tables de Link commencent toutes par `link_`. Tu peux aussi en créer une à part.
2. **Site.** Dans [Render](https://dashboard.render.com), choisis New, puis Blueprint, et le dépôt de Link. Colle l'adresse Neon dans `DATABASE_URL`. Ne la mets jamais dans GitHub.
3. **Vérifier.** Ouvre l'adresse donnée par Render, suivie de `/api/etat` : elle doit répondre `{"ok":true}`.
4. **Brancher Claude ou Codex.** Crée ton compte, puis suis « Brancher Link à ton IA » dans Mes projets.

Avec un nom de domaine à toi, ajoute la variable `PUBLIC_URL` (`https://…`).

Avec l'offre gratuite, le site s'endort après 15 minutes sans visite. Le premier appel peut alors prendre une minute ou échouer : il suffit de réessayer.
