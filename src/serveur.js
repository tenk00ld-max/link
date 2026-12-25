'use strict';
const express = require('express'), path = require('path'), { prepare, nettoie, pool } = require('./base'), { Erreur } = require('./outils'), { base } = require('./oauth');
const app = express(), web = path.join(__dirname, '../web'), prod = !!process.env.RENDER, port = process.env.PORT || 3000;
app.disable('x-powered-by'); if (prod) app.set('trust proxy', 1);
app.use((_q, res, next) => { res.set({ 'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...(prod && { 'Strict-Transport-Security': 'max-age=31536000' }) }); next(); });
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store'); if (req.method === 'GET') return next();
  if (!req.is('application/json') && !(/\/(morceau|apercu)$/.test(req.path) && req.is('application/octet-stream'))) throw new Erreur(415, 'Format attendu : JSON.');
  // Une autre page web ne peut pas agir à la place de la personne connectée.
  let ok = false; try { ok = new URL(req.headers.origin).host === req.headers.host; } catch {} if (!ok) throw new Erreur(403, 'Requête refusée.');
  next();
});
app.use(require('./offres').entree); app.use(require('./github').entree); app.use(express.json({ limit: '300kb' })); app.use('/api', (req, _res, next) => { req.body ??= {}; next(); });
app.get('/api/etat', (_q, res) => res.json({ ok: true }));
for (const m of ['./comptes', './oauth', './mesias', './emerald', './fichiers', './mcp', './offres', './alertes', './github', './api']) app.use(require(m).routes);
app.use('/api', () => { throw new Erreur(404, 'Adresse inconnue.'); });
app.use(require('./langues').routes); app.use(express.static(web, { extensions: ['html'], setHeaders: (res, f) => res.set('Cache-Control', f.endsWith('.woff2') ? 'public, max-age=604800' : 'no-cache') }));
app.use((req, res) => res.status(404).type('html').send(require('./langues').introuvable(req)));
app.use((e, _q, res, _n) => {
  if (res.headersSent) return res.end();
  if (e instanceof Erreur) return res.status(e.statut).json({ erreur: e.message, ...(e.champ && { champ: e.champ }) });
  if (e.type || (e.status && e.status < 500)) return res.status(e.status || 400).json({ erreur: e.type === 'entity.too.large' ? 'Envoi trop gros.' : 'Requête illisible.' });
  console.error(e); res.status(500).json({ erreur: 'Erreur du serveur. Réessaie dans un instant.' });
});
prepare().then(() => {
  const s = app.listen(port, () => console.log('Link : ' + base()));
  require('./emerald').demarre(); require('./alertes').demarre(); const m = () => nettoie().catch(e => console.error(e.message)); m(); setInterval(m, 24 * 3600e3).unref();
  for (const x of ['SIGTERM', 'SIGINT']) process.on(x, () => { s.close(); s.closeAllConnections(); pool.end().finally(() => process.exit(0)); });
}).catch(e => { console.error('Base injoignable : ' + e.message); process.exit(1); });
