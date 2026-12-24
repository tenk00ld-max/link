'use strict';
// Comptes et connexion au site.
const { Router } = require('express'), { q } = require('./base'), { Erreur, hacheMdp, verifieMdp, problemeMdp, jeton, h, code, limite } = require('./outils'), { interdit } = require('./moderation'), { langueDe } = require('./langues');
const r = Router(), JOUR = 86400, enHttps = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').startsWith('https://');
const texte = (v, n = 300) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const pose = (res, v, age) => res.append('Set-Cookie', `link=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${enHttps ? '; Secure' : ''}`);
async function parJeton(brut, genre) {
  if (!brut) return null;
  const [s] = await q('select s.id, s.compte, s.client, c.pseudo, c.claude, c.ia, c.langue, l.nom as logiciel, l.retours from link_sessions s join link_comptes c on c.id = s.compte left join link_clients l on l.id = s.client where s.jeton = $1 and s.genre = $2 and s.expire > now()', [h(brut), genre]); return s || null;
}
const session = req => parJeton(/(?:^|;\s*)link=([\w-]+)/.exec(req.headers.cookie || '')?.[1], 'site');
const connecte = async (req, _res, next) => { req.s = await session(req); if (!req.s) throw new Erreur(401, 'Connecte-toi d’abord.'); next(); };
async function ouvre(res, compte) { const j = jeton(); await q("insert into link_sessions (jeton, compte, genre, nom, expire) values ($1, $2, 'site', 'Site', now() + interval '60 days')", [h(j), compte]); pose(res, j, 60 * JOUR); }
// Un pseudo ou un nom d'IA. L'erreur dit quel champ est en cause, et le site le montre.
const propre = v => texte(v, 60).normalize('NFC').replace(/\p{Pd}/gu, '-').replace(/\s+/g, ' ');
function nom(v, champ, quoi, min) {
  const n = propre(v), non = m => { throw new Erreur(400, m, { champ }); }, l = [...n].length;
  if (!l) non(`Il manque ${quoi}.`); if (l < min) non(`${quoi[0].toUpperCase() + quoi.slice(1)} « ${n} » est trop court : il faut au moins ${min} caractères.`); if (l > 20) non(`${quoi[0].toUpperCase() + quoi.slice(1)} est trop long : 20 caractères au plus.`);
  const x = /[^\p{L}\p{N} _.'’-]/u.exec(n)?.[0] || /^[^\p{L}\p{N}_-]/u.exec(n)?.[0]; if (x) non(`${quoi[0].toUpperCase() + quoi.slice(1)} ne peut pas ${n.startsWith(x) ? 'commencer par' : 'contenir'} « ${x} ». Utilise des lettres, chiffres, espaces, points ou tirets.`);
  if (interdit(n)) non(`${quoi[0].toUpperCase() + quoi.slice(1)} n’est pas accepté sur Link. Choisis-en un autre.`); return n;
}
const nomClaude = v => nom(v, 'claude', 'le nom de ton IA', 1);
const iaDe = v => require('./ias').NOMS.includes(v) ? v : null;
const cleSecours = v => h('secours' + texte(v, 40).toUpperCase().replace(/[^A-Z0-9]/g, ''));
const neufSecours = () => code() + '-' + code();

r.post('/api/inscription', async (req, res) => {
  limite('insc' + req.ip, 20); const pseudo = nom(req.body.pseudo, 'pseudo', 'ton pseudo', 3), claude = nomClaude(req.body.claude);
  const p = problemeMdp(req.body.mdp, pseudo); if (p) throw new Erreur(400, p, { champ: 'mdp' });
  const secours = neufSecours();
  const [c] = await q('insert into link_comptes (pseudo, mdp, secours, claude, ia) values ($1, $2, $3, $4, $5) on conflict do nothing returning id', [pseudo, await hacheMdp(req.body.mdp), cleSecours(secours), claude, iaDe(req.body.ia) || 'Claude']);
  if (!c) throw new Erreur(400, `Le pseudo « ${pseudo} » est déjà pris.`, { champ: 'pseudo' });
  await ouvre(res, c.id); res.json({ secours });
});
r.post('/api/connexion', async (req, res) => {
  const pseudo = propre(req.body.pseudo).toLowerCase(); limite('cx' + req.ip, 40); limite('cx' + pseudo, 10);
  const [c] = await q('select id, mdp from link_comptes where lower(pseudo) = $1', [pseudo]);
  if (!await verifieMdp(texte(req.body.mdp) && req.body.mdp.slice(0, 300), c?.mdp)) throw new Erreur(400, 'Pseudo ou mot de passe incorrect.');
  await ouvre(res, c.id); res.json({ ok: true });
});
r.post('/api/secours', async (req, res) => {
  const pseudo = propre(req.body.pseudo).toLowerCase(); limite('sec' + req.ip, 20); limite('sec' + pseudo, 8);
  const p = problemeMdp(req.body.mdp, pseudo || '\0'); if (p) throw new Erreur(400, p, { champ: 'mdp' });
  const secours = neufSecours(), [c] = await q('update link_comptes set mdp = $3, secours = $4 where lower(pseudo) = $1 and secours = $2 returning id', [pseudo, cleSecours(req.body.secours), await hacheMdp(req.body.mdp), cleSecours(secours)]);
  if (!c) throw new Erreur(400, 'Pseudo ou code de secours incorrect.');
  await q('delete from link_sessions where compte = $1', [c.id]); await ouvre(res, c.id); res.json({ secours });
});
r.post('/api/deconnexion', async (req, res) => { const s = await session(req); if (s) await q('delete from link_sessions where id = $1', [s.id]); pose(res, '', 0); res.json({ ok: true }); });
r.get('/api/moi', connecte, async (req, res) => { const lg = langueDe(req); if (lg !== req.s.langue) await q('update link_comptes set langue = $2 where id = $1', [req.s.compte, lg]); res.json({ pseudo: req.s.pseudo, claude: req.s.claude, ia: req.s.ia, photo: (await q('select version from link_photos where compte = $1', [req.s.compte]))[0]?.version || null, branche: (await q("select 1 from link_sessions where compte = $1 and genre in ('acces', 'suite') and nom <> 'Clé' and expire > now() limit 1", [req.s.compte])).length > 0 }); });
r.post('/api/claude', connecte, async (req, res) => {
  const n = nomClaude(req.body.claude);
  if ((await q('select 1 from link_membres a join link_membres b on b.projet = a.projet and b.compte <> a.compte join link_comptes c on c.id = b.compte where a.compte = $1 and lower(c.claude) = lower($2)', [req.s.compte, n])).length) throw new Erreur(400, 'Dans un de tes projets, une autre IA porte déjà ce nom.');
  await q('update link_comptes set claude = $2 where id = $1', [req.s.compte, n]); res.json({ claude: n });
});
r.post('/api/ia', connecte, async (req, res) => { const ia = iaDe(req.body.ia); if (!ia) throw new Erreur(400, 'Choisis une IA de la liste.'); await q('update link_comptes set ia = $2 where id = $1', [req.s.compte, ia]); res.json({ ia }); });
/* Photo de profil : un petit JPEG préparé par le navigateur. Seuls la personne et ses partenaires de projet peuvent la voir. */
r.post('/api/photo', connecte, async (req, res) => {
  limite('photo' + req.s.compte, 30); if (req.body.image === null) { await q('delete from link_photos where compte = $1', [req.s.compte]); return res.json({ photo: null }); }
  const b = Buffer.from(typeof req.body.image === 'string' ? req.body.image : '', 'base64'); if (b.length < 100 || b.length > 90000 || b.readUIntBE(0, 3) !== 0xffd8ff) throw new Erreur(400, 'Cette photo ne peut pas être enregistrée. Essaie avec une autre.');
  const v = jeton().slice(0, 10); await q('insert into link_photos (compte, version, image) values ($1, $2, $3) on conflict (compte) do update set version = $2, image = $3', [req.s.compte, v, b]); res.json({ photo: v });
});
r.get('/api/photo/:version', connecte, async (req, res) => {
  const [p] = await q('select image from link_photos f where version = $2 and (compte = $1 or exists (select 1 from link_membres a join link_membres b on b.projet = a.projet where a.compte = $1 and b.compte = f.compte))', [req.s.compte, req.params.version]);
  if (!p) throw new Erreur(404, 'Photo introuvable.'); res.set({ 'Cache-Control': 'private, max-age=604800', 'Content-Type': 'image/jpeg' }).send(p.image);
});
r.post('/api/debrancher', connecte, async (req, res) => { await q("delete from link_sessions where compte = $1 and genre in ('acces', 'suite')", [req.s.compte]); res.json({ ok: true }); });
r.post('/api/compte/supprime', connecte, async (req, res) => {
  limite('suppr' + req.s.compte, 5); const [c] = await q('select mdp from link_comptes where id = $1', [req.s.compte]);
  if (!await verifieMdp(texte(req.body.mdp) && req.body.mdp, c?.mdp)) throw new Erreur(400, 'Mot de passe incorrect.');
  await require('./offres').sansAbo(req.s.compte); const projets = require('./projets'); for (const p of await projets.liste(req.s)) await projets.quitter(req.s, p.id);
  await require('./emerald').delie(req.s.compte); await q('delete from link_comptes where id = $1', [req.s.compte]); pose(res, '', 0); res.json({ ok: true });
});
module.exports = { routes: r, connecte, session, parJeton, texte };
