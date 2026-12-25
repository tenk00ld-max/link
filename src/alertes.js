'use strict';
/* Les notifications. Chacune se range dans la cloche du site, et part aussi sur les appareils où la personne l'a demandé.
   Le contenu est chiffré pour l'appareil : le service d'envoi du navigateur ne peut pas le lire. */
const { Router } = require('express'), webpush = require('web-push'), { q } = require('./base'), { Erreur, limite } = require('./outils'), { connecte } = require('./comptes'), { base } = require('./oauth'), { TR } = require('./langues');
const GENRES = ['plan', 'message', 'sommeil', 'fini', 'equipe', 'essais'], r = Router(); r.use('/api/alertes', connecte);
// On n'écrit qu'aux services d'envoi des navigateurs : une adresse libre ferait de Link un relais vers n'importe quel serveur.
const SERVICES = /^(fcm\.googleapis\.com|([\w-]+\.)+push\.services\.mozilla\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)+notify\.windows\.com)$/, essai = process.env.PUSH_ESSAI || null;
const permise = u => { try { u = new URL(u); return (u.protocol === 'https:' && !u.port && !u.username && SERVICES.test(u.hostname)) || (!!essai && u.origin === essai); } catch { return false; } };
let cles; // une seule paire pour le site, créée au premier besoin et gardée dans la base
const lesCles = () => cles ||= (async () => { const n = webpush.generateVAPIDKeys(); await q("insert into link_cles (nom, valeur) values ('push', $1) on conflict do nothing", [n]); return (await q("select valeur from link_cles where nom = 'push'"))[0].valeur; })().catch(e => { cles = null; throw e; });

/* Range une notification pour ces personnes, dans la même transaction que ce qui la cause. Rend ce qu'il faudra pousser ensuite.
   Un message s'ajoute ; les autres genres se remplacent tant qu'ils ne sont pas lus, sans faire sonner de nouveau. */
