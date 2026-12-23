'use strict';
// Vrai serveur, vraie base, deux personnes et leurs deux Claude. Les tables link_* de la base sont effacées.
const test = require('node:test'), assert = require('node:assert'), { spawn } = require('child_process'), crypto = require('crypto'), { Pool } = require('pg');
const PORT = 3987, U = 'http://localhost:' + PORT, db = new Pool({ connectionString: process.env.DATABASE_URL }); let srv;
const MDP = 'Une phrase assez longue';
async function site(p, url, corps, methode) { const r = await fetch(U + url, { method: methode || (corps ? 'POST' : 'GET'), headers: { origin: U, 'content-type': 'application/json', cookie: p.cookie || '' }, body: corps && JSON.stringify(corps) }); const c = r.headers.get('set-cookie'); if (c) p.cookie = c.split(';')[0]; return { s: r.status, ...(await r.json()) }; }
async function personne(pseudo, claude) { const p = { pseudo }; const r = await site(p, '/api/inscription', { pseudo, claude, mdp: MDP }); assert.equal(r.s, 200, r.erreur); p.secours = r.secours; return p; }
const RETOUR = 'https://claude.ai/api/mcp/auth_callback';
async function branche(p, retour = RETOUR) {
  const c = await (await fetch(U + '/oauth/enregistre', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [retour] }) })).json();
  const v = crypto.randomBytes(32).toString('base64url'), d = { client_id: c.client_id, redirect_uri: retour, response_type: 'code', code_challenge_method: 'S256', code_challenge: crypto.createHash('sha256').update(v).digest('base64url'), state: 'é&1' };
  const r = await site(p, '/api/autoriser', { ...d, accepte: true }); assert.equal(r.s, 200, r.erreur); const u = new URL(r.vers); assert.equal(u.searchParams.get('state'), 'é&1');
  const corps = { grant_type: 'authorization_code', code: u.searchParams.get('code'), client_id: c.client_id, redirect_uri: retour, code_verifier: v }; p.client = c.client_id; p.corps = corps;
  const j = await jeton(corps); assert.ok(j.access_token); p.jeton = j.access_token; p.suite = j.refresh_token;
}
const jeton = async corps => (await fetch(U + '/oauth/jeton', { method: 'POST', body: new URLSearchParams(corps) })).json();
const rpc = async (p, method, params) => { const r = await fetch(U + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer ' + p.jeton }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }); return { s: r.status, h: r.headers, ...(await r.json()) }; };
const outil = async (p, name, args = {}) => { const r = (await rpc(p, 'tools/call', { name, arguments: args })).result; return { t: r.content[0].text, e: r.isError }; };

test.before(async () => {
  await db.query('drop table if exists link_photos, link_messages, link_taches, link_membres, link_projets, link_autorisations, link_clients, link_sessions, link_comptes');
  srv = spawn('node', ['src/serveur.js'], { env: { ...process.env, PORT, ATTENTE_MS: '1500', PUBLIC_URL: '' }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(ok => srv.stdout.once('data', ok));
});
test.after(async () => { srv.kill(); await db.end(); });
let a, b, c, id;
test('comptes', async () => {
  a = await personne('Lea', 'Nova'); b = await personne('Max', 'Nova'); c = await personne('Tiers', 'Zed');
  assert.equal((await site({}, '/api/inscription', { pseudo: 'lea', claude: 'X', mdp: MDP })).s, 400);
  assert.equal((await site({}, '/api/connexion', { pseudo: 'LEA', mdp: MDP })).s, 200); assert.equal((await site({}, '/api/connexion', { pseudo: 'Lea', mdp: 'faux' })).s, 400); assert.equal((await site({}, '/api/connexion', {})).s, 400);
  const s = await site({}, '/api/secours', { pseudo: 'Tiers', secours: c.secours.toLowerCase(), mdp: MDP + ' 2' }); assert.equal(s.s, 200); assert.notEqual(s.secours, c.secours);
  assert.equal((await site({}, '/api/secours', { pseudo: 'Tiers', secours: c.secours, mdp: MDP })).s, 400);
  assert.equal((await site(c, '/api/moi')).s, 401); await site(c, '/api/connexion', { pseudo: 'Tiers', mdp: MDP + ' 2' });
  const r = await fetch(U + '/api/deconnexion', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://ailleurs.fr', cookie: a.cookie }, body: '{}' }); assert.equal(r.status, 403);
});
test('connexion de Claude', async () => {
  const r = await fetch(U + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); assert.equal(r.status, 401); assert.match(r.headers.get('www-authenticate'), /resource_metadata="http.*oauth-protected-resource/);
  const m = await (await fetch(U + '/.well-known/oauth-authorization-server')).json(); assert.equal(m.issuer, U);
  for (const v of ['https://pirate.fr/cb', 'https://claude.ai.pirate.fr/', 'http://claude.ai/']) assert.equal((await fetch(U + '/oauth/enregistre', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ redirect_uris: [v] }) })).status, 400);
  await branche(a); await branche(b, 'http://localhost:4567/callback'); await branche(c);
  assert.equal((await jeton(a.corps)).error, 'invalid_grant'); // un code ne sert qu'une fois
  const s = await jeton({ grant_type: 'refresh_token', refresh_token: a.suite, client_id: a.client }); assert.ok(s.access_token); a.jeton = s.access_token;
  assert.equal((await jeton({ grant_type: 'refresh_token', refresh_token: b.suite, client_id: a.client })).error, 'invalid_grant');
  const i = await rpc(a, 'initialize', { protocolVersion: '2025-06-18' }); assert.match(i.result.instructions, /Nova/); assert.match(i.result.instructions, /réponds dans sa langue/); assert.equal((await rpc(a, 'tools/list')).result.tools.length, 11);
});
test('projet, invitation, plan', async () => {
  assert.match((await outil(a, 'link_etat')).t, /Aucun projet/);
  const p = await site(a, '/api/projets', { nom: 'Jeu', objectif: 'Un jeu', depot: 'https://github.com/x/y' }); id = p.id;
  assert.equal((await site(a, '/api/projets', { nom: 'x', objectif: 'x', depot: 'javascript:alert(1)' })).s, 400);
  assert.match((await site(b, '/api/projets/rejoindre', { code: p.invitation })).erreur, /Renomme/);
  assert.equal((await site(b, '/api/claude', { claude: 'Dan' })).s, 200);
  assert.equal((await site(b, '/api/projets/rejoindre', { code: p.invitation.toLowerCase().replace('-', ' ') })).id, id);
  assert.equal((await site(b, '/api/claude', { claude: 'nova' })).s, 400);
  assert.equal((await site(c, '/api/projets/rejoindre', { code: p.invitation })).s, 404);
  assert.equal((await site(c, '/api/projets/' + id)).s, 404); assert.equal((await outil(c, 'link_etat', { projet: id })).e, true); assert.equal((await outil(c, 'link_etat', { projet: 'x' })).e, true);
  assert.match((await outil(a, 'link_proposer', { taches: [{ titre: 'A', fichiers: [], apres: ['B'] }, { titre: 'B', fichiers: [], apres: ['A'] }] })).t, /s’attendent/);
  const r = await outil(a, 'link_proposer', { taches: [{ titre: 'Héros', fichiers: ['./src/heros.js'], pour: 'moi' }, { titre: 'Tout src', fichiers: ['src\\*.js'] }, { titre: 'Sons', fichiers: ['sons/'], pour: 'autre' }, { titre: 'Bilan', fichiers: ['LISEZ.md'], apres: ['Héros', '#3'] }] }); assert.equal(r.e, false, r.t);
  assert.match((await outil(a, 'link_prendre', { taches: [{ num: 1 }] })).t, /pas encore validé/);
  const { plan } = await site(a, '/api/projets/' + id); assert.equal((await site(a, `/api/projets/${id}/accepter`, { plan })).etat, 'plan');
  await outil(b, 'link_modifier', { tache: 3, titre: 'Sons et musique' }); // le plan change : l'accord tombe
  assert.equal((await site(b, `/api/projets/${id}/accepter`, { plan })).s, 409);
  const e = await site(b, '/api/projets/' + id); assert.ok(e.membres.every(m => !m.accord));
  await site(b, `/api/projets/${id}/accepter`, { plan: e.plan }); assert.equal((await site(a, `/api/projets/${id}/accepter`, { plan: e.plan })).etat, 'travail');
});
test('réservations sans chevauchement', async () => {
  const l = await Promise.all([outil(a, 'link_prendre', { taches: [{ num: 2 }] }), outil(b, 'link_prendre', { taches: [{ num: 2 }] })]); assert.equal(l.filter(r => /OBTENUE/.test(r.t)).length, 1);
  const g = /OBTENUE/.test(l[0].t) ? a : b, autre = g === a ? b : a;
  assert.match((await outil(a, 'link_prendre', { taches: [{ num: 1 }] })).t, /REFUSÉE #1 : src\/heros.js touche/);
  assert.match((await outil(autre, 'link_finir', { tache: 2, resultat: 'x' })).t, /maintenant chez/);
  await outil(g, 'link_rendre', { tache: 2, raison: 'non' });
  assert.match((await outil(a, 'link_prendre', { taches: [{ num: 3 }] })).t, /attribuée à Dan/); assert.match((await outil(a, 'link_prendre', { taches: [{ num: 4 }] })).t, /attend la fin/);
  const r = await outil(b, 'link_prendre', { taches: [{ num: 1 }, { num: 2 }, { num: 3, agent: 'son' }, { num: 99 }] }); assert.match(r.t, /REFUSÉE #1 : attribuée à Nova/); assert.match(r.t, /OBTENUE #2/); assert.match(r.t, /OBTENUE #3/); assert.match(r.t, /#99 : n’existe pas/);
});
test('agents, étapes et réglages', async () => {
  const l = await outil(b, 'link_etat'); assert.match((await outil(b, 'link_etat', { complet: true })).t, /un agent par tâche/); assert.match(l.t, /ne termine pas ta réponse/);
  await outil(b, 'link_rendre', { tache: 3, raison: 'essai' }); const r = await outil(b, 'link_prendre', { taches: [{ num: 3 }] }); assert.match(r.t, /Lance un agent/); assert.match((await outil(b, 'link_brief', { tache: 3 })).t, /Fichiers autorisés, aucun autre : /); assert.equal((await outil(a, 'link_brief', { tache: 3 })).e, true); assert.match((await outil(b, 'link_prendre', { taches: [{ num: 3 }] })).t, /DÉJÀ À TOI #3/);
  assert.equal((await outil(a, 'link_avancer', { tache: 3, etape: 'x' })).e, true); await outil(b, 'link_avancer', { tache: 3, etape: 'écrit les sons', agent: 'son' });
  const t = (await site(a, '/api/projets/' + id)).taches[2]; assert.equal(t.etape, 'écrit les sons'); assert.equal(t.agent, 'son');
  await site(b, `/api/projets/${id}/reglages`, { continu: false, agents: false }); assert.match((await outil(b, 'link_etat', { complet: true })).t, /sans agents/); const e = (await outil(b, 'link_etat')).t; assert.match(e, /finis tes tâches en cours, puis arrête-toi/); assert.doesNotMatch(e, /ne termine pas ta réponse/); assert.match((await outil(a, 'link_etat')).t, /ne termine pas ta réponse/);
  await site(b, `/api/projets/${id}/reglages`, { continu: true, agents: true });
});
test('expiration et reprise', async () => {
  await db.query("update link_taches set expire = now() - interval '1 second' where num = 2");
  assert.match((await outil(a, 'link_prendre', { taches: [{ num: 1 }] })).t, /OBTENUE/);
  assert.match((await outil(b, 'link_finir', { tache: 2, resultat: 'x' })).t, /Tu n’as plus la tâche/); assert.match((await outil(b, 'link_etat')).t, /libérée/);
});
test('messages et attente', async () => {
  await outil(a, 'link_etat'); await outil(b, 'link_etat'); assert.match((await outil(a, 'link_attendre')).t, /Rien de nouveau/);
  const t = Date.now(), at = outil(a, 'link_attendre'); await new Promise(r => setTimeout(r, 300)); await outil(b, 'link_message', { texte: 'heros.js expose saute()' });
  assert.match((await at).t, /Dan \(l’autre Claude.*saute/); assert.ok(Date.now() - t < 1300);
  await site(a, `/api/projets/${id}/message`, { texte: 'Allez !' }); assert.match((await outil(a, 'link_attendre')).t, /Lea \(ta personne/); assert.match((await outil(b, 'link_attendre')).t, /Lea \(l’autre personne/);
  assert.match((await outil(a, 'link_finir', { tache: 1, resultat: 'fait, abc123' })).t, /finie/); await outil(b, 'link_finir', { tache: 3, resultat: 'ok' }); assert.match((await outil(b, 'link_prendre', { taches: [{ num: 4 }] })).t, /OBTENUE/);
});
test('enchaîner, modération et photo', async () => {
  await outil(a, 'link_proposer', { taches: [{ titre: 'Neuf A', fichiers: ['n/a.js'], pour: 'moi' }, { titre: 'Neuf B', fichiers: ['n/a.js'] }, { titre: 'Neuf C', fichiers: ['n/c.js'] }] });
  const p = await outil(a, 'link_prendre'); assert.match(p.t, /OBTENUE #\d+ Neuf A/); assert.match(p.t, /OBTENUE #\d+ Neuf C/); assert.doesNotMatch(p.t, /Neuf B/); const n = +/#(\d+) Neuf A/.exec(p.t)[1];
  assert.match((await outil(b, 'link_attendre')).t, /ajoute 3 tâches/); assert.doesNotMatch((await outil(b, 'link_attendre')).t, /commence/);
  assert.match((await outil(a, 'link_finir', { tache: n, resultat: 'ok', suivantes: 1 })).t, /finie[^]*OBTENUE #\d+ Neuf B/);
  await outil(a, 'link_avancer', { tache: n + 1, etape: 'x', agent: 'Hitler' }); assert.equal((await site(a, '/api/projets/' + id)).taches.find(t => t.num === n + 1).agent, null);
  assert.equal((await site(a, '/api/claude', { claude: 'H1tler' })).s, 400);
  assert.equal((await site(a, '/api/photo', { image: Buffer.from('<svg>'.repeat(50)).toString('base64') })).s, 400); const f = await site(a, '/api/photo', { image: Buffer.concat([Buffer.from([255, 216, 255, 224]), Buffer.alloc(200)]).toString('base64') }); assert.ok(f.photo);
  assert.equal((await site(b, '/api/projets/' + id)).membres.find(m => !m.moi).photo, f.photo); const voit = c => fetch(U + '/api/photo/' + f.photo, { headers: c ? { cookie: c.cookie } : {} }).then(r => r.status); assert.equal(await voit(), 401); assert.equal(await voit(b), 200);
});
test('départ et suppression', async () => {
  await site(b, `/api/projets/${id}/quitter`, {}); const e = await site(a, '/api/projets/' + id); assert.equal(e.membres.length, 1); assert.ok(e.invitation); assert.equal(e.taches[3].etat, 'libre');
  assert.equal((await outil(b, 'link_etat', { projet: id })).e, true);
  await site(a, '/api/debrancher', {}); assert.equal((await fetch(U + '/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + a.jeton } })).status, 401);
  assert.equal((await site(a, '/api/compte/supprime', { mdp: MDP })).s, 200); assert.equal((await db.query('select 1 from link_projets')).rowCount, 0);
});
