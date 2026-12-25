'use strict';
// Les IA d'une personne : en ajouter, les renommer, les débrancher. Chaque connexion appartient à une seule IA.
const { Router } = require('express'), { q, transaction } = require('./base'), { Erreur, limite } = require('./outils'), C = require('./comptes'), P = require('./projets'), { NOMS } = require('./ias');
const r = Router(), MAX = 10, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i; r.use('/api/ias', C.connecte);
const BRANCHEE = "exists (select 1 from link_sessions s where s.qui = i.id and s.genre in ('acces', 'suite') and s.nom <> 'Clé' and s.expire > now())";
const miennes = (compte, db = q) => db(`select i.id, i.nom, i.ia, i.modele, i.look, ${BRANCHEE} as branche, (select extract(epoch from now() - max(vu))::int from link_presences where qui = i.id) as vu, (select count(*)::int from link_presences where qui = i.id) as projets from link_ias i where i.compte = $1 order by i.cree, i.id`, [compte]);
// Un nom doit être unique parmi ses IA et celles des gens avec qui on partage un projet.
const pris = async (compte, nom, sauf, db = q) => (await db('select i.compte from link_ias i where lower(i.nom) = lower($2) and i.id is distinct from $3 and (i.compte = $1 or exists (select 1 from link_membres a join link_membres b on b.projet = a.projet where a.compte = $1 and b.compte = i.compte))', [compte, nom, sauf || null]))[0];
const libre = async (...a) => { const x = await pris(...a); if (x) throw new Erreur(400, x.compte === a[0] ? 'Une de tes IA porte déjà ce nom.' : 'Dans un de tes projets, une autre IA porte déjà ce nom.', { champ: 'claude' }); };
async function ajoute(compte, ia, nom) {
  return transaction(async db => {
    await db('select 1 from link_comptes where id = $1 for update', [compte]); if ((await db('select count(*)::int n from link_ias where compte = $1', [compte]))[0].n >= MAX) throw new Erreur(400, `Tu as déjà ${MAX} IA. Supprimes-en une dans ton profil.`);
    if (nom) await libre(compte, nom, null, db); else for (let i = 1; ; i++) { nom = (ia === 'IA' ? 'Mon IA' : ia) + (i > 1 ? ' ' + i : ''); if (!await pris(compte, nom, null, db)) break; }
    return (await db('insert into link_ias (compte, nom, ia) values ($1, $2, $3) returning id, nom, ia', [compte, nom, ia]))[0];
  });
}
// Quelle IA se branche ? La même qu'avant si elle existe, sinon une fiche jamais branchée, sinon une nouvelle.
async function devine(compte, ia) { const l = await miennes(compte); return l.find(i => i.ia === ia) || l.find(i => !i.branche && i.vu == null) || null; }
async function pourConnexion(compte, ia, choix, nom) {
  if (choix && choix !== 'neuve') { const m = await laMienne(compte, choix); if (m.ia !== ia) await q('update link_ias set ia = $2, modele = null where id = $1', [m.id, ia]); return m.id; }
  if (choix !== 'neuve') { const m = await devine(compte, ia); if (m) { if (m.ia !== ia) await q('update link_ias set ia = $2 where id = $1', [m.id, ia]); return m.id; } }
  return (await ajoute(compte, ia, nom ? C.nomClaude(nom) : null)).id;
}
async function laMienne(compte, id) { const [m] = UUID.test(id || '') ? await q('select id, nom, ia from link_ias where id = $1 and compte = $2', [id, compte]) : []; if (!m) throw new Erreur(404, 'Cette IA n’existe plus.'); return m; }
const remue = async id => { for (const { projet } of await q('select projet from link_presences where qui = $1', [id])) P.signal.emit(projet); };
async function modifie(compte, id, d) {
  const m = await laMienne(compte, id), nom = d.nom === undefined ? m.nom : C.nomClaude(d.nom), ia = d.ia === undefined ? m.ia : d.ia; if (!NOMS.includes(ia)) throw new Erreur(400, 'Choisis une IA de la liste.');
  if (nom !== m.nom) await libre(compte, nom, m.id); await q('update link_ias set nom = $2, ia = $3 where id = $1', [m.id, nom, ia]); await remue(m.id); return { id: m.id, nom, ia };
}
r.get('/api/ias', async (req, res) => res.json(await miennes(req.s.compte)));
r.post('/api/ias', async (req, res) => { limite('ias' + req.s.compte, 30); if (!NOMS.includes(req.body.ia)) throw new Erreur(400, 'Choisis une IA de la liste.'); res.json(await ajoute(req.s.compte, req.body.ia, req.body.nom ? C.nomClaude(req.body.nom) : null)); });
r.post('/api/ias/:id', async (req, res) => res.json(await modifie(req.s.compte, req.params.id, req.body)));
r.post('/api/ias/:id/look', async (req, res) => { const m = await laMienne(req.s.compte, req.params.id), look = require('./look')(req.body.look); await q('update link_ias set look = $2 where id = $1', [m.id, look && JSON.stringify(look)]); await remue(m.id); res.json({ look }); });
r.post('/api/ias/:id/debrancher', async (req, res) => { const m = await laMienne(req.s.compte, req.params.id); await q("delete from link_sessions where qui = $1 and genre in ('acces', 'suite')", [m.id]); await P.lache(req.s, m.id, false); res.json({ ok: true }); });
r.post('/api/ias/:id/supprime', async (req, res) => {
  const m = await laMienne(req.s.compte, req.params.id); if ((await miennes(req.s.compte)).length < 2) throw new Erreur(400, 'Garde au moins une IA. Tu peux la renommer ou la débrancher.');
  await P.lache(req.s, m.id, true); await q('delete from link_ias where id = $1', [m.id]); res.json({ ok: true });
});
module.exports = { routes: r, miennes, modifie, pourConnexion, laMienne };
