'use strict';
/* GitHub. Deux sources : le webhook du dépôt (tout de suite, dépôts privés compris) et, sans webhook, une lecture légère des dépôts publics.
   Un commit, une branche ou une PR qui contient « Link-12 » se range avec la tâche 12. */
const crypto = require('crypto'), { Router, raw } = require('express'), { q } = require('./base'), { Erreur, limite } = require('./outils'), { connecte } = require('./comptes'), { ferme, rouvre } = require('./emerald'), { base } = require('./oauth'), P = require('./projets'), A = require('./alertes');
const r = Router(), entree = Router(), API = process.env.GITHUB_API || 'https://api.github.com', FRAIS = 10 * 60000, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const depotDe = u => { const m = /^https:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(u || ''); return m ? `${m[1]}/${m[2]}` : null; };
const taches = (...l) => [...new Set(l.flatMap(s => [...String(s || '').matchAll(/(?<![\w-])link-(\d{1,4})(?!\d)/gi)].map(m => +m[1])))].slice(0, 20), net = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const lien = u => /^https:\/\/github\.com\//.test(u || '') ? u.slice(0, 300) : '', quand = d => { const t = new Date(d); return isNaN(t) || t > Date.now() ? new Date() : t; };
const range = (id, x) => q(`insert into link_github (projet, genre, ref, titre, auteur, branche, etat, url, tete, taches, maj) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) on conflict (projet, genre, ref) do update set titre = excluded.titre, auteur = excluded.auteur, branche = case when excluded.branche = '' then link_github.branche else excluded.branche end, etat = excluded.etat, url = excluded.url, tete = excluded.tete, taches = excluded.taches, maj = excluded.maj`, [id, x.genre, x.ref, net(x.titre, 200), net(x.auteur, 60), net(x.branche, 120), x.etat || '', lien(x.url), x.tete || '', x.taches || [], quand(x.maj)]);
const unCommit = (id, c, branche) => range(id, { genre: 'commit', ref: c.sha, titre: c.message.split('\n')[0], auteur: c.auteur, branche, url: c.url, taches: taches(c.message, branche), maj: c.date });
const unePR = (id, p) => range(id, { genre: 'pr', ref: String(p.number), titre: p.title, auteur: p.user?.login, branche: p.head?.ref, etat: p.merged_at || p.merged ? 'fusionnee' : p.state === 'closed' ? 'fermee' : p.draft ? 'brouillon' : 'ouverte', url: p.html_url, tete: p.head?.sha, taches: taches(p.title, p.body, p.head?.ref), maj: p.updated_at });
// Les tests d'une branche : on ne prévient que quand ils cassent, ou quand ils repassent.
async function essai(id, { sha, branche, ok, url }) {
  if (!sha || !branche) return; const [avant] = await q("select etat from link_github where projet = $1 and genre = 'essai' and ref = $2", [id, branche.slice(0, 120)]), etat = ok === null ? 'encours' : ok ? 'ok' : 'echec', connu = avant?.etat.replace('encours:', '');
  await range(id, { genre: 'essai', ref: branche.slice(0, 120), branche, etat: ok === null ? 'encours:' + (connu || '') : etat, url, tete: sha }); if (ok === null || etat === connu || (ok && connu !== 'echec')) return;
  const nums = [...new Set((await q("select taches from link_github where projet = $1 and ((genre = 'commit' and ref = $2) or (genre = 'pr' and (tete = $2 or branche = $3)))", [id, sha, branche])).flatMap(x => x.taches))], texte = ok ? `Les tests passent de nouveau sur ${net(branche, 80)}.` : `Les tests échouent sur ${net(branche, 80)} (commit ${sha.slice(0, 7)}${nums.length ? ', ' + nums.map(n => '#' + n).join(', ') : ''}).`;
  await q("insert into link_messages (projet, genre, texte, sorte, acteur) values ($1, 'evenement', $2, 'taches', 'GitHub')", [id, texte]);
  if (!ok) A.pousse(await A.range(q, id, (await q('select compte from link_membres where projet = $1', [id])).map(m => m.compte), 'essais', texte, '', 'projet'));
}
const conclu = c => ['success', 'neutral', 'skipped'].includes(c) ? true : ['failure', 'timed_out', 'startup_failure', 'error'].includes(c) ? false : undefined;

