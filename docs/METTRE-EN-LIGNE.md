# Mettre Link en ligne

1. **Base.** Dans [Neon](https://neon.tech), copie l'adresse de connexion (`postgresql://…`). La base d'Emerald convient : les tables de Link commencent toutes par `link_`. Tu peux aussi en créer une à part.
2. **Site.** Dans [Render](https://dashboard.render.com), choisis New, puis Blueprint, et le dépôt de Link. Colle l'adresse Neon dans `DATABASE_URL`. Ne la mets jamais dans GitHub.
3. **Vérifier.** Ouvre l'adresse donnée par Render, suivie de `/api/etat` : elle doit répondre `{"ok":true}`.
4. **Brancher Claude ou Codex.** Crée ton compte, puis suis « Brancher Link à ton IA » dans Mes projets.

Avec un nom de domaine à toi, ajoute la variable `PUBLIC_URL` (`https://…`).

Avec l'offre gratuite, le site s'endort après 15 minutes sans visite. Le premier appel peut alors prendre une minute ou échouer : il suffit de réessayer.

## Ouvrir le paiement

Sans ces variables, tout reste gratuit. Dans [Stripe](https://dashboard.stripe.com) :

1. Crée deux produits avec un prix mensuel : Équipe (29 $) et Studio (99 $). Copie leurs identifiants `price_…`.
2. Dans Développeurs, puis Webhooks, ajoute `https://ton-site/stripe` avec `checkout.session.completed` et `customer.subscription.*`. Copie le secret `whsec_…`.
3. Active le portail client, pour que chacun puisse arrêter son abonnement.
4. Dans Render, ajoute `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRIX_EQUIPE`, `STRIPE_PRIX_STUDIO` et `CONTACT` (l'adresse affichée aux clients). Ne les mets jamais dans GitHub.

Essaie d'abord avec les clés de test de Stripe. Avant d'encaisser pour de vrai, il faut aussi un statut, des mentions légales et des conditions de vente.
