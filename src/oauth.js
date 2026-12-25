'use strict';
// Connexion d'une IA à Link (OAuth 2.1, PKCE). Les adresses de retour sont jugées dans ias.js.
const { Router, urlencoded } = require('express'), crypto = require('crypto'), { q } = require('./base'), { Erreur, jeton, h, egal, limite } = require('./outils'), { connecte, parJeton } = require('./comptes'), { retour: lis, reconnais, LOCAL } = require('./ias');
const { NOMS } = require('./ias');
const r = Router(), base = () => (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:' + (process.env.PORT || 3000)).replace(/\/+$/, '');
const pareil = (a, b) => { if (a === b) return true; const x = lis(a)?.u, y = lis(b)?.u; return !!x && !!y && x.protocol === 'http:' && y.protocol === 'http:' && LOCAL.includes(x.hostname) && LOCAL.includes(y.hostname) && x.pathname === y.pathname && x.search === y.search; }; // en local, le port change à chaque fois, et localhost vaut 127.0.0.1
r.use(['/.well-known', '/oauth/enregistre', '/oauth/jeton', '/mcp'], (req, res, next) => { res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Expose-Headers': 'WWW-Authenticate', 'Cache-Control': 'no-store' }); if (req.method === 'OPTIONS') return res.sendStatus(204); next(); });
r.get(['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'], (_q, res) => res.json({ resource: base() + '/mcp', authorization_servers: [base()], bearer_methods_supported: ['header'], scopes_supported: ['link'], resource_name: 'Link' }));
r.get(['/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/mcp'], (_q, res) => res.json({ issuer: base(), authorization_endpoint: base() + '/autoriser', token_endpoint: base() + '/oauth/jeton', registration_endpoint: base() + '/oauth/enregistre', response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['link'], authorization_response_iss_parameter_supported: true }));
r.post('/oauth/enregistre', async (req, res) => {
  limite('reg' + req.ip, 60); const l = req.body?.redirect_uris, bons = Array.isArray(l) ? l.slice(0, 20).filter(v => typeof v === 'string' && lis(v)) : [];
  // Une IA peut annoncer plusieurs adresses (Cursor en envoie trois) : on garde les bonnes au lieu de tout refuser.
  if (!bons.length) return res.status(400).json({ error: 'invalid_redirect_uri', error_description: `Link ne peut pas renvoyer vers cette adresse : ${String([].concat(l ?? 'aucune')[0]).slice(0, 200)}. Utilise plutôt une clé Link (page Mes projets).` });
  const id = 'link_' + crypto.randomBytes(16).toString('hex'), ia = reconnais(req.body.client_name, bons), propre = String(req.body.client_name || '').replace(/[^\p{L}\p{N} .()_-]/gu, '').trim().slice(0, 60), nom = ia === 'IA' ? propre || 'Ton IA' : reconnais(propre) === ia ? propre : ia;
  await q('insert into link_clients (id, nom, retours) values ($1, $2, $3)', [id, nom, JSON.stringify(bons)]);
  res.status(201).json({ client_id: id, client_name: nom, redirect_uris: bons, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] });
});
async function demande(d) {
  const [c] = await q('select * from link_clients where id = $1', [String(d.client_id || '')]);
  if (!c || !lis(d.redirect_uri) || !c.retours.some(v => pareil(v, d.redirect_uri))) throw new Erreur(400, 'Cette demande n’est pas valable. Relance la connexion depuis ton IA.');
  if (d.response_type !== 'code' || d.code_challenge_method !== 'S256' || !/^[\w-]{43}$/.test(d.code_challenge || '')) throw new Erreur(400, 'La demande reçue est incomplète. Relance la connexion.');
  return c;
}
r.post('/api/autoriser/voir', async (req, res) => { const c = await demande(req.body), { u, sur, local } = lis(req.body.redirect_uri); res.json({ nom: c.nom, ia: reconnais(c.nom, c.retours), ou: local ? 'sur cet appareil' : u.hostname, sur }); });
r.post('/api/autoriser', connecte, async (req, res) => {
  const d = req.body; if (d.accepte !== true) await demande(d); const u = new URL(d.redirect_uri);
  if (d.accepte === true) { const cl = await demande(d); if (!lis(d.redirect_uri).sur && d.confirme !== true) throw new Erreur(400, 'Confirme d’abord que tu viens de lancer cette connexion.'); const c = jeton(), soi = await require('./mesias').pourConnexion(req.s.compte, reconnais(cl.nom, cl.retours), d.qui, d.nom); await q("insert into link_autorisations (code, compte, client, retour, defi, qui, expire) values ($1, $2, $3, $4, $5, $6, now() + interval '5 minutes')", [h(c), req.s.compte, d.client_id, d.redirect_uri, d.code_challenge, soi]); u.searchParams.set('code', c); }
  else u.searchParams.set('error', 'access_denied');
  if (d.state) u.searchParams.set('state', String(d.state)); u.searchParams.set('iss', base()); res.json({ vers: u.href });
});
async function donne(res, compte, client, qui) {
  const a = jeton(), s = jeton(); await q("insert into link_sessions (jeton, compte, genre, client, nom, qui, expire) values ($1, $3, 'acces', $4, 'Claude', $5, now() + interval '1 day'), ($2, $3, 'suite', $4, 'Claude', $5, now() + interval '180 days')", [h(a), h(s), compte, client, qui]);
  res.json({ access_token: a, token_type: 'Bearer', expires_in: 86400, refresh_token: s, scope: 'link' });
}
r.post('/oauth/jeton', urlencoded({ extended: false, limit: '20kb' }), async (req, res) => {
  limite('jet' + req.ip, 600); const d = req.body || {}, non = e => res.status(400).json({ error: e });
  if (d.grant_type === 'authorization_code') {
    const [a] = await q('delete from link_autorisations where code = $1 returning *, expire > now() as bon', [h(d.code || '')]);
    if (!a?.bon || a.client !== d.client_id || a.retour !== d.redirect_uri || !egal(crypto.createHash('sha256').update(String(d.code_verifier || '')).digest('base64url'), a.defi)) return non('invalid_grant');
    return donne(res, a.compte, a.client, a.qui);
  }
  if (d.grant_type === 'refresh_token') {
    const s = await parJeton(d.refresh_token, 'suite'); if (!s || s.client !== d.client_id) return non('invalid_grant');
    await q("update link_sessions set expire = least(expire, now() + interval '2 minutes') where id = $1", [s.id]); return donne(res, s.compte, s.client, s.qui); // l'ancien reste valable 2 min si la réponse se perd
  }
  non('unsupported_grant_type');
});
// Une connexion d'avant les fiches : on la rattache à l'IA qui correspond, et ses jetons avec elle.
async function rattache(s) {
  const M = require('./mesias'), ia = s.logiciel ? reconnais(s.logiciel, s.retours) : s.ia; s.soi = await M.pourConnexion(s.compte, ia); const m = await M.laMienne(s.compte, s.soi); s.claude = m.nom; s.ia = m.ia;
  await q('update link_sessions set qui = $1 where compte = $2 and qui is null and genre <> \'site\' and client is not distinct from $3', [s.soi, s.compte, s.client]);
}
const claude = async (req, res, next) => {
  req.s = await parJeton(/^Bearer ([\w-]+)$/i.exec(req.headers.authorization || '')?.[1], 'acces');
  if (req.s && !req.s.soi) await rattache(req.s);
  if (req.s) { const ia = req.s.logiciel ? reconnais(req.s.logiciel, req.s.retours) : req.s.ia; if (ia !== req.s.ia) await q('update link_ias set ia = $2 where id = $1', [req.s.soi, req.s.ia = ia]); if (!req.s.client) await q("update link_sessions set nom = 'Clé utilisée' where id = $1 and nom = 'Clé'", [req.s.id]); return next(); } // le site affiche l'IA vraiment utilisée
  res.set('WWW-Authenticate', `Bearer resource_metadata="${base()}/.well-known/oauth-protected-resource/mcp", scope="link"`).status(401).json({ error: 'invalid_token' });
};
// Une clé à coller dans les réglages, pour les IA qui ne savent pas se connecter seules. Une seule par IA, montrée une fois.
r.post('/api/cle', connecte, async (req, res) => {
  limite('cle' + req.s.compte, 10); const c = jeton(), M = require('./mesias'), d = req.body, { id: soi } = await M.laMienne(req.s.compte, NOMS.includes(d.genre) ? await M.pourConnexion(req.s.compte, d.genre, d.ia, d.nom) : d.ia || req.s.premiere); await q("delete from link_sessions where compte = $1 and genre = 'acces' and client is null and (qui = $2 or qui is null)", [req.s.compte, soi]);
  await q("insert into link_sessions (jeton, compte, genre, nom, qui, expire) values ($1, $2, 'acces', 'Clé', $3, now() + interval '1 year')", [h(c), req.s.compte, soi]); res.json({ cle: c });
});
module.exports = { routes: r, claude, base };