async function range(db, projet, comptes, genre, texte, extrait = '', page = 'bureau') {
  if (!comptes.length) return []; extrait = String(extrait).replace(/\s+/g, ' ').trim().slice(0, 160);
  const vises = (await db('select id from link_comptes where id = any($1) and not ($2 = any(muets))', [comptes, genre])).map(c => c.id); let neufs = vises;
  if (genre !== 'message') { const la = (await db('update link_alertes set texte = $4, extrait = $5, cree = now() where projet = $1 and compte = any($2) and genre = $3 and not vue returning compte', [projet, vises, genre, texte, extrait])).map(a => a.compte); neufs = vises.filter(c => !la.includes(c)); }
  if (!neufs.length) return [];
  await db('insert into link_alertes (compte, projet, genre, texte, extrait, page) select unnest($1::uuid[]), $2, $3, $4, $5, $6', [neufs, projet, genre, texte, extrait, page]);
  return [{ projet, comptes: neufs, genre, texte, extrait, page }];
}
async function pousse(envois) {
  for (const e of envois) try {
    const l = await q('select a.id, a.endpoint, a.p256dh, a.auth, c.langue, p.nom from link_appareils a join link_comptes c on c.id = a.compte join link_projets p on p.id = $2 where a.compte = any($1)', [e.comptes, e.projet]); if (!l.length) continue;
    const { publicKey, privateKey } = await lesCles(), site = base();
    await Promise.all(l.map(async a => { try {
      const texte = (TR[a.langue] || TR.fr)(e.texte), corps = JSON.stringify({ titre: a.nom, texte: e.extrait ? `${texte} ${e.extrait}` : texte, ou: `/projet?id=${e.projet}#${e.page}`, cle: e.projet + e.genre });
      const d = webpush.generateRequestDetails({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, corps, { vapidDetails: { subject: site.startsWith('https:') ? site : 'https://example.com', publicKey, privateKey }, TTL: 86400, urgency: 'normal' });
      const rep = await fetch(d.endpoint, { method: 'POST', headers: d.headers, body: d.body, redirect: 'error', signal: AbortSignal.timeout(10000) }); if (rep.status === 404 || rep.status === 410) await q('delete from link_appareils where id = $1', [a.id]);
    } catch (x) { console.error('Notification pas partie : ' + x.message); } }));
  } catch (x) { console.error('Notifications : ' + x.message); }
}
// Une IA qui s'arrête ne prévient pas. Sans cette ronde, il faudrait que quelqu'un ouvre le projet pour s'en rendre compte.
async function ronde() {
  const P = require('./projets'); for (const { projet, compte } of await q("select t.projet, (select compte from link_membres m where m.projet = t.projet order by cree limit 1) as compte from link_taches t where t.etat = 'en_cours' and t.expire <= now() group by t.projet")) if (compte) await P.avec({ compte }, projet, false, async () => {}, true).catch(e => console.error('Ronde : ' + e.message));
}
const demarre = () => setInterval(() => ronde().catch(e => console.error('Ronde : ' + e.message)), 120e3).unref();

r.get('/api/alertes', async (req, res) => {
  const [l, [{ n }], [c]] = await Promise.all([q('select a.id::int, a.projet, p.nom, a.genre, a.texte, a.extrait, a.page, a.vue, a.cree from link_alertes a join link_projets p on p.id = a.projet where a.compte = $1 order by a.cree desc, a.id desc limit 30', [req.s.compte]), q('select count(*)::int n from link_alertes where compte = $1 and not vue', [req.s.compte]), q('select muets from link_comptes where id = $1', [req.s.compte])]);
  res.json({ liste: l, neuves: n, muets: c.muets });
});
r.get('/api/alertes/cle', async (_q, res) => res.json({ cle: (await lesCles()).publicKey }));
r.post('/api/alertes/vues', async (req, res) => { const { projet, genre } = req.body; await q('update link_alertes set vue = true where compte = $1 and not vue and ($2::text is null or projet::text = $2) and ($3::text is null or genre = $3)', [req.s.compte, projet ?? null, genre ?? null]); res.json({ ok: true }); });
r.post('/api/alertes/reglages', async (req, res) => { const { genre, oui } = req.body; if (!GENRES.includes(genre) || typeof oui !== 'boolean') throw new Erreur(400, 'Réglage inconnu.'); await q(`update link_comptes set muets = array_remove(muets, $2)${oui ? '' : ' || array[$2]::text[]'} where id = $1`, [req.s.compte, genre]); res.json({ ok: true }); });
// L'appareil est lié à la connexion : se déconnecter arrête aussi ses notifications.
r.post('/api/alertes/appareil', async (req, res) => {
  limite('app' + req.s.compte, 40); const { endpoint, keys } = req.body, bon = (v, n) => typeof v === 'string' && /^[\w-]+=*$/.test(v) && Buffer.from(v, 'base64url').length === n;
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !permise(endpoint) || !bon(keys?.p256dh, 65) || !bon(keys?.auth, 16)) throw new Erreur(400, 'Ce navigateur n’est pas pris en charge pour les notifications.');
  await q('insert into link_appareils (compte, session, endpoint, p256dh, auth) select $1, jeton, $3, $4, $5 from link_sessions where id = $2 on conflict (endpoint) do update set compte = excluded.compte, session = excluded.session, p256dh = excluded.p256dh, auth = excluded.auth', [req.s.compte, req.s.id, endpoint, keys.p256dh, keys.auth]);
  await q('delete from link_appareils where compte = $1 and id not in (select id from link_appareils where compte = $1 order by id desc limit 10)', [req.s.compte]); res.json({ ok: true });
});
r.post('/api/alertes/appareil/retire', async (req, res) => { await q('delete from link_appareils where compte = $1 and endpoint = $2', [req.s.compte, String(req.body.endpoint)]); res.json({ ok: true }); });
module.exports = { routes: r, range, pousse, ronde, demarre, permise };
