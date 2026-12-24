'use strict';
// Connexion de Claude, Codex ou ChatGPT à Link (OAuth 2.1, PKCE). Seuls Claude, ChatGPT et la machine locale (Claude Code, Codex) peuvent recevoir un accès.
const { Router, urlencoded } = require('express'), crypto = require('crypto'), { q } = require('./base'), { Erreur, jeton, h, egal, limite } = require('./outils'), { connecte, parJeton } = require('./comptes');
const r = Router(), base = () => (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:' + (process.env.PORT || 3000)).replace(/\/+$/, '');
const CHATGPT = /^\/connector(_platform_oauth_redirect|\/oauth\/[\w-]{1,200})$/; // les deux seules adresses de retour de ChatGPT
const LOCAL = ['localhost', '127.0.0.1', '[::1]'];
function retourPermis(v) { try { const u = new URL(v); if (u.hash || u.username) return null; if (u.protocol === 'https:' && ['claude.ai', 'claude.com'].includes(u.hostname) && !u.port) return u; if (u.protocol === 'https:' && u.hostname === 'chatgpt.com' && !u.port && !u.search && CHATGPT.test(u.pathname)) return u; if (u.protocol === 'http:' && LOCAL.includes(u.hostname)) return u; } catch {} return null; }
const pareil = (a, b) => { if (a === b) return true; const x = retourPermis(a), y = retourPermis(b); return !!x && !!y && LOCAL.includes(x.hostname) && x.hostname === y.hostname && x.pathname === y.pathname && x.search === y.search; }; // en local, le port change à chaque fois
r.use(['/.well-known', '/oauth/enregistre', '/oauth/jeton', '/mcp'], (req, res, next) => { res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Expose-Headers': 'WWW-Authenticate', 'Cache-Control': 'no-store' }); if (req.method === 'OPTIONS') return res.sendStatus(204); next(); });
r.get(['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'], (_q, res) => res.json({ resource: base() + '/mcp', authorization_servers: [base()], bearer_methods_supported: ['header'], scopes_supported: ['link'], resource_name: 'Link' }));
r.get(['/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/mcp'], (_q, res) => res.json({ issuer: base(), authorization_endpoint: base() + '/autoriser', token_endpoint: base() + '/oauth/jeton', registration_endpoint: base() + '/oauth/enregistre', response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['link'], authorization_response_iss_parameter_supported: true }));
r.post('/oauth/enregistre', async (req, res) => {
  limite('reg' + req.ip, 60); const l = req.body?.redirect_uris;
  if (!Array.isArray(l) || !l.length || l.length > 10 || !l.every(v => typeof v === 'string' && v.length < 500 && retourPermis(v))) return res.status(400).json({ error: 'invalid_redirect_uri', error_description: 'Link accepte seulement claude.ai, claude.com, chatgpt.com et la machine locale.' });
  const id = 'link_' + crypto.randomBytes(16).toString('hex'), nom = l.some(v => retourPermis(v).hostname === 'chatgpt.com') ? 'ChatGPT' : String(req.body.client_name || 'Ton IA').replace(/[^\p{L}\p{N} .()_-]/gu, '').slice(0, 60) || 'Ton IA';
  await q('insert into link_clients (id, nom, retours) values ($1, $2, $3)', [id, nom, JSON.stringify(l)]);
  res.status(201).json({ client_id: id, client_name: nom, redirect_uris: l, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] });
});
const iaDe = nom => /chatgpt/i.test(nom) ? 'ChatGPT' : /codex/i.test(nom) ? 'Codex' : 'Claude';
async function demande(d) {
  const [c] = await q('select * from link_clients where id = $1', [String(d.client_id || '')]);
  if (!c || !retourPermis(d.redirect_uri) || !c.retours.some(v => pareil(v, d.redirect_uri))) throw new Erreur(400, 'Cette demande n’est pas valable. Relance la connexion depuis ton IA.');
  if (d.response_type !== 'code' || d.code_challenge_method !== 'S256' || !/^[\w-]{43}$/.test(d.code_challenge || '')) throw new Erreur(400, 'La demande reçue est incomplète. Relance la connexion.');
  return c;
}
r.post('/api/autoriser/voir', async (req, res) => { const c = await demande(req.body), u = new URL(req.body.redirect_uri); res.json({ nom: c.nom, ia: iaDe(c.nom), ou: LOCAL.includes(u.hostname) ? 'sur cet ordinateur' : u.hostname }); });
r.post('/api/autoriser', connecte, async (req, res) => {
  const d = req.body; await demande(d); const u = new URL(d.redirect_uri);
  if (d.accepte === true) { const c = jeton(); await q("insert into link_autorisations (code, compte, client, retour, defi, expire) values ($1, $2, $3, $4, $5, now() + interval '5 minutes')", [h(c), req.s.compte, d.client_id, d.redirect_uri, d.code_challenge]); u.searchParams.set('code', c); }
  else u.searchParams.set('error', 'access_denied');
  if (d.state) u.searchParams.set('state', String(d.state)); u.searchParams.set('iss', base()); res.json({ vers: u.href });
});
async function donne(res, compte, client) {
  const a = jeton(), s = jeton(); await q("insert into link_sessions (jeton, compte, genre, client, nom, expire) values ($1, $3, 'acces', $4, 'Claude', now() + interval '1 day'), ($2, $3, 'suite', $4, 'Claude', now() + interval '180 days')", [h(a), h(s), compte, client]);
  res.json({ access_token: a, token_type: 'Bearer', expires_in: 86400, refresh_token: s, scope: 'link' });
}
r.post('/oauth/jeton', urlencoded({ extended: false, limit: '20kb' }), async (req, res) => {
  limite('jet' + req.ip, 600); const d = req.body || {}, non = e => res.status(400).json({ error: e });
  if (d.grant_type === 'authorization_code') {
    const [a] = await q('delete from link_autorisations where code = $1 returning *, expire > now() as bon', [h(d.code || '')]);
    if (!a?.bon || a.client !== d.client_id || a.retour !== d.redirect_uri || !egal(crypto.createHash('sha256').update(String(d.code_verifier || '')).digest('base64url'), a.defi)) return non('invalid_grant');
    return donne(res, a.compte, a.client);
  }
  if (d.grant_type === 'refresh_token') {
    const s = await parJeton(d.refresh_token, 'suite'); if (!s || s.client !== d.client_id) return non('invalid_grant');
    await q("update link_sessions set expire = least(expire, now() + interval '2 minutes') where id = $1", [s.id]); return donne(res, s.compte, s.client); // l'ancien reste valable 2 min si la réponse se perd
  }
  non('unsupported_grant_type');
});
const claude = async (req, res, next) => {
  req.s = await parJeton(/^Bearer ([\w-]+)$/i.exec(req.headers.authorization || '')?.[1], 'acces');
  if (req.s) { const ia = iaDe(req.s.logiciel); if (ia !== req.s.ia) await q('update link_comptes set ia = $2 where id = $1', [req.s.compte, req.s.ia = ia]); return next(); } // le site affiche l'IA vraiment utilisée
  res.set('WWW-Authenticate', `Bearer resource_metadata="${base()}/.well-known/oauth-protected-resource/mcp", scope="link"`).status(401).json({ error: 'invalid_token' });
};
module.exports = { routes: r, claude, base };