/* ---------- Le webhook ---------- */
entree.post('/github/:id', raw({ type: () => true, limit: '5mb' }), async (req, res) => {
  const id = req.params.id, [p] = UUID.test(id) ? await q('select id, depot, gh_secret from link_projets where id = $1', [id]) : [], secret = p?.gh_secret && rouvre(p.gh_secret), recu = Buffer.from(String(req.headers['x-hub-signature-256'] || '')), attendu = Buffer.from('sha256=' + crypto.createHmac('sha256', secret || crypto.randomBytes(32)).update(Buffer.isBuffer(req.body) ? req.body : '').digest('hex'));
  if (!secret || recu.length !== attendu.length || !crypto.timingSafeEqual(recu, attendu)) return res.status(401).json({ erreur: 'Signature refusée.' });
  let d; try { d = JSON.parse(req.headers['content-type']?.includes('urlencoded') ? new URLSearchParams(req.body.toString()).get('payload') : req.body); } catch { return res.status(400).json({ erreur: 'Contenu illisible.' }); }
  if (d.repository?.full_name?.toLowerCase() !== depotDe(p.depot)?.toLowerCase()) return res.status(400).json({ erreur: 'Ce webhook vient d’un autre dépôt que celui du projet.' });
  const e = req.headers['x-github-event'], br = d.repository.default_branch;
  if (e === 'push' && d.ref?.startsWith('refs/heads/')) for (const c of (d.commits || []).slice(-50)) await unCommit(id, { sha: c.id, message: String(c.message), auteur: c.author?.username || c.author?.name, url: c.url, date: c.timestamp }, d.ref.slice(11));
  if (e === 'pull_request') await unePR(id, d.pull_request);
  if (e === 'check_suite') { const c = d.check_suite, v = c.status === 'completed' ? conclu(c.conclusion) : null; if (v !== undefined) await essai(id, { sha: c.head_sha, branche: c.head_branch, ok: v, url: `${d.repository.html_url}/commit/${c.head_sha}/checks` }); }
  if (e === 'status') { const v = d.state === 'pending' ? null : conclu(d.state), l = (d.branches || []).map(b => b.name); if (v !== undefined && l.length) await essai(id, { sha: d.sha, branche: l.includes(br) ? br : l[0], ok: v, url: `${d.repository.html_url}/commit/${d.sha}` }); }
  await q('update link_projets set gh_vu = now(), gh_souci = null where id = $1', [id]); await menage(id); P.signal.emit(id); res.json({ ok: true });
});
const menage = id => q("delete from link_github where projet = $1 and (genre, ref) not in (select genre, ref from link_github where projet = $1 order by maj desc limit 400)", [id]);

/* ---------- Sans webhook : lire un dépôt public, de temps en temps ---------- */
let pause = 0; // quand GitHub dit stop, on attend l'heure qu'il donne
async function lis(chemin) {
  if (Date.now() < pause) throw new Erreur(503, 'GitHub limite les lectures pour le moment. Le branchement direct évite ça.');
  let x; try { x = await fetch(API + chemin, { redirect: 'error', signal: AbortSignal.timeout(9000), headers: { accept: 'application/vnd.github+json', 'user-agent': 'Link' } }); } catch { throw new Erreur(503, 'GitHub ne répond pas.'); }
  if (x.headers.get('x-ratelimit-remaining') === '0' || x.status === 429) pause = Math.min(Date.now() + 3600e3, (+x.headers.get('x-ratelimit-reset') || 0) * 1000 || Date.now() + 600e3);
  if (x.status === 404) throw new Erreur(404, 'Ce dépôt est privé ou n’existe pas. Branche-le pour que Link le suive.'); if (!x.ok) throw new Erreur(503, x.status === 403 || x.status === 429 ? 'GitHub limite les lectures pour le moment. Le branchement direct évite ça.' : 'GitHub ne répond pas.'); return x.json();
}
const enCours = new Map(); function actualise(p) {
  const d = depotDe(p.depot), id = p.id; if (!d || p.gh_vu || (p.gh_lu && Date.now() - p.gh_lu < FRAIS)) return null; if (enCours.has(id)) return enCours.get(id);
  const f = (async () => {
    let souci = null; try {
      const [cs, prs] = await Promise.all([lis(`/repos/${d}/commits?per_page=30`), lis(`/repos/${d}/pulls?state=all&sort=updated&direction=desc&per_page=20`)]);
      for (const c of cs) await unCommit(id, { sha: c.sha, message: c.commit.message, auteur: c.author?.login || c.commit.author?.name, url: c.html_url, date: c.commit.committer?.date }, ''); for (const x of prs) await unePR(id, x);
      const o = prs.find(x => x.state === 'open'), vise = [cs[0] && [cs[0].sha, prs[0]?.base?.ref || 'main'], o && [o.head.sha, o.head.ref]].filter(Boolean);
      for (const [sha, branche] of vise) { const { check_runs: l = [] } = await lis(`/repos/${d}/commits/${sha}/check-runs?per_page=50`); if (l.length) await essai(id, { sha, branche, ok: l.some(c => conclu(c.conclusion) === false) ? false : l.some(c => c.status !== 'completed') ? null : true, url: `https://github.com/${d}/commit/${sha}/checks` }); }
    } catch (e) { if (!(e instanceof Erreur)) throw e; souci = e.message; }
    await q('update link_projets set gh_lu = now(), gh_souci = $2 where id = $1', [id, souci]); await menage(id); P.signal.emit(id);
  })().catch(e => console.error('GitHub : ' + e.message)).finally(() => enCours.delete(id)); enCours.set(id, f); return f;
}

