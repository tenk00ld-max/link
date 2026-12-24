'use strict';
/* Les offres et le paiement (Stripe). Sans les variables STRIPE_*, tout est gratuit et sans limite d'offre.
   Une seule personne paie : ses projets profitent de son offre, les autres membres n'ont rien à payer. */
const { Router, raw } = require('express'), crypto = require('crypto'), { q } = require('./base'), { Erreur, limite, egal } = require('./outils'), { connecte } = require('./comptes'), { base } = require('./oauth');
const MO = 1024 * 1024, E = process.env, r = Router(), entree = Router();
const OFFRES = {
  gratuit: { prix: 0, projets: 2, places: 2, fichier: 20 * MO, projet: 100 * MO },
  equipe: { prix: 29, projets: 10, places: 5, fichier: 100 * MO, projet: 300 * MO, stripe: () => E.STRIPE_PRIX_EQUIPE },
  studio: { prix: 99, projets: 100, places: 20, fichier: 100 * MO, projet: 300 * MO, stripe: () => E.STRIPE_PRIX_STUDIO }
};
const actif = () => !!(E.STRIPE_SECRET_KEY && E.STRIPE_WEBHOOK_SECRET && E.STRIPE_PRIX_EQUIPE && E.STRIPE_PRIX_STUDIO && E.CONTACT);
const TIENT = "(etat in ('active', 'trialing', 'past_due'))", RANG = "array_position(array['equipe', 'studio'], offre)";
const plus = l => OFFRES[l[0]?.offre] ? l[0].offre : 'gratuit';
const offreDe = async compte => plus(await q(`select offre from link_abos where compte = $1 and ${TIENT}`, [compte]));
// La meilleure offre parmi les membres du projet.
async function limites(projet) { if (!actif()) return OFFRES.studio; return OFFRES[plus(await q(`select offre from link_abos a join link_membres m on m.compte = a.compte where m.projet = $1 and ${TIENT} order by ${RANG} desc limit 1`, [projet]))]; }
async function peutCreer(compte) {
  if (!actif()) return; const o = OFFRES[await offreDe(compte)], [{ n }] = await q('select count(*)::int n from link_projets p where not p.exemple and (select m.compte from link_membres m where m.projet = p.id order by m.cree limit 1) = $1', [compte]);
  if (n >= o.projets) throw new Erreur(402, `Ton offre permet ${o.projets} projets. Regarde les offres pour en avoir plus.`);
}
async function stripe(chemin, corps) {
  const d = await fetch((E.STRIPE_API || 'https://api.stripe.com') + '/v1/' + chemin, { method: corps ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + E.STRIPE_SECRET_KEY, ...(corps && { 'Content-Type': 'application/x-www-form-urlencoded' }) }, ...(corps && { body: new URLSearchParams(corps) }), signal: AbortSignal.timeout(15000) }), j = await d.json();
  if (!d.ok) { console.error('Stripe :', j.error?.message); throw new Erreur(502, 'Le paiement ne répond pas. Réessaie dans un instant.'); } return j;
}
// On relit toujours l'abonnement chez Stripe : l'ordre d'arrivée des messages n'a plus d'importance.
async function synchronise(id) {
  const s = await stripe('subscriptions/' + encodeURIComponent(id)), prix = s.items?.data?.[0]?.price?.id, offre = Object.keys(OFFRES).find(o => OFFRES[o].stripe?.() === prix), compte = s.metadata?.compte; if (!offre || !compte) return;
  await q(`insert into link_abos (compte, client, abo, offre, etat) select id, $2, $3, $4, $5 from link_comptes where id = $1
    on conflict (compte) do update set client = $2, abo = $3, offre = $4, etat = $5 where link_abos.abo = $3 or $5 in ('active', 'trialing')`, [compte, s.customer, s.id, offre, s.status]);
}
entree.post('/stripe', raw({ type: () => true, limit: '1mb' }), async (req, res) => {
  if (!actif()) return res.status(404).end(); const champs = String(req.headers['stripe-signature'] || '').split(',').map(x => x.split('=')), t = champs.find(c => c[0] === 't')?.[1], attendu = crypto.createHmac('sha256', E.STRIPE_WEBHOOK_SECRET).update(`${t}.`).update(req.body).digest('hex');
  if (!(Math.abs(Date.now() / 1000 - t) < 300) || !champs.some(c => c[0] === 'v1' && egal(c[1] || '', attendu))) return res.status(400).json({ erreur: 'Signature refusée.' });
  const e = JSON.parse(req.body), o = e.data?.object || {}, abo = e.type === 'checkout.session.completed' ? o.subscription : /^customer\.subscription\./.test(e.type) ? o.id : null; if (abo) await synchronise(abo); res.json({ ok: true });
});
r.get('/api/offres', async (req, res) => { const s = await require('./comptes').session(req); res.json({ actif: actif(), contact: E.CONTACT || null, moi: s ? await offreDe(s.compte) : null, connecte: !!s, offres: Object.fromEntries(Object.entries(OFFRES).map(([k, { stripe: _, ...o }]) => [k, o])) }); });
r.post('/api/offres/payer', connecte, async (req, res) => {
  limite('payer' + req.s.compte, 10); const o = req.body.offre; if (!actif()) throw new Erreur(409, 'Le paiement n’est pas encore ouvert : tout est gratuit.'); if (!OFFRES[o]?.stripe) throw new Erreur(400, 'Cette offre n’existe pas.');
  if (await offreDe(req.s.compte) !== 'gratuit') return gere(req, res); const [a] = await q('select client from link_abos where compte = $1', [req.s.compte]), m = req.s.compte;
  const s = await stripe('checkout/sessions', { mode: 'subscription', 'line_items[0][price]': OFFRES[o].stripe(), 'line_items[0][quantity]': 1, 'subscription_data[metadata][compte]': m, client_reference_id: m, success_url: base() + '/tarifs?merci=1', cancel_url: base() + '/tarifs', ...(a?.client && { customer: a.client }) }); res.json({ vers: s.url });
});
async function gere(req, res) { const [a] = await q('select client from link_abos where compte = $1', [req.s.compte]); if (!a) throw new Erreur(404, 'Tu n’as pas d’abonnement.'); const s = await stripe('billing_portal/sessions', { customer: a.client, return_url: base() + '/tarifs' }); res.json({ vers: s.url }); }
r.post('/api/offres/gerer', connecte, gere);
// Avant de supprimer un compte : on ne laisse pas courir un abonnement.
async function sansAbo(compte) { if (actif() && await offreDe(compte) !== 'gratuit') throw new Erreur(409, 'Arrête d’abord ton abonnement depuis la page des offres.'); }
module.exports = { routes: r, entree, OFFRES, limites, peutCreer, sansAbo };
