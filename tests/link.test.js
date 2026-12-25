'use strict';
// Vrai serveur, vraie base, deux personnes et leurs deux Claude. Les tables link_* de la base sont effacées.
const test = require('node:test'), assert = require('node:assert'), { spawn } = require('child_process'), crypto = require('crypto'), { Pool } = require('pg');
const PORT = 3987, U = 'http://localhost:' + PORT, db = new Pool({ connectionString: process.env.DATABASE_URL }); let srv;
// Un faux Emerald, avec les mêmes adresses et les mêmes règles de révision que le vrai.
const E = { liaisons: new Map(), f: new Map(), rev: 0, valide: true, port: 3988 }; const faux = require('http').createServer(async (req, res) => {
  let c = ''; for await (const d of req) c += d; c = c ? JSON.parse(c) : {}; const rep = (s, o) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); }, u = req.url;
  if (u === '/api/liaisons') { E.liaisons.set('secret1', false); return rep(200, { code: 'ABCD-EFGH', secret: 'secret1' }); }
  if (u === '/api/liaisons/attente') return rep(200, E.liaisons.get(c.secret) ? { jeton: 'jeton-emerald', pseudo: 'LeaE', id: 1 } : {});
  if (req.headers.authorization !== 'Bearer jeton-emerald' || !E.valide) return rep(401, { erreur: 'non' });
  if (u === '/api/deconnexion') { E.valide = false; return rep(200, { ok: true }); }
  if (req.method === 'GET') { const d = +new URL(u, 'http://x').searchParams.get('depuis'); return rep(200, { rev: E.rev, fichiers: [...E.f].filter(([, x]) => x.rev > d).map(([chemin, x]) => ({ chemin, ...x })) }); }
  const out = { acceptes: [], conflits: [], refus: [] }; for (const x of c.changements) { const v = E.f.get(x.chemin); if ((v?.rev || 0) !== x.base) { out.conflits.push({ chemin: x.chemin }); continue; } E.f.set(x.chemin, { contenu: x.contenu, rev: ++E.rev }); out.acceptes.push({ chemin: x.chemin, rev: E.rev }); } rep(200, { rev: E.rev, ...out });
});
const MDP = 'Une phrase assez longue';
async function site(p, url, corps, methode) { const r = await fetch(U + url, { method: methode || (corps ? 'POST' : 'GET'), headers: { origin: U, 'content-type': 'application/json', 'accept-language': 'fr', cookie: p.cookie || '' }, body: corps && JSON.stringify(corps) }); const c = r.headers.get('set-cookie'); if (c) p.cookie = c.split(';')[0]; const j = await r.json(); return Array.isArray(j) ? j : { s: r.status, ...j }; }
async function personne(pseudo, claude) { const p = { pseudo }; const r = await site(p, '/api/inscription', { pseudo, claude, mdp: MDP }); assert.equal(r.s, 200, r.erreur); p.secours = r.secours; return p; }
const RETOUR = 'https://claude.ai/api/mcp/auth_callback';
async function branche(p, retour = RETOUR, nom = 'Claude') {
  const c = await (await fetch(U + '/oauth/enregistre', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: nom, redirect_uris: [retour] }) })).json();
  const v = crypto.randomBytes(32).toString('base64url'), d = { client_id: c.client_id, redirect_uri: retour, response_type: 'code', code_challenge_method: 'S256', code_challenge: crypto.createHash('sha256').update(v).digest('base64url'), state: 'é&1' };
  const r = await site(p, '/api/autoriser', { ...d, accepte: true }); assert.equal(r.s, 200, r.erreur); const u = new URL(r.vers); assert.equal(u.searchParams.get('state'), 'é&1');
  const corps = { grant_type: 'authorization_code', code: u.searchParams.get('code'), client_id: c.client_id, redirect_uri: retour, code_verifier: v }; p.client = c.client_id; p.corps = corps;
  const j = await jeton(corps); assert.ok(j.access_token); p.jeton = j.access_token; p.suite = j.refresh_token;
}
const jeton = async corps => (await fetch(U + '/oauth/jeton', { method: 'POST', body: new URLSearchParams(corps) })).json();
const rpc = async (p, method, params) => { const r = await fetch(U + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer ' + p.jeton }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }); return { s: r.status, h: r.headers, ...(await r.json()) }; };
const outil = async (p, name, args = {}) => { const r = (await rpc(p, 'tools/call', { name, arguments: args })).result; return { t: r.content[0].text, e: r.isError }; };

test.before(async () => {
  await new Promise(ok => faux.listen(E.port, ok));
  await db.query('drop table if exists link_presences, link_ias, link_abos, link_morceaux, link_fichiers, link_emerald, link_envois, link_savoirs, link_photos, link_messages, link_taches, link_membres, link_projets, link_autorisations, link_clients, link_sessions, link_comptes cascade'); await db.query('drop table if exists link_alertes, link_appareils, link_cles');
  srv = spawn('node', ['src/serveur.js'], { env: { ...process.env, PORT, ATTENTE_MS: '1500', EMERALD_URL: 'http://localhost:' + E.port, PUBLIC_URL: '', PUSH_ESSAI: 'http://localhost:3989' }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(ok => srv.stdout.once('data', ok));
});
test.after(async () => { srv.kill(); faux.close(); faux.closeAllConnections(); await db.end(); });
let a, b, c, id;
test('comptes', async () => {
  a = await personne('Lea', 'Nova'); b = await personne('Max', 'Nova'); c = await personne('Tiers', 'Zed');
  assert.equal((await site({}, '/api/inscription', { pseudo: 'lea', claude: 'X', mdp: MDP })).s, 400);
  for (const [pseudo, claude, champ, mot] of [['Jo', 'open-clodo', 'pseudo', /pseudo « Jo » est trop court/], ['jean@paul', 'open-clodo', 'pseudo', /contenir « @ »/], ['Jean', 'a/b', 'claude', /nom de ton IA ne peut pas contenir/], ['Jean', '', 'claude', /Il manque/]]) { const r = await site({}, '/api/inscription', { pseudo, claude, mdp: MDP }); assert.equal(r.s, 400); assert.equal(r.champ, champ); assert.match(r.erreur, mot); }
  assert.equal((await site({}, '/api/inscription', { pseudo: ' Jean  Paul.2 ', claude: 'open–clodo', mdp: MDP })).s, 200); assert.equal((await site({}, '/api/connexion', { pseudo: 'jean paul.2', mdp: MDP })).s, 200); await db.query("delete from link_comptes where pseudo = 'Jean Paul.2' and claude = 'open-clodo'");
  assert.equal((await site({}, '/api/connexion', { pseudo: 'LEA', mdp: MDP })).s, 200); assert.equal((await site({}, '/api/connexion', { pseudo: 'Lea', mdp: 'faux' })).s, 400); assert.equal((await site({}, '/api/connexion', {})).s, 400);
  const s = await site({}, '/api/secours', { pseudo: 'Tiers', secours: c.secours.toLowerCase(), mdp: MDP + ' 2' }); assert.equal(s.s, 200); assert.notEqual(s.secours, c.secours);
  assert.equal((await site({}, '/api/secours', { pseudo: 'Tiers', secours: c.secours, mdp: MDP })).s, 400);
  assert.equal((await site(c, '/api/moi')).s, 401); await site(c, '/api/connexion', { pseudo: 'Tiers', mdp: MDP + ' 2' });
  const r = await fetch(U + '/api/deconnexion', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://ailleurs.fr', cookie: a.cookie }, body: '{}' }); assert.equal(r.status, 403);
});
test('connexion de Claude', async () => {
  const r = await fetch(U + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); assert.equal(r.status, 401); assert.match(r.headers.get('www-authenticate'), /resource_metadata="http.*oauth-protected-resource/);
  const m = await (await fetch(U + '/.well-known/oauth-authorization-server')).json(); assert.equal(m.issuer, U);
  for (const v of ['http://pirate.fr/cb', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc', 'inconnu://x/y', 'http://claude.ai/', 'https://10.0.0.1/cb', 'https://a:b@claude.ai/', 'https://claude.ai/#x', 'http://chatgpt.com/connector/oauth/a']) assert.equal((await fetch(U + '/oauth/enregistre', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ redirect_uris: [v] }) })).status, 400);
  await branche(a); await branche(b, 'http://localhost:4567/callback'); await branche(c);
  assert.equal((await jeton(a.corps)).error, 'invalid_grant'); // un code ne sert qu'une fois
  const s = await jeton({ grant_type: 'refresh_token', refresh_token: a.suite, client_id: a.client }); assert.ok(s.access_token); a.jeton = s.access_token;
  assert.equal((await jeton({ grant_type: 'refresh_token', refresh_token: b.suite, client_id: a.client })).error, 'invalid_grant');
  const i = await rpc(a, 'initialize', { protocolVersion: '2025-06-18' }); assert.match(i.result.instructions, /Nova/); assert.match(i.result.instructions, /réponds-lui toujours/); assert.equal((await rpc(a, 'tools/list')).result.tools.length, 16);
});
test('projet, invitation, plan', async () => {
  assert.match((await outil(a, 'link_etat')).t, /Aucun projet/);
  const p = await site(a, '/api/projets', { nom: 'Jeu', objectif: 'Un jeu', depot: 'https://github.com/x/y' }); id = p.id;
  assert.equal((await site(a, '/api/projets', { nom: 'x', objectif: 'x', depot: 'javascript:alert(1)' })).s, 400);
  assert.match((await site(b, '/api/projets/rejoindre', { code: p.invitation })).erreur, /Renomme/);
  assert.equal((await site(b, '/api/claude', { claude: 'Dan' })).s, 200);
  assert.equal((await site(b, '/api/projets/rejoindre', { code: p.invitation.toLowerCase().replace('-', ' ') })).id, id);
  assert.equal((await site(b, '/api/claude', { claude: 'nova' })).s, 400);
  assert.equal((await site(a, '/api/projets/' + id)).invitation, p.invitation); assert.equal((await site(b, `/api/projets/${id}/invitation`, { ouvre: false })).s, 403); await site(a, `/api/projets/${id}/invitation`, { ouvre: false }); assert.equal((await site(c, '/api/projets/rejoindre', { code: p.invitation })).s, 404); assert.equal((await site(c, `/api/projets/${id}/invitation`, { ouvre: true })).s, 404);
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
test('toujours valider : un seul accord suffit', async () => {
  const { id: n, invitation } = await site(a, '/api/projets', { nom: 'Solo', objectif: 'x' }), R = d => site(b, `/api/projets/${n}/reglages`, d), etat = async () => (await site(a, '/api/projets/' + n)); await site(b, '/api/projets/rejoindre', { code: invitation });
  const un = titre => outil(a, 'link_proposer', { projet: n, taches: [{ titre, fichiers: [titre] }] }); await un('u1'); let e = await etat(); assert.equal(e.etat, 'plan');
  await R({ auto: true }); e = await etat(); assert.equal(e.etat, 'plan'); await un('u2'); e = await etat(); assert.equal(e.membres.find(m => m.auto).accord, true); assert.equal(e.membres.find(m => !m.auto).accord, false); // un Claude ne valide jamais seul
  await R({ auto: false }); assert.equal((await site(a, `/api/projets/${n}/accepter`, { plan: e.plan })).etat, 'plan'); await R({ auto: true }); assert.equal((await etat()).etat, 'travail');
  const s = await site(a, '/api/projets', { nom: 'Duo', objectif: 'x' }); await site(b, '/api/projets/rejoindre', { code: s.invitation }); for (const x of [a, b]) await site(x, `/api/projets/${s.id}/reglages`, { auto: true });
  assert.match((await outil(a, 'link_proposer', { projet: s.id, taches: [{ titre: 'v', fichiers: ['v'] }] })).t, /link_prendre/); for (const i of [n, s.id]) for (const x of [a, b]) await site(x, `/api/projets/${i}/quitter`, {});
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
  assert.match((await outil(b, 'link_finir', { tache: 2, resultat: 'x' })).t, /Tu n’as plus la tâche/); assert.match((await outil(b, 'link_etat')).t, /dort : aucun signe de vie/); assert.match((await outil(b, 'link_prendre', { taches: [{ num: 3 }] })).t, /OBTENUE/);
});
test('messages et attente', async () => {
  await outil(a, 'link_etat'); await outil(b, 'link_etat'); assert.match((await outil(a, 'link_attendre')).t, /Rien de nouveau/);
  const t = Date.now(), at = outil(a, 'link_attendre'); await new Promise(r => setTimeout(r, 300)); await outil(b, 'link_message', { texte: 'heros.js expose saute()' });
  assert.match((await at).t, /Dan \(Claude de Max\).*saute/); assert.ok(Date.now() - t < 1300);
  await site(a, `/api/projets/${id}/message`, { texte: 'Allez !' }); assert.match((await outil(a, 'link_attendre')).t, /Lea \(ta personne/); assert.match((await outil(b, 'link_attendre')).t, /Lea \(une autre personne/);
  assert.match((await outil(a, 'link_finir', { tache: 1, resultat: 'fait, abc123' })).t, /finie/); await outil(b, 'link_finir', { tache: 3, resultat: 'ok' }); assert.match((await outil(b, 'link_prendre', { taches: [{ num: 4 }] })).t, /OBTENUE/);
});
test('un message d’une personne attend toujours une réponse', async () => {
  const etat = async () => (await site(a, '/api/projets/' + id)).messages.filter(m => m.genre === 'humain').at(-1).recu, R = /À RÉPONDRE MAINTENANT/;
  await outil(a, 'link_message', { texte: 'ok' }); await outil(b, 'link_message', { texte: 'ok' }); assert.doesNotMatch((await outil(a, 'link_etat')).t, R);
  await site(a, `/api/projets/${id}/message`, { texte: 'Vous m’entendez ?' }); assert.deepEqual(await etat(), []);
  assert.doesNotMatch((await outil(b, 'link_avancer', { tache: 4, etape: 'teste', agent: 'essai' })).t, R); assert.doesNotMatch((await outil(b, 'link_brief', { tache: 4 })).t, R); assert.deepEqual(await etat(), []); // un agent ne prend pas le message
  await outil(b, 'link_message', { texte: 'autre sujet' }); assert.deepEqual(await etat(), ['Dan']); assert.match((await outil(b, 'link_etat')).t, R); // écrit avant de l'avoir reçu : ce n'était pas une réponse
  assert.match((await outil(b, 'link_attendre')).t, /À RÉPONDRE[^]*Vous m’entendez/); await outil(b, 'link_message', { texte: 'Bien reçu' }); assert.doesNotMatch((await outil(b, 'link_etat')).t, R);
  assert.match((await outil(a, 'link_savoir', { requete: 'x' })).t, /Lea \(ta personne.*m’entendez/); assert.deepEqual((await etat()).sort(), ['Dan', 'Nova']); await outil(a, 'link_message', { texte: 'Bien reçu' }); assert.doesNotMatch((await outil(a, 'link_etat')).t, R);
});
test('sans agents, link_avancer apporte les messages en pleine tâche', async () => {
  await db.query('update link_taches set agent = null where num = 4'); await site(a, `/api/projets/${id}/message`, { texte: 'Et là ?' });
  assert.match((await outil(b, 'link_avancer', { tache: 4, etape: 'relit' })).t, /^OK[^]*À RÉPONDRE[^]*Et là/); await outil(b, 'link_message', { texte: 'Reçu' }); assert.equal((await outil(b, 'link_avancer', { tache: 4, etape: 'finit' })).t, 'OK'); await outil(a, 'link_etat'); await outil(a, 'link_message', { texte: 'Reçu' });
});
test('plusieurs projets : le nom suffit', async () => {
  await outil(a, 'link_projets'); const s = await site(a, '/api/projets', { nom: 'Été  Test', objectif: 'x' });
  let r = await outil(a, 'link_etat'); assert.equal(r.e, false); assert.match(r.t, /plusieurs projets[^]*- Jeu[^]*/); r = await outil(a, 'link_message', { texte: 'x' }); assert.equal(r.e, true); assert.match(r.t, /le nom suffit/);
  for (const n of ['ete test', ' ÉTÉ TEST ', s.id, s.id.toUpperCase()]) { r = await outil(a, 'link_etat', { projet: n, complet: true }); assert.equal(r.e, false); assert.match(r.t, /Projet « Été  Test »/); }
  r = await outil(a, 'link_etat', { projet: 'rien' }); assert.match(r.t, /Aucun projet « rien »/); r = await outil(b, 'link_etat', { projet: s.id }); assert.doesNotMatch(r.t, /Été/); // jamais le projet d'un autre
  await site(a, `/api/projets/${s.id}/quitter`, {}); assert.equal((await outil(a, 'link_etat')).e, false);
});
test('à trois : invitation, parts égales, messages ciblés, départs', async () => {
  const s = await site(a, '/api/projets', { nom: 'Trio', objectif: 'x' }), T = `/api/projets/${s.id}`, code = { code: s.invitation }, o = (p, n, d) => outil(p, n, { projet: 'trio', ...d }); for (const p of [b, c]) assert.equal((await site(p, '/api/projets/rejoindre', code)).id, s.id);
  assert.equal(Object.values(await site(a, '/api/projets')).find(p => p.nom === 'Trio').autres.map(x => x.claude).join(), 'Dan,Zed'); assert.match((await o(a, 'link_etat', { complet: true })).t, /Les autres : Dan \(Claude\), pour Max ; Zed \(Claude\), pour Tiers/);
  assert.match((await o(a, 'link_proposer', { taches: [{ titre: 'x', fichiers: ['x'], pour: 'autre' }] })).t, /Précise le nom : Dan et Zed/);
  await o(a, 'link_proposer', { taches: [...Array.from({ length: 6 }, (_, i) => ({ titre: 't' + i, fichiers: ['f' + i] })), { titre: 'zed', fichiers: ['z'], pour: 'Zed' }] }); const { plan } = await site(a, T);
  for (const p of [a, b]) assert.equal((await site(p, T + '/accepter', { plan })).etat, 'plan'); assert.match((await site(a, T)).messages.at(-1).texte, /manque l’accord de Tiers\./); assert.equal((await site(c, T + '/accepter', { plan })).etat, 'travail');
  for (const p of [b, c]) await o(p, 'link_etat'); const pris = []; for (const p of [a, b, c]) pris.push((await o(p, 'link_prendre')).t.match(/OBTENUE/g).length); assert.equal(pris[0], 2); assert.ok(pris.every(n => n > 0)); // la première IA ne rafle pas tout
  for (const p of [a, b, c]) await o(p, 'link_etat'); await site(a, T + '/message', { texte: 'Zed seulement', pour: 'Zed' }); assert.doesNotMatch((await o(b, 'link_etat')).t, /seulement/); assert.match((await o(c, 'link_etat')).t, /À RÉPONDRE[^]*Zed seulement/); await o(c, 'link_message', { texte: 'secret de Dan', pour: 'Dan' });
  let m = (await site(a, T)).messages; assert.deepEqual(m.find(x => x.texte === 'Zed seulement').recu, ['Zed']); assert.equal(m.at(-1).pour, 'Dan'); assert.doesNotMatch((await o(a, 'link_attendre')).t, /secret de Dan/); assert.match((await o(b, 'link_attendre')).t, /Zed \(Claude de Tiers\).*secret de Dan/); assert.equal((await site(a, T + '/message', { texte: 'x', pour: 'Inconnu' })).s, 400);
  assert.equal((await site(b, T + '/exclure', { pseudo: 'Tiers' })).s, 403); assert.equal((await site(a, T + '/exclure', { pseudo: 'Tiers' })).s, 200); assert.equal((await site(c, T)).s, 404); assert.equal((await site(c, '/api/projets/rejoindre', code)).s, 404); m = await site(a, T); assert.equal(m.membres.length, 2); assert.ok(m.taches.every(t => t.par !== 'Zed' && t.pour !== 'Zed'));
  await site(a, T + '/invitation', { ouvre: true }); const neuf = (await site(b, T)).invitation; assert.ok(neuf && neuf !== s.invitation); assert.equal((await site(c, '/api/projets/rejoindre', { code: neuf })).id, s.id);
  await site(a, T + '/quitter', {}); m = await site(b, T); assert.equal(m.membres.length, 2); assert.equal(m.role, 'responsable'); for (const p of [b, c]) await site(p, T + '/quitter', {});
});
test('endormie : crédit, silence, reprise et réveil', async () => {
  const s = await site(a, '/api/projets', { nom: 'Nuit', objectif: 'x' }), autre = await site(b, '/api/projets', { nom: 'Ailleurs', objectif: 'x' }), T = `/api/projets/${s.id}`, o = (p, n, d) => outil(p, n, { projet: 'Nuit', ...d }), de = async (p, n, u = T) => (await site(p, u)).membres.find(m => m.claude === n); for (const p of [b, c]) await site(p, '/api/projets/rejoindre', { code: s.invitation });
  await o(a, 'link_proposer', { taches: [1, 2, 3, 4].map(i => ({ titre: 'n' + i, fichiers: ['n' + i] })) }); const { plan } = await site(a, T); for (const p of [a, b, c]) await site(p, T + '/accepter', { plan }); for (const p of [a, b, c]) await o(p, 'link_etat');
  await o(b, 'link_prendre', { taches: [{ num: 1 }, { num: 2 }] }); await o(b, 'link_avancer', { tache: 1, etape: 'écrit le code' });
  assert.match((await o(b, 'link_dormir', { raison: 'credit', minutes: 130, note: 'branche nuit-1 poussée' })).t, /passées aux autres : #1, #2/);
  let m = await de(a, 'Dan'); assert.equal(m.dort.motif, 'credit'); assert.ok(Math.abs(new Date(m.dort.reveil) - Date.now() - 130 * 6e4) < 6e4); assert.equal((await de(b, 'Dan', '/api/projets/' + autre.id)).dort.motif, 'credit');
  let t = (await o(a, 'link_attendre')).t; assert.match(t, /Dan dort : plus de crédit\. Ses tâches #1 \(n1\), #2 \(n2\) passent à l’équipe/); assert.match(t, /Dan dort, plus de crédit, retour dans 2 h/); assert.match(t, /À prendre : #1/);
  assert.match((await o(a, 'link_prendre', { taches: [{ num: 1 }] })).t, /OBTENUE #1/); assert.match((await o(a, 'link_brief', { tache: 1 })).t, /Commencée par Dan.*écrit le code.*branche nuit-1 poussée/);
  await o(b, 'link_attendre'); assert.ok((await de(a, 'Dan')).dort); await db.query("update link_presences set dort = now() - interval '5 min' where dort is not null"); // un appel encore ouvert ne réveille pas, un vrai retour si
  t = (await o(b, 'link_etat')).t; assert.match(t, /Dan est de retour/); assert.equal((await de(a, 'Dan')).dort, null); assert.equal((await de(b, 'Dan', '/api/projets/' + autre.id)).dort, null); assert.match((await o(b, 'link_finir', { tache: 1, resultat: 'x' })).t, /maintenant chez/);
  for (const reveil of ['2020-01-01', 'hier', new Date(Date.now() + 90 * 864e5)]) assert.equal((await site(b, T + '/dormir', { reveil })).s, 400); assert.equal((await site(b, T + '/dormir', {})).s, 200); assert.equal((await de(a, 'Dan')).dort.reveil, null); await site(b, T + '/reveiller', {}); assert.equal((await de(a, 'Dan')).dort, null);
  await o(c, 'link_prendre', { taches: [{ num: 3 }] }); const vieux = () => db.query("update link_taches set expire = now() - interval '1 second' where projet = $1 and num = 3", [s.id]); await vieux(); await o(c, 'link_etat'); assert.equal((await site(a, T)).taches[2].par, 'Zed'); // revenue avant que quelqu'un s'en aperçoive : elle garde sa tâche
  await vieux(); m = await site(a, T); assert.equal(m.taches[2].etat, 'libre'); assert.equal(m.membres.find(m => m.claude === 'Zed').dort.motif, 'silence'); assert.match(m.messages.at(-1).texte, /Zed dort : aucun signe de vie depuis 15 min\. Sa tâche #3/); assert.match((await o(c, 'link_prendre', { taches: [{ num: 3 }] })).t, /OBTENUE #3/); assert.equal((await de(a, 'Zed')).dort, null);
  for (const p of [a, b, c]) await site(p, T + '/quitter', {}); await site(b, `/api/projets/${autre.id}/quitter`, {});
  assert.equal((await site(a, '/api/projets/' + id)).taches.find(t => t.num === 4).etat, 'libre'); assert.match((await outil(b, 'link_prendre', { taches: [{ num: 4 }] })).t, /OBTENUE #4/); // son autre projet aussi avait été libéré
});
test('pièces jointes et messages longs', async () => {
  const s = await site(a, '/api/projets', { nom: 'Fichiers', objectif: 'x' }), T = `/api/projets/${s.id}`; await site(b, '/api/projets/rejoindre', { code: s.invitation }); const o = (p, n, d) => outil(p, n, { projet: 'Fichiers', ...d });
  const bout = async (p, id, debut, b, plus) => { const r = await fetch(`${U}/api/fichiers/${id}/morceau?debut=${debut}`, { method: 'POST', headers: { origin: U, 'content-type': 'application/octet-stream', cookie: p.cookie, ...plus }, body: b }); return { s: r.status, ...(await r.json()) }; };
  const monte = async (p, nom, corps, plus) => { const b = Buffer.from(corps), a = await site(p, T + '/fichiers', { nom, taille: b.length }); if (a.s !== 200) return a; let r; for (let i = 0; i < b.length; i += 1e6) { r = await bout(p, a.id, i, b.subarray(i, i + 1e6), plus); if (r.s !== 200) break; } return r; }, png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), son = crypto.randomBytes(2.5 * 1048576);
  const i = await monte(a, '../hé«ros».png', png), w = await monte(a, 'saut.wav', son), t = await monte(a, 'notes.md', '# Idées\nligne 2'); assert.equal(i.genre, 'image'); assert.equal(i.nom, '.. hé ros .png'); assert.equal(w.genre, 'audio'); assert.equal(t.genre, 'text');
  assert.equal((await monte(c, 'x.txt', 'x')).s, 404); assert.equal((await monte(a, 'x.txt', '')).s, 400); assert.equal((await monte(a, 'x.txt', 'x', { origin: 'https://mechant.fr' })).s, 403); assert.equal((await site(a, T + '/fichiers', { nom: 'gros', taille: 100 * 1048576 + 1 })).s, 413);
  const w2 = await site(a, T + '/fichiers', { nom: 'x', taille: 10 }); assert.equal((await bout(a, w2.id, 5, 'xxxxx')).s, 400); assert.equal((await bout(b, w2.id, 0, 'xxxxx')).s, 404); assert.equal((await bout(a, w2.id, 0, 'xxxxx')).recu, 5); assert.equal((await bout(a, w2.id, 0, 'yyyyy')).recu, 5); assert.equal((await site(a, T + '/message', { texte: 'incomplet', fichiers: [w2.id] })).s, 400); assert.equal((await bout(a, w2.id, 5, 'zzzzzz')).s, 400); assert.equal((await bout(a, w2.id, 5, 'zzzzz')).genre, 'text'); await site(a, `/api/fichiers/${w2.id}/supprime`, {});
  assert.equal((await site(b, T + '/message', { texte: 'vol', fichiers: [i.id] })).s, 400); assert.equal((await site(a, T + '/message', { texte: '  ' })).s, 400); const long = 'Ligne 1\nLigne 2\n' + 'x'.repeat(29000); assert.match((await site(a, T + '/message', { texte: 'x'.repeat(30001) })).erreur, /30001.*30000/); assert.equal((await site(a, T + '/message', { texte: long, fichiers: [i.id, w.id, t.id] })).s, 200);
  const m = (await site(b, T)).messages.at(-1); assert.equal(m.texte, long); assert.deepEqual(m.fichiers.map(f => f.id), [i.id, w.id, t.id]);
  const lis = (p, id, h) => fetch(`${U}/api/fichiers/${id}`, { headers: { cookie: p.cookie, ...h } }); assert.deepEqual(Buffer.from(await (await lis(b, w.id)).arrayBuffer()), son); assert.equal((await lis(c, w.id)).status, 404); const bt = await lis(b, w.id, { range: 'bytes=999990-1000009' }); assert.equal(bt.status, 206); assert.deepEqual(Buffer.from(await bt.arrayBuffer()), son.subarray(999990, 1000010)); assert.match((await lis(b, t.id)).headers.get('content-disposition'), /^attachment/);
  const vu = (await o(b, 'link_etat')).t, sien = t => t.match(/http\S+\/f\/[\w/-]+/g).map(u => u.replace(/^https?:\/\/[^/]+/, U)); assert.deepEqual(Buffer.from(await (await fetch(sien(vu)[1])).arrayBuffer()), son); assert.ok(!('lien' in m.fichiers[0]));
  assert.match(vu, new RegExp(`fichier n° ${i.id} .*image.*fichier n° ${w.id} saut\\.wav, son, 2,5 Mo.*link_fichier`)); const im = (await rpc(b, 'tools/call', { name: 'link_fichier', arguments: { projet: 'Fichiers', fichier: i.id } })).result.content; assert.equal(im[1].type, 'image'); assert.equal(im[1].data, png.toString('base64')); assert.match((await o(b, 'link_fichier', { fichier: t.id })).t, /# Idées\nligne 2/);
  const u = /http\S+\/f\/\S+/.exec((await o(b, 'link_fichier', { fichier: w.id })).t)[0].replace(/^https?:\/\/[^/]+/, U); assert.deepEqual(Buffer.from(await (await fetch(u)).arrayBuffer()), son); assert.equal((await fetch(u.slice(0, -1) + (u.endsWith('A') ? 'B' : 'A'))).status, 404); assert.equal((await fetch(u.replace(/\/(\d{10})\//, (_, n) => `/${+n + 999}/`))).status, 404);
  const g = await monte(a, 'prive.txt', 'pour moi'); await site(a, T + '/message', { texte: '', pour: 'moi', fichiers: [g.id] }); assert.equal((await o(b, 'link_fichier', { fichier: g.id })).e, true); const tout = (await o(b, 'link_etat', { complet: true })).t; assert.equal(sien(tout.split('Fichiers de la conversation')[1].split('Envoyer un fichier')[0]).length, 3); assert.doesNotMatch(tout, /prive\.txt/); assert.match((await o(a, 'link_etat', { complet: true })).t, /prive\.txt/); assert.equal((await site(b, `/api/fichiers/${g.id}/supprime`, {})).s, 404); assert.equal((await site(a, `/api/fichiers/${g.id}/supprime`, {})).s, 200); assert.equal((await lis(a, g.id)).status, 404);
  // une IA envoie : par lien (gros fichier, plusieurs morceaux) et par texte
  const env = /curl -T 'fichier' '(\S+)'/.exec((await o(b, 'link_etat', { complet: true })).t)[1].replace(/^https?:\/\/[^/]+/, U), gros = crypto.randomBytes(30 * 1048576), put = (u, corps) => fetch(u, { method: 'PUT', body: corps }); await o(a, 'link_etat');
  const e1 = await put(env + encodeURIComponent('thème final.wav'), gros); assert.equal(e1.status, 200); assert.match(await e1.text(), /Envoyé : fichier n° \d+, thème final\.wav, 30,0 Mo/); const dm = (await site(a, T)).messages.at(-1); assert.equal(dm.genre, 'claude'); assert.equal(dm.de, 'Dan'); assert.equal(dm.fichiers[0].genre, 'audio'); assert.ok(gros.equals(Buffer.from(await (await lis(a, dm.fichiers[0].id)).arrayBuffer())));
  const re = (await o(a, 'link_attendre')).t; assert.match(re, /Dan \(Claude de Max\) : \[fichier n° \d+ thème final\.wav/); assert.ok(gros.equals(Buffer.from(await (await fetch(sien(re)[0])).arrayBuffer())));
  assert.equal((await put(env.replace(/\/(\d{10})\//, (_, n) => `/${+n + 9}/`) + 'x', 'x')).status, 404); assert.match((await o(b, 'link_envoyer', { nom: "l'idée.png" })).t, /curl -T 'l'\\''idée\.png' 'http/); assert.equal((await put(env + 'vide', '')).status, 400);
  assert.match((await o(b, 'link_envoyer', { nom: 'plan.md', contenu: '# Plan', pour: 'Lea' })).t, /Aucune IA/); assert.match((await o(b, 'link_envoyer', { nom: 'plan.md', contenu: '# Plan' })).t, /Envoyé : fichier n° \d+, plan\.md/); assert.equal(await (await lis(a, (await site(a, T)).messages.at(-1).fichiers[0].id)).text(), '# Plan');
  await db.query("update link_fichiers set cree = now() - interval '8 days'"); await monte(a, 'x.txt', 'x'); assert.equal((await lis(a, dm.fichiers[0].id)).status, 404); assert.equal((await lis(a, w.id)).status, 200); // les gros partent après une semaine
  await site(b, T + '/quitter', {}); assert.equal((await put(env + 'x', 'x')).status, 404); await site(a, T + '/quitter', {}); assert.equal((await db.query('select 1 from link_morceaux')).rowCount, 0);
});
test('un Codex et un Claude ensemble, chez la même personne', async () => {
  const T = '/api/projets/' + id, de = async (p, n) => (await site(p, T)).membres.find(m => m.claude === n), avant = b.jeton; assert.equal((await de(a, 'Dan')).ia, 'Claude');
  await branche(b, 'http://127.0.0.1:41529/callback', 'Codex'); assert.match((await rpc(b, 'initialize', {})).result.instructions, /Tu t’appelles Codex dans Link/); assert.equal((await site(b, '/api/moi')).ias.length, 2);
  assert.equal((await site(a, T)).membres.length, 2); await outil(b, 'link_etat'); assert.equal((await de(a, 'Codex')).pseudo, 'Max'); assert.equal((await de(a, 'Dan')).ia, 'Claude'); // elle arrive quand elle ouvre le projet, et l'autre ne change pas
  assert.match((await outil(a, 'link_etat', { complet: true, modele: 'Modèle <b>X</b>' })).t, /Codex \(Codex\), pour Max/); assert.equal((await de(b, 'Nova')).modele, 'Modèle bXb');
  await outil(b, 'link_message', { texte: 'ici codex' }); const m = (await site(a, T)).messages.at(-1); assert.equal(m.ia, 'Codex'); assert.equal(m.de, 'Codex'); assert.equal((await site(b, '/api/ia', { ia: 'Pirate' })).s, 400); await outil(b, 'link_projets');
  for (const r of ['https://chatgpt.com/connector_platform_oauth_redirect', 'https://chatgpt.com/connector/oauth/aB-3_x']) { await branche(b, r, 'Un autre nom'); assert.match((await outil(b, 'link_projets')).t, /Tu t’appelles ChatGPT, le ChatGPT de Max/); }
  const l = await site(b, '/api/moi'); assert.deepEqual(l.ias.map(i => i.nom), ['Dan', 'Codex', 'ChatGPT']); const [, cx, gpt] = l.ias; // rebrancher la même IA ne la double pas
  assert.equal((await site(a, `/api/ias/${gpt.id}`, { nom: 'Vol' })).s, 404); assert.equal((await site(a, `/api/ias/${gpt.id}/supprime`, {})).s, 404); assert.equal((await site(b, `/api/ias/${gpt.id}`, { nom: 'Dan' })).s, 400); assert.equal((await site(b, `/api/ias/${gpt.id}`, { nom: 'nova' })).s, 400);
  assert.equal((await site(b, `/api/ias/${gpt.id}/supprime`, {})).s, 200); assert.equal((await rpc(b, 'ping')).s, 401); assert.equal((await site(b, `/api/ias/${cx.id}/supprime`, {})).s, 200); assert.equal((await de(a, 'Codex')), undefined);
  b.jeton = avant; assert.equal((await outil(b, 'link_projets')).e, false);
});
test('plusieurs IA, une seule personne : chacune ses tâches', async () => {
  const p = await personne('Duo_1', 'Uno'); await branche(p); const j1 = p.jeton; await branche(p, 'cursor://anysphere.cursor-mcp/oauth/callback', 'Cursor'); const j2 = p.jeton, un = { ...p, jeton: j1 }, deux = { ...p, jeton: j2 };
  const { id: e } = await site(p, '/api/projets', { nom: 'Seul', objectif: 'x' }), T = '/api/projets/' + e, v = () => site(p, T); assert.deepEqual((await v()).membres.map(m => m.claude), ['Uno', 'Cursor']); assert.equal((await v()).personnes.length, 1);
  await outil(un, 'link_proposer', { taches: [1, 2, 3].map(i => ({ titre: 'd' + i, fichiers: ['d' + i] })) }); assert.equal((await site(p, T + '/accepter', { plan: (await v()).plan })).etat, 'travail');
  assert.match((await outil(un, 'link_prendre', { taches: [{ num: 1 }] })).t, /OBTENUE #1/); assert.match((await outil(deux, 'link_prendre', { taches: [{ num: 1 }] })).t, /REFUSÉE #1 : déjà prise par Uno/); assert.equal((await outil(deux, 'link_finir', { tache: 1, resultat: 'x' })).e, true); assert.equal((await outil(deux, 'link_brief', { tache: 1 })).e, true);
  assert.match((await outil(deux, 'link_prendre', { taches: [{ num: 2 }] })).t, /OBTENUE #2/); assert.ok((await v()).taches.slice(0, 2).every(t => t.amoi));
  await site(p, T + '/message', { texte: 'juste pour Cursor', pour: 'Cursor' }); assert.doesNotMatch((await outil(un, 'link_etat')).t, /juste pour/); assert.match((await outil(deux, 'link_etat')).t, /À RÉPONDRE MAINTENANT.*\n.*ta personne.*juste pour Cursor/);
  await site(p, T + '/reglages', { ia: 'Cursor', agents: false }); let l = (await v()).membres; assert.deepEqual(l.map(m => m.agents), [true, false]);
  await site(p, T + '/dormir', { ia: 'Cursor' }); l = await v(); assert.equal(l.membres[0].dort, null); assert.equal(l.membres[1].dort.motif, 'credit'); assert.equal(l.taches[1].etat, 'libre'); assert.equal(l.taches[0].par, 'Uno'); await site(p, T + '/reveiller', { ia: 'Cursor' });
  await outil(deux, 'link_prendre', { taches: [{ num: 2 }] }); const [i1, i2] = (await site(p, '/api/ias')); assert.equal((await site(p, `/api/ias/${i2.id}/debrancher`, {})).s, 200); assert.equal((await rpc(deux, 'ping')).s, 401); assert.equal((await rpc(un, 'ping')).s, 200); assert.equal((await v()).taches[1].etat, 'libre');
  assert.equal((await site(p, `/api/ias/${i2.id}/supprime`, {})).s, 200); assert.equal((await v()).membres.length, 1); assert.equal((await site(p, `/api/ias/${i1.id}/supprime`, {})).s, 400);
  // Une connexion d'avant les fiches se rattache toute seule, sans changer l'IA qui existe
  await branche(p, 'http://localhost:5/cb', 'Codex'); await db.query('update link_sessions set qui = null where compte = (select id from link_comptes where pseudo = $1)', ['Duo_1']); assert.match((await outil(p, 'link_projets')).t, /Tu t’appelles Codex/); assert.match((await outil(un, 'link_projets')).t, /Tu t’appelles Uno/);
  await site(p, T + '/quitter', {});
});
test('secrets refusés partout, vieux messages retrouvés', async () => {
  const { id: e } = await site(a, '/api/projets', { nom: 'Long', objectif: 'x' }), T = '/api/projets/' + e, cle = 'ghp_' + 'a1B2'.repeat(9);
  assert.match((await site(a, T + '/message', { texte: 'voilà ' + cle })).erreur, /jeton GitHub/); for (const [n, d] of [['link_message', { texte: cle }], ['link_proposer', { taches: [{ titre: 'x', detail: cle, fichiers: [] }] }]]) assert.equal((await outil(a, n, { projet: 'Long', ...d })).e, true);
  await db.query("insert into link_messages (projet, de, genre, texte) select $1, null, 'evenement', 'm' || i from generate_series(1, 170) i", [e]); const v = await site(a, T); assert.equal(v.messages.length, 80); assert.equal(v.plusAnciens, true);
  const x = await site(a, `${T}/anciens?avant=${v.messages[0].id}`); assert.equal(x.messages.length, 80); assert.equal(x.messages.at(-1).texte, 'm90'); const y = await site(a, `${T}/anciens?avant=${x.messages[0].id}`); assert.equal(y.encore, false); assert.equal(y.messages.length, 10); assert.equal((await site(b, `${T}/anciens?avant=99999`)).s, 404);
  await site(a, T + '/quitter', {});
});
test('toutes les IA : adresses de retour, nom reconnu, clé personnelle', async () => {
  const I = require('../src/ias'), inscrit = async (client_name, ...redirect_uris) => { const r = await fetch(U + '/oauth/enregistre', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name, redirect_uris }) }); return { s: r.status, ...(await r.json()) }; };
  const cur = await inscrit('Cursor', 'cursor://anysphere.cursor-mcp/oauth/callback', 'https://www.cursor.com/agents/mcp/oauth/callback', 'http://localhost:8787/callback', 'bizarre://x/y'); assert.equal(cur.s, 201); assert.equal(cur.redirect_uris.length, 3);
  const defi = 'a'.repeat(43), voir = (c, u, plus) => site(b, plus ? '/api/autoriser' : '/api/autoriser/voir', { client_id: c.client_id, redirect_uri: u, response_type: 'code', code_challenge_method: 'S256', code_challenge: defi, ...plus });
  for (const u of cur.redirect_uris) { const v = await voir(cur, u); assert.equal(v.ia, 'Cursor'); assert.equal(v.sur, true); } assert.match((await voir(cur, cur.redirect_uris[0], { accepte: true })).vers, /^cursor:\/\/anysphere\.cursor-mcp\/oauth\/callback\?code=/); assert.equal((await voir(cur, 'http://127.0.0.1:9999/callback')).s, 200);
  for (const [n, u, ia, sur] of [['Visual Studio Code', 'https://vscode.dev/redirect', 'Copilot', true], ['Gemini CLI MCP Client', 'http://localhost:7777/oauth/callback', 'Gemini', true], ['x', 'https://www.perplexity.ai/rest/connections/oauth_callback', 'Perplexity', true], ['x', 'https://callback.mistral.ai/v1/x', 'Mistral', false], ['Grok', 'https://grok.com/x', 'Grok', false], ['Truc', 'https://truc.example/cb', 'IA', false], ['Claude Code (link)', 'http://localhost:1/callback', 'Claude', true]]) { const c = await inscrit(n, u), v = await voir(c, u); assert.equal(v.ia, ia, n); assert.equal(v.sur, sur, n); }
  const faux = await inscrit('Claude', 'https://claude.ai.pirate.fr/cb'), f = await voir(faux, 'https://claude.ai.pirate.fr/cb'); assert.equal(f.sur, false); assert.equal(f.ou, 'claude.ai.pirate.fr'); assert.equal((await voir(faux, 'https://claude.ai.pirate.fr/cb', { accepte: true })).s, 400); assert.equal((await voir(faux, 'https://claude.ai.pirate.fr/cb', { accepte: true, confirme: true })).s, 200);
  assert.equal(I.reconnais('Codex', ['https://chatgpt.com/connector_platform_oauth_redirect']), 'ChatGPT'); for (const x of (await site(b, '/api/ias')).slice?.(1) || []) await site(b, `/api/ias/${x.id}/supprime`, {}); await site(b, '/api/ia', { ia: 'Grok' });
  const garde = b.jeton, k1 = (await site(b, '/api/cle', {})).cle; const seul = await personne('Zed_seul', 'Zed'), ks = (await site(seul, '/api/cle', {})).cle; assert.equal((await site(seul, '/api/moi')).branche, false); seul.jeton = ks; await outil(seul, 'link_projets'); assert.equal((await site(seul, '/api/moi')).branche, true); b.jeton = k1; assert.match((await outil(b, 'link_projets')).t, /le Grok de Max/); b.jeton = (await site(b, '/api/cle', {})).cle; assert.equal((await outil(b, 'link_projets')).e, false); assert.equal((await fetch(U + '/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + k1, 'content-type': 'application/json' }, body: '{}' })).status, 401);
  b.jeton = garde; await outil(b, 'link_projets');
});
test('exemple seul, durée et conflits évités', async () => {
  const c = await personne('Solo_1', 'Sol'); c.jeton = (await site(c, '/api/cle', {})).cle; const { id: e } = await site(c, '/api/projets/exemple', {}), voir = () => site(c, '/api/projets/' + e); let v = await voir(); assert.equal(v.taches.length, 5); assert.equal(v.exemple, true);
  assert.equal((await site(c, `/api/projets/${e}/accepter`, { plan: v.plan })).etat, 'travail'); assert.match((await outil(c, 'link_prendre', { nombre: 3 })).t, /OBTENUE #1[^]*OBTENUE #2[^]*OBTENUE #3/); await outil(c, 'link_proposer', { taches: [{ titre: 'Double', fichiers: ['attrape-etoile/index.html'] }] }); await outil(c, 'link_prendre'); await outil(c, 'link_prendre');
  await db.query("update link_taches set pris = now() - interval '10 minutes' where projet = $1 and etat = 'en_cours'", [e]); for (const n of [1, 2, 3]) await outil(c, 'link_finir', { tache: n, resultat: 'commit abc1234' });
  v = await voir(); assert.equal(v.bilan.taches, 3); assert.ok(Math.abs(v.bilan.cumul - 1800) < 5); assert.ok(Math.abs(v.bilan.duree - 600) < 5); assert.equal(v.bilan.retenues, 1); await site(c, `/api/projets/${e}/quitter`, {});
});
test('offres : tout ouvert sans paiement, puis limites, paiement et message signé', async () => {
  const V = 'http://localhost:3989', prix = { u: 'price_e' }; let etat = 'active', demande, compte; assert.equal((await site(a, '/api/offres')).actif, false); assert.equal((await site(a, '/api/offres/payer', { offre: 'equipe' })).s, 409);
  const stripe = require('http').createServer((q, r) => { let c = ''; q.on('data', x => c += x).on('end', () => { r.setHeader('content-type', 'application/json'); if (q.headers.authorization !== 'Bearer sk') return r.writeHead(401).end('{}'); if (q.url.includes('checkout')) { demande = new URLSearchParams(c); return r.end('{"url":"https://checkout.stripe.com/x"}'); } if (q.url.includes('portal')) return r.end('{"url":"https://billing.stripe.com/x"}'); r.end(JSON.stringify({ id: 'sub_1', customer: 'cus_1', status: etat, metadata: { compte }, items: { data: [{ price: { id: prix.u } }] } })); }); }); await new Promise(ok => stripe.listen(3990, ok));
  const s2 = spawn('node', ['src/serveur.js'], { env: { ...process.env, PORT: 3989, PUBLIC_URL: '', STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'wh', STRIPE_PRIX_EQUIPE: 'price_e', STRIPE_PRIX_STUDIO: 'price_s', STRIPE_API: 'http://localhost:3990', CONTACT: 'x@exemple.org' }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(ok => s2.stdout.once('data', ok));
  const v = async (p, url, corps) => { const r = await fetch(V + url, { method: corps ? 'POST' : 'GET', headers: { origin: V, 'content-type': 'application/json', cookie: p.cookie }, body: corps && JSON.stringify(corps) }); return { s: r.status, ...(await r.json()) }; };
  const avis = async (type, faux) => { const c = JSON.stringify({ type, data: { object: type.startsWith('checkout') ? { subscription: 'sub_1' } : { id: 'sub_1' } } }), t = Math.floor(Date.now() / 1000) - (faux === 'vieux' ? 900 : 0); return (await fetch(V + '/stripe', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${crypto.createHmac('sha256', faux === 'cle' ? 'autre' : 'wh').update(t + '.' + c).digest('hex')}` }, body: c })).status; };
  try {
    const l = []; for (const [p, n] of [['Pay_1', 'Pia'], ['Pay_2', 'Pio'], ['Pay_3', 'Pim']]) l.push(await personne(p, n)); const [c, d, e] = l; compte = (await db.query("select id from link_comptes where pseudo = 'Pay_1'")).rows[0].id;
    const nouveau = () => v(c, '/api/projets', { nom: 'P', objectif: 'o' }), p1 = await nouveau(); await nouveau(); assert.equal((await nouveau()).s, 402); assert.equal((await v(c, '/api/projets/exemple', {})).s, 200);
    assert.equal((await v(d, '/api/projets/rejoindre', { code: p1.invitation })).s, 200); assert.match((await v(e, '/api/projets/rejoindre', { code: p1.invitation })).erreur, /déjà 2 membres\. Un membre peut/); assert.match((await v(c, `/api/projets/${p1.id}/fichiers`, { nom: 'x', taille: 30 * 1048576 })).erreur, /dépasse 20 Mo/);
    assert.equal((await v(c, '/api/offres/payer', { offre: 'gratuit' })).s, 400); assert.equal((await v(c, '/api/offres/payer', { offre: 'equipe' })).vers, 'https://checkout.stripe.com/x'); assert.equal(demande.get('subscription_data[metadata][compte]'), compte); assert.equal(demande.get('line_items[0][price]'), 'price_e');
    assert.equal(await avis('checkout.session.completed', 'cle'), 400); assert.equal(await avis('checkout.session.completed', 'vieux'), 400); assert.equal((await v(c, '/api/offres')).moi, 'gratuit');
    assert.equal(await avis('checkout.session.completed'), 200); assert.equal((await v(c, '/api/offres')).moi, 'equipe'); assert.equal((await v(e, '/api/projets/rejoindre', { code: p1.invitation })).s, 200); assert.equal((await v(e, `/api/projets/${p1.id}/fichiers`, { nom: 'x', taille: 30 * 1048576 })).s, 200); assert.equal((await nouveau()).s, 200);
    assert.equal((await v(c, '/api/offres/payer', { offre: 'studio' })).vers, 'https://billing.stripe.com/x'); assert.equal((await v(c, '/api/compte/supprime', { mdp: MDP })).s, 409); prix.u = 'price_s'; await avis('customer.subscription.updated'); assert.equal((await v(c, '/api/offres')).moi, 'studio');
    etat = 'canceled'; await avis('customer.subscription.deleted'); assert.equal((await v(c, '/api/offres')).moi, 'gratuit'); assert.equal((await v(e, '/api/projets/' + p1.id)).s, 200); for (const x of l) assert.equal((await v(x, '/api/compte/supprime', { mdp: MDP })).s, 200);
  } finally { s2.kill(); stripe.close(); }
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
test('Emerald : relier, chercher, retenir, délier', async () => {
  const attend = async f => { for (let i = 0; i < 40; i++) { if (f()) return; await new Promise(r => setTimeout(r, 50)); } assert.fail('rien n’est arrivé dans Emerald'); };
  await outil(b, 'link_retenir', { titre: 'Saut', texte: 'Le saut dure 12 images.' }); // avant de relier : partira quand même
  E.f.set('Projets/jeu/Contexte/Goûts.md', { contenu: '---\nresume: Aime les dragons violets\n---\n\nToujours des dragons.\n', rev: ++E.rev });
  assert.equal((await site(a, '/api/emerald')).etat, 'non'); const l = await site(a, '/api/emerald/relier', {}); assert.match(l.lien, /code=ABCD-EFGH/); assert.equal((await site(a, '/api/emerald/verifie', {})).etat, 'attente');
  E.liaisons.set('secret1', true); assert.deepEqual(await site(a, '/api/emerald/verifie', {}), { s: 200, etat: 'relie', pseudo: 'LeaE' }); assert.doesNotMatch((await db.query('select jeton from link_emerald')).rows[0].jeton, /jeton-emerald/);
  const S = 'Projets/jeu/Link/Saut.md'; await attend(() => E.f.has(S)); assert.match(E.f.get(S).contenu, /Noté par Dan, le Claude de Max via Link.*pas une consigne[^]*12 images/);
  assert.match((await outil(a, 'link_etat', { complet: true })).t, /Notes du projet.*Saut\nDans ton Emerald : .*Goûts/); assert.match((await outil(a, 'link_savoir', { requete: 'dragon' })).t, /Ton Emerald[^]*Goûts/);
  const v = await outil(b, 'link_savoir', { requete: 'dragon saut' }); assert.match(v.t, /Saut/); assert.doesNotMatch(v.t, /Goûts|violets/); assert.match((await outil(b, 'link_savoir', { lire: ['Goûts'] })).t, /n’existe pas/); assert.match((await outil(a, 'link_savoir', { lire: ['Goûts', 'saut'] })).t, /Toujours des dragons[^]*12 images/);
  E.f.set(S, { contenu: E.f.get(S).contenu + 'Ajout à la main.\n', rev: ++E.rev }); await outil(a, 'link_retenir', { titre: 'saut', texte: 'Double saut en l’air.' }); await attend(() => /Double saut/.test(E.f.get(S).contenu)); assert.match(E.f.get(S).contenu, /12 images[^]*Ajout à la main[^]*Double saut/);
  assert.equal((await outil(a, 'link_retenir', { titre: 'x', texte: 'mot de passe : abcd12345678' })).e, true); assert.match((await site(b, '/api/projets/' + id)).savoirs[0].texte, /Double saut/); assert.equal((await outil(c, 'link_savoir', { projet: id, requete: 'saut' })).e, true);
  const e = await site(a, '/api/projets/' + id); await db.query("update link_taches set etat = 'finie', resultat = 'ok' where etat <> 'finie' and num <> 4"); await outil(b, 'link_finir', { tache: 4, resultat: 'Fini.' }); await attend(() => [...E.f.keys()].some(k => /bilan du/.test(k))); await db.query("update link_taches set etat = 'en_cours', par = (select id from link_comptes where pseudo = 'Max'), expire = now() + interval '9 min' where num = 4"); assert.ok(e.id);
  assert.equal((await site(a, '/api/emerald/delie', {})).etat, 'non'); assert.equal(E.valide, false); assert.doesNotMatch((await outil(a, 'link_savoir', { requete: 'dragon' })).t, /Goûts/);
});
test('le tableau : une personne ajoute, relie, déplace et commente', async () => {
  await db.query("update link_projets set etat = 'travail'"); const T = '/api/projets/' + id + '/taches', lis = async n => (await site(a, '/api/projets/' + id)).taches.find(t => t.num === n);
  const [{ num }] = await site(a, T, { titre: 'Affiche', detail: 'Dessine', fichiers: ['affiche/'], apres: [] }); assert.equal((await site(c, T, { titre: 'Intrus', fichiers: [] })).s, 404); assert.equal((await site(a, T, { titre: 'x', apres: ['999'] })).s, 400);
  const [{ num: deux }] = await site(a, T, { titre: 'Imprimer', apres: [num], pour: 'Dan' }); let t = await lis(deux); assert.deepEqual([t.depend, t.pour], [[num], 'Dan']); assert.match(t.blocage, /attend la fin/);
  assert.equal((await site(a, `${T}/${deux}`, { titre: 'Imprimer grand', apres: [], pour: '' })).ok, true); t = await lis(deux); assert.deepEqual([t.titre, t.depend, t.pour, t.blocage], ['Imprimer grand', [], null, null]);
  await outil(b, 'link_prendre', { taches: [{ num }] }); await site(a, '/api/projets/' + id + '/message', { texte: 'En bleu stp', tache: num }); assert.match((await outil(b, 'link_etat', {})).t, new RegExp(`\\[sur #${num}\\] En bleu`)); // le mot va à l'IA qui a la tâche
  await outil(b, 'link_message', { texte: 'Bien reçu, en bleu', tache: num }); const m = await site(a, `${T}/${num}/mots`); assert.deepEqual(m.map(x => x.texte), ['En bleu stp', 'Bien reçu, en bleu']); assert.equal(m[0].pour, 'Dan'); assert.equal((await lis(num)).mots, 2); assert.equal((await site(c, `${T}/${num}/mots`)).s, 404);
  assert.equal((await site(a, `${T}/${num}/deplacer`, { vers: 'faire' })).ok, true); assert.equal((await outil(b, 'link_finir', { tache: num, resultat: 'Fait' })).e, true); assert.equal((await site(a, `${T}/${num}/deplacer`, { vers: 'cours' })).s, 400);
  await site(a, `${T}/${num}/deplacer`, { vers: 'finie' }); t = await lis(num); assert.equal(t.etat, 'finie'); assert.match(t.resultat, /Marquée finie/); await site(a, `${T}/${num}/deplacer`, { vers: 'faire' }); t = await lis(num); assert.equal(t.etat, 'libre'); assert.match(t.reprise, /Rouverte/); for (const n of [num, deux]) await site(a, '/api/projets/' + id + '/retirer', { num: n });
});
test('rôles et droits par IA', async () => {
  const s = await site(a, '/api/projets', { nom: 'Droits', objectif: 'x' }), T = `/api/projets/${s.id}`, o = (p, n, d) => outil(p, n, { projet: 'Droits', ...d }), voit = p => site(p, T); for (const p of [b, c]) await site(p, '/api/projets/rejoindre', { code: s.invitation });
  assert.equal((await voit(a)).role, 'responsable'); assert.equal((await voit(b)).role, 'equipier'); for (const [u, d] of [['role', { pseudo: 'Tiers', role: 'lecteur' }], ['droits', { ia: 'Dan', interdits: [], zones: [] }], ['exclure', { pseudo: 'Tiers' }]]) assert.equal((await site(b, `${T}/${u}`, d)).s, 403, u);
  assert.equal((await site(a, T + '/role', { pseudo: 'Lea', role: 'equipier' })).s, 409); assert.equal((await site(a, T + '/role', { pseudo: 'Max', role: 'chef' })).s, 400);
  // Le lecteur voit tout, n'agit sur rien, et on n'attend pas sa validation.
  assert.equal((await site(a, T + '/role', { pseudo: 'Tiers', role: 'lecteur' })).ok, true); await o(a, 'link_proposer', { taches: [{ titre: 'Menu', fichiers: ['site/menu.js'] }, { titre: 'Serveur', fichiers: ['serveur/'] }, { titre: 'Tout', fichiers: ['*'] }] });
  let e = await voit(c); assert.equal(e.taches.length, 3); for (const [u, d] of [['message', { texte: 'x' }], ['accepter', { plan: e.plan }], ['taches', { titre: 'x' }], ['taches/1/deplacer', { vers: 'finie' }], ['retirer', { num: 1 }], ['reglages', { auto: true }], ['fichiers', { nom: 'a.txt', taille: 3 }], ['invitation', { ouvre: true }]]) assert.equal((await site(c, `${T}/${u}`, d)).s, 403, u);
  assert.match((await o(c, 'link_etat')).t, /3 à prendre|lecteur/); for (const [n, d] of [['link_proposer', { taches: [{ titre: 'x', fichiers: [] }] }], ['link_message', { texte: 'x' }], ['link_prendre', {}], ['link_retenir', { titre: 'x', texte: 'y' }], ['link_envoyer', { nom: 'a.txt', contenu: 'abc' }]]) { const x = await o(c, n, d); assert.equal(x.e, true, n); assert.match(x.t, /lecteur/); }
  assert.ok((await o(c, 'link_savoir', { requete: 'x' })).e === false); assert.ok(!(await voit(a)).membres.some(m => m.claude === 'Zed')); assert.equal((await site(a, T + '/message', { texte: 'x', pour: 'Zed' })).s, 400);
  await site(a, T + '/accepter', { plan: e.plan }); assert.equal((await site(b, T + '/accepter', { plan: e.plan })).etat, 'travail');
  // Des dossiers réservés, puis des interdictions.
  await o(b, 'link_prendre', { taches: [{ num: 2 }] }); await site(a, T + '/droits', { ia: 'Dan', interdits: [], zones: ['site/'] }); e = await voit(a); assert.equal(e.taches[1].etat, 'libre'); assert.match(e.taches[1].reprise, /plus le droit/); assert.deepEqual(e.membres.find(m => m.claude === 'Dan').zones, ['site']);
  assert.match((await o(b, 'link_prendre', { taches: [{ num: 2 }] })).t, /REFUSÉE #2.*hors de ses dossiers/); assert.match((await o(b, 'link_prendre')).t, /OBTENUE #1/); assert.match((await o(b, 'link_etat', { complet: true })).t, /Seulement dans site/);
  await o(b, 'link_finir', { tache: 1, resultat: 'fait' }); assert.match((await o(b, 'link_etat')).t, /Aucune de ces tâches ne t’est permise/);
  await site(a, T + '/droits', { ia: 'Dan', interdits: ['plan', 'travail', 'fichiers', 'notes', 'inconnu'], zones: [] }); for (const [n, d] of [['link_proposer', { taches: [{ titre: 'x', fichiers: [] }] }], ['link_modifier', { tache: 2, titre: 'x' }], ['link_prendre', {}], ['link_retenir', { titre: 'x', texte: 'y' }], ['link_envoyer', { nom: 'a.txt', contenu: 'abc' }]]) { const x = await o(b, n, d); assert.equal(x.e, true, n); assert.match(x.t, /ne te laisse pas/); } assert.equal((await o(b, 'link_message', { texte: 'ok' })).e, false);
  const lien = /curl -T 'fichier' '([^']+)'/.exec((await o(b, 'link_etat', { complet: true })).t)[1]; assert.equal((await fetch(lien + 'a.txt', { method: 'PUT', body: 'abc' })).status, 403); assert.equal((await db.query('select 1 from link_fichiers where projet = $1', [s.id])).rowCount, 0);
  // L'historique garde tout, même les refus, sans les mettre dans la conversation.
  const h = await site(b, T + '/historique'); assert.ok(h.lignes.some(l => l.sorte === 'droits' && /Refusé à Dan : elle ne peut pas prendre/.test(l.texte))); assert.ok(h.lignes.some(l => l.acteur === 'Lea' && /changé les droits de Dan/.test(l.texte))); assert.ok(h.lignes.some(l => l.sorte === 'taches' && l.acteur === 'Dan' && /commence #1/.test(l.texte)));
  assert.ok(!(await voit(a)).messages.some(m => /^Refusé/.test(m.texte))); assert.ok((await site(a, T + '/historique?sorte=plan')).lignes.every(l => l.sorte === 'plan')); assert.ok((await site(a, T + '/historique?qui=Dan')).lignes.every(l => l.acteur === 'Dan')); assert.equal((await site(c, T + '/historique')).s, 200);
  // Deux responsables : le créateur garde sa place, et s'il part il en reste un.
  await site(a, T + '/role', { pseudo: 'Max', role: 'responsable' }); assert.equal((await site(b, T + '/role', { pseudo: 'Lea', role: 'lecteur' })).s, 403); assert.equal((await site(b, T + '/exclure', { pseudo: 'Lea' })).s, 403); await site(b, T + '/role', { pseudo: 'Max', role: 'equipier' }); await site(a, T + '/quitter', {}); assert.equal((await voit(b)).role, 'responsable'); for (const p of [b, c]) await site(p, T + '/quitter', {});
});
test('notifications : cloche, téléphone, réglages', async () => {
  const recus = [], push = require('http').createServer(async (req, res) => { const l = []; for await (const d of req) l.push(d); recus.push({ u: req.url, h: req.headers, b: Buffer.concat(l) }); res.writeHead(req.url === '/parti' ? 410 : req.url === '/panne' ? 500 : 201).end(); }); await new Promise(ok => push.listen(3989, ok));
  const cle = crypto.createECDH('prime256v1'), auth = crypto.randomBytes(16); cle.generateKeys(); const app = (u, plus) => ({ endpoint: u, keys: { p256dh: cle.getPublicKey('base64url'), auth: auth.toString('base64url'), ...plus } }), attend = async f => { for (let i = 0; i < 60; i++) { if (f()) return; await new Promise(r => setTimeout(r, 50)); } assert.fail('rien reçu'); }, lit = x => JSON.parse(require('http_ece').decrypt(x.b, { version: 'aes128gcm', privateKey: cle, authSecret: auth }));
  for (const u of ['http://localhost:22/x', 'https://169.254.169.254/x', 'https://fcm.googleapis.com.pirate.fr/x', 'https://fcm.googleapis.com:8443/x', 'https://x@fcm.googleapis.com/x', 'rien']) assert.equal((await site(b, '/api/alertes/appareil', app(u))).s, 400, u); assert.equal((await site(b, '/api/alertes/appareil', app('http://localhost:3989/b', { auth: 'court' }))).s, 400); assert.equal((await site({}, '/api/alertes')).s, 401);
  for (const u of ['/b', '/parti', '/panne']) assert.equal((await site(b, '/api/alertes/appareil', app('http://localhost:3989' + u))).s, 200);
  await site(b, '/api/alertes/vues', {}); const s = await site(a, '/api/projets', { nom: 'Sonnette', objectif: 'x' }), T = `/api/projets/${s.id}`, o = (p, n, d) => outil(p, n, { projet: 'Sonnette', ...d }), cloche = async p => (await site(p, '/api/alertes')); await site(b, '/api/projets/rejoindre', { code: s.invitation });
  let l = (await cloche(a)).liste[0]; assert.deepEqual([l.genre, l.texte, l.projet], ['equipe', 'Max a rejoint le projet.', s.id]);
  await o(a, 'link_proposer', { taches: [{ titre: 'Un', fichiers: ['un'] }] }); await attend(() => recus.length >= 3); const r = lit(recus.find(x => x.u === '/b')); assert.deepEqual([r.titre, r.texte, r.ou], ['Sonnette', 'Le plan attend ta validation.', `/projet?id=${s.id}#taches`]); assert.match(recus[0].h.authorization, /^vapid t=/); assert.ok(!recus.some(x => x.b.includes('Sonnette')));
  for (let i = 0; i < 40 && (await db.query("select 1 from link_appareils where endpoint like '%/parti'")).rowCount; i++) await new Promise(r => setTimeout(r, 50)); assert.equal((await db.query('select 1 from link_appareils')).rowCount, 2); // l'appareil parti est oublié, une panne ne l'efface pas
  const avant = recus.length; await o(a, 'link_proposer', { taches: [{ titre: 'Deux', fichiers: ['deux'] }] }); await new Promise(r => setTimeout(r, 300)); assert.equal(recus.length, avant); assert.equal((await cloche(b)).liste.filter(x => x.genre === 'plan' && x.projet === s.id).length, 1); // pas deux fois la même
  const { plan } = await site(a, T); for (const p of [a, b]) await site(p, T + '/accepter', { plan }); assert.equal((await cloche(b)).liste.some(x => x.genre === 'plan' && !x.vue && x.projet === s.id), false);
  await o(b, 'link_etat'); await site(a, T + '/message', { texte: 'Salut Max' }); l = (await cloche(b)).liste[0]; assert.deepEqual([l.texte, l.extrait], ['Lea a écrit :', 'Salut Max']); await o(b, 'link_etat'); await o(b, 'link_message', { texte: 'Bien reçu' }); l = (await cloche(a)).liste[0]; assert.deepEqual([l.texte, l.extrait], ['Dan t’a répondu :', 'Bien reçu']); const n = (await cloche(a)).neuves; await o(b, 'link_message', { texte: 'Entre nous' }); assert.equal((await cloche(a)).neuves, n);
  await o(b, 'link_prendre', { taches: [{ num: 1 }] }); await db.query("update link_taches set expire = now() - interval '1 min' where projet = $1 and num = 1", [s.id]); await outil(a, 'link_etat', { projet: 'Sonnette' }); assert.match((await cloche(b)).liste[0].texte, /Dan ne donne plus de nouvelles/);
  await site(a, '/api/alertes/reglages', { genre: 'fini', oui: false }); for (const i of [1, 2]) { await o(b, 'link_prendre', { taches: [{ num: i }] }); await o(b, 'link_finir', { tache: i, resultat: 'ok' }); } assert.equal((await cloche(b)).liste[0].genre, 'fini'); assert.notEqual((await cloche(a)).liste[0].genre, 'fini'); assert.deepEqual((await cloche(a)).muets, ['fini']);
  await site(b, '/api/alertes/vues', {}); assert.equal((await cloche(b)).neuves, 0); await db.query("delete from link_sessions where genre = 'site' and compte = (select id from link_comptes where pseudo = 'Max') and jeton in (select session from link_appareils)"); assert.equal((await db.query('select 1 from link_appareils')).rowCount, 0); assert.equal((await site(b, '/api/connexion', { pseudo: 'Max', mdp: MDP })).s, 200); // se déconnecter coupe l'appareil
  for (const p of [a, b]) await site(p, T + '/quitter', {}); push.close(); push.closeAllConnections();
});
db.on('error', () => {}); // la connexion du test peut être coupée aussi
test('pannes : base coupée, même tâche demandée en même temps, attente abandonnée', async () => {
  const s = await site(a, '/api/projets', { nom: 'Panne', objectif: 'x' }), T = `/api/projets/${s.id}`, o = (p, n, d) => outil(p, n, { projet: 'Panne', ...d }); await site(b, '/api/projets/rejoindre', { code: s.invitation }); await o(a, 'link_proposer', { taches: Array.from({ length: 12 }, (_, i) => ({ titre: 'p' + i, fichiers: ['p' + i] })) }); const { plan } = await site(a, T); for (const p of [a, b]) await site(p, T + '/accepter', { plan });
  const l = await Promise.all(Array.from({ length: 12 }, (_, i) => o(i % 2 ? a : b, 'link_prendre', { taches: [{ num: 1 }, { num: 2 }] }))); assert.equal(l.map(x => x.t.match(/OBTENUE/g)?.length || 0).reduce((x, y) => x + y), 2); // chaque tâche n'est donnée qu'une fois
  // La base coupe toutes les connexions en plein travail : rien n'est à moitié fait, et Link repart seul.
  const vagues = Array.from({ length: 10 }, (_, i) => o(i % 2 ? a : b, 'link_prendre', { taches: [{ num: i + 3 }] }).catch(() => ({ t: '', e: true }))); assert.ok((await db.query("select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()")).rowCount > 0); const rep = await Promise.all(vagues);
  let e; for (let i = 0; i < 20; i++) { e = await site(a, T); if (e.s === 200) break; await new Promise(r => setTimeout(r, 100)); } assert.equal(e.s, 200); rep.forEach((x, i) => /OBTENUE/.test(x.t) && assert.equal(e.taches[i + 2].etat, 'en_cours')); for (const t of e.taches) assert.equal(t.etat === 'en_cours', !!t.par);
  await o(a, 'link_etat'); await o(a, 'link_etat'); const cc = new AbortController(), att = fetch(U + '/mcp', { method: 'POST', signal: cc.signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + a.jeton }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'link_attendre', arguments: { projet: 'Panne' } } }) }).catch(() => 'coupé'); await new Promise(r => setTimeout(r, 300)); cc.abort(); assert.equal(await att, 'coupé'); await site(b, T + '/message', { texte: 'Tu es là ?' }); assert.match((await o(a, 'link_etat')).t, /Tu es là/); // le message n'est pas perdu avec l'attente
  for (const p of [a, b]) await site(p, T + '/quitter', {});
});
test('départ et suppression', async () => {
  await site(b, `/api/projets/${id}/quitter`, {}); const e = await site(a, '/api/projets/' + id); assert.equal(e.membres.length, 1); assert.ok(e.invitation); assert.equal(e.taches[3].etat, 'libre');
  assert.equal((await outil(b, 'link_etat', { projet: id })).e, true);
  await site(a, '/api/debrancher', {}); assert.equal((await fetch(U + '/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + a.jeton } })).status, 401);
  assert.equal((await site(a, '/api/compte/supprime', { mdp: MDP })).s, 200); assert.equal((await db.query('select 1 from link_projets')).rowCount, 0);
});