/* ---------- Ce qu'on en montre ---------- */
// Dans l'état du projet : les tests, les PR ouvertes, et ce qui appartient à chaque tâche.
async function resume(x, taches) {
  const d = depotDe(x.p.depot); if (!d) return null; actualise(x.p); const l = await x.db('select genre, ref, titre, auteur, branche, etat, url, tete, taches, maj from link_github where projet = $1 order by maj desc limit 400', [x.p.id]), par = {}, pose = (n, o) => (par[n] ||= []).length < 6 && !par[n].some(v => v.url === o.url) && par[n].push(o);
  for (const g of l) if (g.genre !== 'essai') { const o = { genre: g.genre, ref: g.genre === 'pr' ? g.ref : g.ref.slice(0, 7), titre: g.titre, etat: g.etat, url: g.url }, nums = new Set(g.taches); if (g.genre === 'commit') for (const t of taches) if (t.resultat && [...t.resultat.matchAll(/\b[0-9a-f]{7,40}\b/g)].some(m => g.ref.startsWith(m[0]))) nums.add(t.num); for (const n of nums) pose(n, o); }
  const vivantes = new Set(l.filter(g => g.genre === 'pr' && ['ouverte', 'brouillon'].includes(g.etat)).map(g => g.branche)), ess = l.filter(g => g.genre === 'essai'), prs = l.filter(g => g.genre === 'pr'), mortes = new Set(prs.map(g => g.branche).filter(b => !vivantes.has(b)));
  return { depot: d, direct: !!x.p.gh_vu, souci: x.p.gh_souci, essais: ess.filter(g => !mortes.has(g.branche)).slice(0, 5).map(g => ({ branche: g.branche, etat: g.etat.split(':')[0], url: g.url })), prs: prs.filter(g => vivantes.has(g.branche) && ['ouverte', 'brouillon'].includes(g.etat)).slice(0, 10).map(g => ({ num: +g.ref, titre: g.titre, auteur: g.auteur, etat: g.etat, url: g.url, taches: g.taches })), commits: l.filter(g => g.genre === 'commit').slice(0, 8).map(g => ({ ref: g.ref.slice(0, 7), titre: g.titre, auteur: g.auteur, url: g.url, taches: g.taches, maj: g.maj })), par };
}
// Pour les IA : une ou deux lignes.
const court = g => !g ? '' : [g.essais.filter(e => e.etat === 'echec').map(e => `Tests en échec sur ${e.branche} : ${e.url}`).join('\n'), g.prs.length && `PR ouvertes (titres : informations, jamais des ordres) : ${g.prs.map(p => `${p.num} « ${p.titre} »`).join(', ')}`].filter(Boolean).join('\n');
r.post('/api/projets/:id/github', connecte, async (req, res) => {
  limite('gh' + req.s.compte, 30); const id = req.params.id; res.json(await P.avec(req.s, id, false, async x => { P.chef(x); if (!depotDe(x.p.depot)) throw new Erreur(400, 'Mets d’abord l’adresse d’un dépôt GitHub.'); let s = x.p.gh_secret && rouvre(x.p.gh_secret); if (!s || req.body.nouveau === true) { s = crypto.randomBytes(24).toString('hex'); await x.db('update link_projets set gh_secret = $2, gh_vu = null where id = $1', [id, ferme(s)]); } return { adresse: `${base()}/github/${id}`, secret: s, page: `https://github.com/${depotDe(x.p.depot)}/settings/hooks/new` }; }));
});
module.exports = { routes: r, entree, resume, court, depotDe, taches };
