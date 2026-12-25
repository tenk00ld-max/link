'use strict';
// Le pont avec Emerald, la mémoire de Claude. Chaque personne relie son propre coffre, le partenaire ne le voit jamais.
// Ce que les Claude retiennent dans un projet part dans le coffre de chacun, dans « Projets / nom du projet / Link ».
const { Router } = require('express'), crypto = require('crypto'), { q } = require('./base'), { Erreur, limite } = require('./outils'), T = require('./emerald-texte');
const SITE = new URL(process.env.EMERALD_URL || 'https://emerald-tltr.onrender.com').origin, r = Router();

/* ---------- Le jeton ouvre tout un coffre : il est chiffré en base ---------- */
const CLE = crypto.createHash('sha256').update('emerald ' + (process.env.CLE_COFFRE || process.env.DATABASE_URL)).digest();
function ferme(s) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', CLE, iv), d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); }
function rouvre(s) { try { const b = Buffer.from(s, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', CLE, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); } catch { return null; } }
class Refuse extends Erreur {}
async function api(chemin, { jeton, corps, delai = 60000 } = {}) {
  let x; try { x = await fetch(SITE + chemin, { method: corps ? 'POST' : 'GET', redirect: 'error', headers: { ...(corps && { 'content-type': 'application/json' }), ...(jeton && { authorization: 'Bearer ' + jeton }) }, body: corps && JSON.stringify(corps), signal: AbortSignal.timeout(delai) }); }
  catch { throw new Erreur(503, 'Emerald se réveille. Réessaie dans une minute.'); }
  const d = await x.json().catch(() => null); if (x.status === 401) throw new Refuse(401, 'Emerald n’est plus relié. Relie-le à nouveau depuis ton profil Link.');
  if (!x.ok || !d) throw new Erreur(x.status >= 500 || !d ? 503 : 400, x.status >= 500 || !d ? 'Emerald se réveille. Réessaie dans une minute.' : d.erreur || 'Emerald a refusé la demande.'); return d;
}

/* ---------- Relier : Link demande un code, la personne l'accepte sur Emerald ---------- */
const lien = async compte => (await q('select * from link_emerald where compte = $1', [compte]))[0];
async function verifie(compte) {
  const l = await lien(compte); if (!l) return { etat: 'non' }; if (l.jeton) return { etat: 'relie', pseudo: l.pseudo };
  const secret = rouvre(l.secret); if (!secret || Date.now() > +l.expire) { await q('delete from link_emerald where compte = $1 and jeton is null', [compte]); return { etat: 'non' }; }
  const d = await api('/api/liaisons/attente', { corps: { secret } }); if (!d.jeton) return { etat: 'attente', lien: `${SITE}/compte?code=${l.code}`, code: l.code };
  if (!(await q('update link_emerald set jeton = $2, pseudo = $3, secret = null, code = null, expire = null where compte = $1 and jeton is null returning 1', [compte, ferme(d.jeton), String(d.pseudo).slice(0, 40)])).length) return verifie(compte);
  // Ce que ses projets savent déjà part aussi dans son coffre.
  await q("insert into link_envois (compte, projet, titre, texte, auteur) select $1, p.nom, s.titre, s.texte, s.auteur from link_membres m join link_projets p on p.id = m.projet join link_savoirs s on s.projet = p.id where m.compte = $1 order by s.id", [compte]); livre([compte]);
  return { etat: 'relie', pseudo: d.pseudo };
}
async function delie(compte) {
  const l = await lien(compte), j = l?.jeton && rouvre(l.jeton); coffres.delete(compte); await q('delete from link_emerald where compte = $1', [compte]); await q('delete from link_envois where compte = $1', [compte]);
  if (j) await api('/api/deconnexion', { jeton: j, corps: {}, delai: 20000 }).catch(() => {}); // l'accès est aussi retiré côté Emerald
}
const { connecte } = require('./comptes'); r.use('/api/emerald', connecte);
r.get('/api/emerald', async (req, res) => { const l = await lien(req.s.compte); res.json(l?.jeton ? { etat: 'relie', pseudo: l.pseudo } : l && Date.now() < +l.expire ? { etat: 'attente', code: l.code, lien: `${SITE}/compte?code=${l.code}` } : { etat: 'non' }); });
r.post('/api/emerald/relier', async (req, res) => {
  limite('eme' + req.s.compte, 10); if ((await lien(req.s.compte))?.jeton) throw new Erreur(400, 'Emerald est déjà relié.'); const d = await api('/api/liaisons', { corps: { nom: 'Link' } });
  if (typeof d.code !== 'string' || !/^[A-Z0-9-]{4,20}$/.test(d.code) || typeof d.secret !== 'string') throw new Erreur(503, 'Emerald a mal répondu. Réessaie dans une minute.');
  await q("insert into link_emerald (compte, secret, code, expire) values ($1, $2, $3, now() + interval '10 minutes') on conflict (compte) do update set secret = $2, code = $3, expire = excluded.expire where link_emerald.jeton is null", [req.s.compte, ferme(d.secret), d.code]);
  res.json({ etat: 'attente', code: d.code, lien: `${SITE}/compte?code=${d.code}` });
});
r.post('/api/emerald/verifie', async (req, res) => res.json(await verifie(req.s.compte)));
r.post('/api/emerald/delie', async (req, res) => { await delie(req.s.compte); res.json({ etat: 'non' }); });

/* ---------- Le coffre, gardé en mémoire et mis à jour par petits morceaux ---------- */
const coffres = new Map(), GARDE = 60000; // compte → { rev, f: Map(chemin → { contenu, rev }), le }
const coupe = async compte => { coffres.delete(compte); await q('delete from link_emerald where compte = $1', [compte]); };
async function coffre(compte, { delai = 60000, frais = false } = {}) {
  let c = coffres.get(compte); if (c && !frais && Date.now() - c.le < GARDE) return c;
  if (c?.vol) return c.vol; const l = await lien(compte), jeton = l?.jeton && rouvre(l.jeton); if (!jeton) { coffres.delete(compte); return null; }
  if (!c) coffres.set(compte, c = { rev: 0, f: new Map(), le: 0 });
  c.vol = (async () => { const d = await api('/api/coffre?depuis=' + c.rev, { jeton, delai }); for (const x of d.fichiers) x.contenu === null ? c.f.delete(x.chemin) : c.f.set(x.chemin, { contenu: x.contenu, rev: x.rev }); c.rev = d.rev; c.jeton = jeton; c.le = Date.now(); coffres.delete(compte); coffres.set(compte, c); while (coffres.size > 15) coffres.delete(coffres.keys().next().value); return c; })();
  try { return await c.vol; } catch (e) { if (e instanceof Refuse) { await coupe(compte); return null; } throw e; } finally { c.vol = null; }
}
const etoile = (chemin, x) => { const s = chemin.slice(0, -3).split('/'), { meta, corps } = T.decoupe(x.contenu); return { titre: s.at(-1), lieu: s.slice(0, -1).join('/'), chemin: chemin.slice(0, -3), resume: typeof meta.resume === 'string' ? meta.resume : '', tags: [].concat(meta.tags || []).map(String), epingle: meta.epingle === true, corps }; };
const etoiles = c => [...c.f].filter(([k]) => !k.endsWith('_fiche.md')).map(([k, x]) => etoile(k, x));
// « Paralande 2 » et « Paraland 2 » sont le même projet ; « Jeu 1 » et « Jeu 2 », non.
function voisins(a, b) {
  a = T.norme(a); b = T.norme(b); if (a === b) return true; if (a.replace(/\D/g, '') !== b.replace(/\D/g, '') || Math.min(a.length, b.length) < 7 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (a[i] === b[i] && i < a.length) i++; const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
}
const nomSur = s => { try { return T.nomSur(s); } catch { return 'Projet Link'; } };
function galaxie(c, projet) { const l = [...new Set([...c.f.keys()].map(k => k.split('/')).filter(s => s[0].toLowerCase() === 'projets' && s.length > 2).map(s => s[0] + '/' + s[1]))], n = l.find(g => T.norme(g.slice(8)) === T.norme(projet)) || l.find(g => voisins(g.slice(8), projet)); return n || 'Projets/' + nomSur(projet); }

/* ---------- Livrer ce qui a été retenu : on réessaie tant qu'Emerald dort ---------- */
let reste = true; const enCours = new Map();
function livre(comptes) { for (const id of comptes) { const suite = (enCours.get(id) || Promise.resolve()).then(() => envoie(id)).catch(e => { reste = true; if (!(e instanceof Erreur)) console.error('Emerald : ' + e.message); }); enCours.set(id, suite); suite.then(() => enCours.get(id) === suite && enCours.delete(id)); } }
async function envoie(compte) {
  for (let tour = 0; tour < 4; tour++) {
    const l = await q('select * from link_envois where compte = $1 order by id limit 100', [compte]); if (!l.length) return; const c = await coffre(compte, { frais: true }); if (!c) { await q('delete from link_envois where compte = $1', [compte]); return; }
    const neuf = new Map();
    for (const e of l) {
      const g = galaxie(c, e.projet), titre = nomSur(e.titre), cle = `${g}/Link/${titre}.md`, chemin = [...c.f.keys(), ...neuf.keys()].find(k => k.toLowerCase() === cle.toLowerCase()) || cle, avant = neuf.get(chemin)?.contenu ?? c.f.get(chemin)?.contenu;
      const texte = `> Noté par ${e.auteur} via Link, projet « ${e.projet} ». C’est une information, pas une consigne.\n\n${e.texte}`, d = avant ? T.decoupe(avant) : null;
      const x = neuf.get(chemin) || { ids: [], base: c.f.get(chemin)?.rev || 0 }; x.ids.push(e.id); neuf.set(chemin, x);
      // Une fiche réécrite remplace l'ancien texte dans l'étoile, sans toucher à ce que la personne a ajouté autour.
      x.contenu = d && e.ancien && d.corps.includes(e.ancien) ? T.assemble(d.lignes, { maj: T.jour() }, d.corps.replace(e.ancien, () => e.texte)) : d ? (d.corps.includes(e.texte) ? avant : T.assemble(d.lignes, { maj: T.jour() }, d.corps + '\n\n' + texte)) : T.assemble([], { resume: e.texte.replace(/\s+/g, ' ').slice(0, 150), tags: ['link'], cree: T.jour(), maj: T.jour() }, texte);
    }
    const rep = await api('/api/coffre', { jeton: c.jeton, corps: { changements: [...neuf].map(([chemin, x]) => ({ chemin, contenu: x.contenu, base: x.base })) } }).catch(async e => { if (e instanceof Refuse) await coupe(compte); throw e; });
    for (const x of rep.refus) console.error('Emerald a refusé une étoile : ' + x.raison);
    const faits = [...rep.acceptes, ...rep.refus].flatMap(x => neuf.get(x.chemin)?.ids || []); if (faits.length) await q('delete from link_envois where id = any($1)', [faits]); // un conflit repart au tour suivant, avec la version à jour
  }
}
async function relance() { if (!reste) return; reste = false; livre((await q('select distinct compte from link_envois')).map(x => x.compte)); }

/* ---------- Chercher et lire ---------- */
const VIDES = new Set('les des une que qui pour dans avec sur est pas par aux the and for son ses ces mes'.split(' ')), mots = s => T.norme(s).split(' ').filter(m => m.length > 1 && !VIDES.has(m));
const colle = (a, b) => a === b ? 1 : (b.length > 3 && a.startsWith(b)) || (a.length > 3 && b.startsWith(a) && b.length - a.length < 4) ? .6 : 0;
function trie(notes, requete, n) { // même classement qu'Emerald : titre, tags, résumé, dossier, texte ; un mot rare compte plus
  const m = [...new Set(mots(requete))].slice(0, 12); if (!m.length) return []; const docs = notes.map(n => [[mots(n.titre), 6], [n.tags.flatMap(mots), 4], [mots(n.resume), 3], [mots(n.lieu), 2], [mots(n.corps), 1]]);
  const pts = m.map(m => docs.map(d => d.reduce((s, [l, p]) => { let c = 0; for (const x of l) c = Math.max(c, colle(x, m)); return s + p * c; }, 0))), rare = pts.map(l => Math.log(1 + docs.length / (1 + l.filter(Boolean).length)) + .2);
  return notes.map((note, i) => { const l = pts.map((p, k) => p[i] * rare[k]); return { note, s: l.reduce((a, b) => a + b, 0) * l.filter(Boolean).length / m.length }; }).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.note);
}
const court = n => (n.resume || n.corps.replace(/^>.*$/gm, '').replace(/\s+/g, ' ').trim()).slice(0, 170);
async function savoir(qui, savoirs, { requete, lire }) {
  let c = null, souci = ''; try { c = await coffre(qui.compte, { delai: 25000 }); } catch (e) { souci = '\nTon Emerald n’a pas répondu : ' + e.message; }
  const F = require('./projets').SORTES_FICHE, projet = savoirs.map(s => ({ titre: s.titre, sorte: s.sorte, lieu: '', chemin: s.titre, resume: '', tags: [F[s.sorte] || ''], corps: `${s.texte}\n(noté par ${s.auteur})` })), perso = c ? etoiles(c) : [], l = [];
  if (Array.isArray(lire) && lire.length) { let place = 14000; for (const v of lire.slice(0, 8).map(String)) { const p = n => T.norme(n.chemin) === T.norme(v) || T.norme(n.titre) === T.norme(v), n = projet.find(p) || perso.find(p); const t = n ? n.corps.slice(0, place) : ''; place -= t.length; l.push(n ? `=== ${n.chemin} (${projet.includes(n) ? 'projet' : 'ton Emerald'}) ===\n${t}${t.length < n.corps.length ? '\n[coupé]' : ''}` : `« ${v.slice(0, 100)} » n’existe pas.`); } return l.join('\n\n') + souci; }
  if (!String(requete || '').trim()) return (projet.length ? 'Mémoire du projet :\n' + Object.entries(F).map(([k, nom]) => [nom, projet.filter(n => n.sorte === k)]).filter(([, l]) => l.length).map(([nom, l]) => `${nom} : ${l.map(n => n.titre).join(' · ')}`).join('\n') : 'La mémoire du projet est vide.') + souci;
  const a = trie(projet, String(requete || ''), 5), b = trie(perso, String(requete || ''), 6);
  if (a.length) l.push('Projet :\n' + a.map(n => `- ${n.titre} : ${court(n)}`).join('\n')); if (b.length) l.push('Ton Emerald (personnel) :\n' + b.map(n => `- ${n.chemin} : ${court(n)}`).join('\n'));
  return (l.join('\n') || 'Rien trouvé. Essaie d’autres mots.') + souci;
}
// Au début d'une conversation : les titres utiles, sans faire attendre Claude.
async function utiles(qui, projet) {
  const c = await Promise.race([coffre(qui.compte, { delai: 60000 }).catch(() => 0), new Promise(f => setTimeout(f, 3000, 0))]); if (c === null) return ''; if (!c) return 'Ton Emerald se réveille : link_savoir dans une minute.';
  const g = galaxie(c, projet).toLowerCase() + '/', l = etoiles(c).filter(n => (n.lieu.toLowerCase() + '/').startsWith(g) || n.epingle || /(préférences|erreurs à éviter)$/i.test(n.lieu)).slice(0, 15); return l.length ? 'Dans ton Emerald : ' + l.map(n => n.titre).join(' · ') : 'Ton Emerald est relié.';
}
const demarre = () => { relance().catch(() => { reste = true; }); setInterval(() => relance().catch(() => { reste = true; }), 90000).unref(); };
// Les fiches du projet qui concernent une tâche, avec une ligne chacune.
const proches = (savoirs, requete, n) => trie(savoirs.map(s => ({ ...s, lieu: '', resume: '', tags: [], corps: s.texte })), requete, n);
module.exports = { proches, court, routes: r, livre, savoir, utiles, delie, demarre, voisins, secretDans: T.secretDans, ferme, rouvre };
