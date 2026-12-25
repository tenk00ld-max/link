'use strict';
// Ce que le site demande au cœur.
const { Router } = require('express'), P = require('./projets'), { connecte } = require('./comptes'), { base } = require('./oauth'), { TR, langueDe } = require('./langues');
const r = Router(); r.use('/api/projets', connecte);
r.get('/api/adresse', (_q, res) => res.json({ mcp: base() + '/mcp' }));
r.get('/api/projets', async (req, res) => res.json(await P.liste(req.s)));
r.post('/api/projets', async (req, res) => res.json(await P.creer(req.s, req.body)));
r.post('/api/projets/exemple', async (req, res) => res.json(await P.essayer(req.s, TR[langueDe(req)])));
r.post('/api/projets/rejoindre', async (req, res) => res.json(await P.rejoindre(req.s, req.body.code)));
r.get('/api/projets/:id', async (req, res) => res.json(await P.etat(req.s, req.params.id, false, false)));
r.get('/api/projets/:id/anciens', async (req, res) => res.json(await P.anciens(req.s, req.params.id, +req.query.avant)));
r.post('/api/projets/:id/accepter', async (req, res) => res.json(await P.accepter(req.s, req.params.id, req.body.plan)));
r.post('/api/projets/:id/message', async (req, res) => res.json(await P.ecrire(req.s, req.params.id, req.body.texte, false, req.body.pour, req.body.fichiers)));
r.post('/api/projets/:id/retirer', async (req, res) => res.json(await P.modifier(req.s, req.params.id, +req.body.num, { supprimer: true }, false)));
r.post('/api/projets/:id/reglages', async (req, res) => res.json(await P.reglages(req.s, req.params.id, req.body)));
r.post('/api/projets/:id/invitation', async (req, res) => res.json(await P.inviter(req.s, req.params.id, req.body.ouvre === true)));
r.post('/api/projets/:id/exclure', async (req, res) => res.json(await P.exclure(req.s, req.params.id, req.body.pseudo)));
r.post('/api/projets/:id/dormir', async (req, res) => res.json(await P.dormir(req.s, req.params.id, { reveil: req.body.reveil, ia: req.body.ia })));
r.post('/api/projets/:id/reveiller', async (req, res) => res.json(await P.reveiller(req.s, req.params.id, req.body)));
r.post('/api/projets/:id/quitter', async (req, res) => res.json(await P.quitter(req.s, req.params.id)));
r.get('/api/projets/:id/flux', async (req, res) => {
  const id = req.params.id; await P.avec(req.s, id, false, async () => {});
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); res.write('retry: 3000\ndata: bonjour\n\n');
  const f = () => res.write('data: change\n\n'), t = setInterval(() => res.write(': ici\n\n'), 25000); P.signal.on(id, f);
  res.on('close', () => { P.signal.off(id, f); clearInterval(t); });
});
module.exports = { routes: r };
