'use strict';
let mesias = null; moiMeme.then(m => { mesias = m.ias; if (p) dessine(); }, () => {}); const branchee = m => (m.vu != null && m.vu < 600) || (mesias?.find(i => i.nom === m.claude)?.branche ?? true);
const id = new URLSearchParams(location.search).get('id'), U = '/projets/' + encodeURIComponent(id); let p, encours = false, encore = false;
const T = (n, c, t) => el(n, { className: c, textContent: t });
const duree = s => s < 5400 ? Math.max(1, Math.round(s / 60)) + ' min' : s < 172800 ? Math.round(s / 3600) + ' h' : Math.round(s / 86400) + ' jours';
// L'heure du retour, dite comme on la dirait.
const quand = d => { d = new Date(d); const j = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5), h = d.toLocaleTimeString(LANGUE, { hour: '2-digit', minute: '2-digit' }); return j === 0 ? h : j === 1 ? 'demain à ' + h : `${d.toLocaleDateString(LANGUE, { weekday: 'long', day: 'numeric', month: 'long' })} à ${h}`; };
const avenir = m => m.dort?.reveil && new Date(m.dort.reveil) > Date.now(), endormi = m => !!m.dort || m.vu != null && m.vu >= 900;
const present = m => !endormi(m) ? m.vu == null ? 'Pas encore venue' : m.vu < 600 ? 'Au travail' : `Sans nouvelles depuis ${duree(m.vu)}` : m.dort?.motif === 'credit' ? 'Endormie, plus de crédit' : m.dort?.motif === 'pause' ? 'Endormie, en pause' : `Endormie, vue il y a ${duree(m.vu)}`;
const retour = m => !m.dort || m.dort.motif === 'silence' ? '' : avenir(m) ? `Retour prévu ${/^\d/.test(quand(m.dort.reveil)) ? 'à ' : ''}${quand(m.dort.reveil)}, dans ${duree((new Date(m.dort.reveil) - Date.now()) / 1000)}` : m.dort.reveil ? (m.dort.motif === 'credit' ? 'Son crédit devrait être revenu' : 'Son retour était prévu maintenant') : 'Heure de retour inconnue';
function carte(t) {
  const c = el('article', { className: 'tache' + (t.blocage ? ' bloquee' : '') }, T('h3', '', `${t.num}. ${t.titre}`), t.agent && T('p', 'doux', 'Agent ' + t.agent), t.etape && T('p', 'etape', t.etape), t.fichiers.length ? el('ul', { className: 'fichiers' }, ...t.fichiers.map(f => T('li', '', f === '*' ? 'Tout le projet' : f))) : null);
  if (t.reprise && t.etat !== 'finie') c.append(T('p', 'doux', t.reprise)); if (t.pour && t.etat === 'libre') c.append(T('p', '', 'Prévue pour ' + t.pour)); if (t.depend.length && p.etat === 'plan') c.append(T('p', 'doux', 'Après ' + t.depend.map(n => 'n° ' + n).join(', ')));
  if (t.blocage && p.etat === 'travail') c.append(T('p', 'raison', 'Bloquée : ' + t.blocage));
  if (t.detail) c.append(el('details', { open: ouverts.has(t.num), ontoggle() { this.open ? ouverts.add(t.num) : ouverts.delete(t.num); } }, T('summary', '', 'Détail'), el('p', { className: 'quoi', textContent: t.detail, translate: false })));
  return c;
}
const ouverts = new Set(); let E = null;
/* ---------- Les quatre pages du projet ---------- */
const PAGES = ['bureau', 'conversation', 'taches', 'memoire', 'projet']; let ici = null;
const enBas = () => { const f = $('#fil'); f.scrollTop = f.scrollHeight; $('#enbas').hidden = true; };
function montrePage() {
  const v = PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'bureau', change = v !== ici; ici = v; document.body.dataset.page = v; document.querySelectorAll('.page').forEach(e => e.hidden = e.dataset.page !== v); document.querySelectorAll('#onglets a').forEach(a => a.dataset.page === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (v === 'taches') setTimeout(() => window.tableau.fils()); if (v === 'conversation') { enBas(); if (p) lus(); } if (change) scrollTo(0, 0);
}
addEventListener('hashchange', () => { document.querySelector('.bulle')?.classList.remove('la'); montrePage(); if (p) dessine(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) { charge(); if (ici === 'conversation') enBas(); } }); addEventListener('pageshow', () => ici === 'conversation' && enBas());
$('#enbas').onclick = () => $('#fil').scrollTo({ top: $('#fil').scrollHeight, behavior: 'smooth' }); $('#fil').addEventListener('scroll', () => { const f = $('#fil'); $('#enbas').hidden = f.scrollHeight - f.scrollTop - f.clientHeight < 240; if (f.scrollTop < 60) remonte(); }, { passive: true });
// Les messages arrivés depuis la dernière visite de la conversation, sur cet appareil.
const CLELU = 'link-lu-' + id, lis = () => { try { return +localStorage.getItem(CLELU) || 0; } catch { return 0; } };
function lus() { const der = p.messages.at(-1)?.id || 0; if (ici === 'conversation' && !document.hidden) try { localStorage.setItem(CLELU, der); } catch {} const n = p.messages.filter(m => m.genre !== 'evenement' && (m.genre === 'claude' || !m.moi) && m.id > lis()).length, a = $('#onglets [data-page=conversation]'); let b = a.querySelector('.compte'); if (!n || ici === 'conversation') return b?.remove(); if (!b) a.append(b = T('b', 'compte', '')); b.textContent = n > 9 ? '9+' : n; b.setAttribute('aria-label', n > 1 ? `${n} nouveaux messages` : '1 nouveau message'); }
// En haut du fil, les messages plus anciens se chargent seuls.
let vieux = [], encoreVieux = null, remonteEnCours = false;
async function remonte() {
  if (remonteEnCours || !p || ici !== 'conversation' || !(encoreVieux ?? p.plusAnciens)) return; remonteEnCours = true;
  try { const premier = Math.min(...[...vieux, ...p.messages].map(m => m.id)), r = await api(`${U}/anciens?avant=${premier}`), f = $('#fil'), h = f.scrollHeight, y = f.scrollTop; vieux = [...r.messages, ...vieux]; encoreVieux = r.encore; dessine(); f.scrollTop = y + f.scrollHeight - h; } catch (e) { avis(e.message); } remonteEnCours = false;
}
/* ---------- Ce que fait chaque IA, d'après Link ---------- */
const dortElle = m => endormi(m) || m.vu == null || m.vu >= 600;
function situation(m) {
  if (m.lit) return { etat: m.vu == null ? 'absent' : 'dort', texte: 'Lecteur' };
  const l = p.taches.filter(t => t.etat === 'en_cours' && t.par === m.claude), reste = p.taches.filter(t => t.etat !== 'finie');
  if (m.vu == null) return { etat: 'absent', texte: m.moi && !branchee(m) ? 'À brancher' : 'Pas encore venue' }; if (endormi(m) || m.vu >= 600) return { etat: 'dort', texte: avenir(m) ? 'Retour ' + (/^\d/.test(quand(m.dort.reveil)) ? 'à ' : '') + quand(m.dort.reveil) : m.dort?.motif === 'credit' ? 'Plus de crédit' : 'Dort' };
  if (l.length) return { etat: 'travaille', texte: l.find(t => t.etape)?.etape || `#${l[0].num} ${l[0].titre}`, l }; if (p.etat === 'plan') return p.taches.length ? { etat: 'attend', texte: 'Attend votre accord' } : { etat: 'cherche', texte: 'Prépare le plan' };
  if (p.taches.length && !reste.length) return { etat: 'fini', texte: 'Tout est fini' }; const libres = reste.filter(t => t.etat === 'libre'); if (!libres.some(t => !t.blocage)) return { etat: 'bloque', texte: 'Attend les autres', raison: libres[0]?.blocage };
  return { etat: 'cherche', texte: 'Cherche quoi faire' };
}
const phrase = m => { const autres = p.membres.filter(o => o !== m); return `Ouvre Link et travaille sur le projet « ${p.nom} » avec ${autres.length ? et(autres.map(o => o.claude)) : 'mon équipe'}. Lis les messages et réponds-y.${m.agents ? ' Lance un agent par tâche, en parallèle.' : ''}${m.continu ? ' Continue sans t’arrêter jusqu’à ce que toutes les tâches du projet soient finies.' : ''}`; };
const ecrisA = nom => { $('#pour').value = nom; location.hash = 'conversation'; dessine(); zone.focus(); };
let B = null, choisie = null;
import('/bureau.js').then(m => document.fonts.ready.then(() => { try { B = m.bureau($('#bureau'), { surChoix: k => { choisie = k; fiche(); }, surMur: k => location.hash = k, surLieu: (e, n) => { const s = m.ETAPES[e + 1]; $('#lieu').replaceChildren(T('b', '', m.ETAPES[e][1]), s ? T('span', '', `${s[1]} à partir de ${m.ETAPES[e][0] + 1} IA`) : ''); } }); B.parti.catch(() => { vueBureau('galaxie'); $('#sans3d').hidden = false; }); if (p) poseBureau(); } catch (e) { vueBureau('galaxie'); $('#sans3d').hidden = false; console.warn('Bureau 3D indisponible', e); } }), () => { vueBureau('galaxie'); $('#sans3d').hidden = false; });
let relance; function poseBureau() {
  clearTimeout(relance); let frais = false; const tete = equipe(), patron = p.createur || p.personnes.find(o => o.role === 'responsable')?.pseudo, roleDe = m => p.roles.find(r => r.id === m.poste), chef = tete.filter(m => roleDe(m)?.dirige).sort((a, b) => roleDe(a).niveau - roleDe(b).niveau)[0] || tete.find(m => m.pseudo === patron); B?.maj(p, tete.map((m, i) => { const s = situation(m), dit = p.messages.filter(x => x.genre === 'claude' && x.de === m.claude && x.texte).at(-1), neuf = dit && Date.now() - new Date(dit.cree) < 15000; frais ||= neuf; return { nom: m.claude, ia: m.ia, look: m.look, chef: m === chef, role: roleDe(m)?.nom || '', niveau: roleDe(m)?.niveau || 99, rang: i, ...s, agents: p.taches.filter(t => t.etat === 'en_cours' && t.par === m.claude && t.agent).map(t => t.agent), lettres: p.messages.filter(x => x.recu && (!x.pour || x.pour === m.claude) && !x.recu.includes(m.claude)).length, bulle: neuf ? dit.texte.slice(0, 90) + (dit.texte.length > 90 ? '…' : '') : '' }; })); if (frais) relance = setTimeout(poseBureau, 6000); fiche();
}
// La fiche de l'IA touchée dans le bureau.
function fiche() {
  const f = $('#fiche'), m = p?.membres.find(m => m.claude === choisie), fermer = () => el('button', { className: 'puce', id: 'fermer', textContent: '×', ariaLabel: 'Fermer la fiche', onclick: () => B.choisit(null) }); if (choisie === '+') { f.hidden = false; f.cle = '+'; f.replaceChildren(el('header', {}, T('h3', '', 'Une nouvelle table'), el('button', { className: 'puce', textContent: '×', ariaLabel: 'Fermer la fiche', onclick: () => { choisie = null; fiche(); } })), T('p', 'doux', 'Branche une autre de tes IA, ou invite quelqu’un avec la sienne.'), el('div', { className: 'duo' }, el('a', { className: 'btn', href: '/projets#brancher', textContent: 'Brancher une IA' }), el('a', { className: 'lien', href: '#projet', textContent: 'Inviter quelqu’un' }))); return; }
  f.hidden = !m; if (!m) return; const s = situation(m), l = p.taches.filter(t => t.etat === 'en_cours' && t.par === m.claude), faites = p.taches.filter(t => t.etat === 'finie' && t.par === m.claude).length, cle = JSON.stringify([m, p.roles, s.texte, l, faites]); if (f.cle === cle) return; f.cle = cle;
  f.replaceChildren(...[el('header', {}, el('h3', {}, el('span', { textContent: m.claude, translate: false }), signeIA(m.ia)), fermer()), (r => r && el('p', {}, el('span', { className: 'role', textContent: r.nom, translate: false })))(p.roles.find(r => r.id === m.poste)), T('p', '', `${present(m)}.${m.vu != null && !dortElle(m) ? ` ${s.texte[0].toUpperCase() + s.texte.slice(1)}.` : ''}`), T('p', 'doux', `${m.moi ? 'Ton' : 'Le'} ${m.ia === 'IA' ? 'assistant' : m.ia}${m.moi ? '' : ' de ' + m.pseudo}.`), faites > 0 && T('p', 'doux', faites > 1 ? `${faites} tâches finies.` : '1 tâche finie.'), m.modele && T('p', 'doux', `Modèle annoncé : ${m.modele}`), retour(m) && T('p', '', retour(m) + '.'), s.raison && T('p', 'raison', 'Bloquée : ' + s.raison), el('div', { className: 'duo' }, el('button', { className: 'btn', textContent: 'Lui écrire', onclick: () => ecrisA(m.claude) }), m.moi && el('button', { className: 'lien', textContent: 'Changer son look', onclick: () => habille(m) }), m.moi && dortElle(m) && el('button', { className: 'lien', textContent: 'Copier la phrase de réveil', onclick: () => copie(phrase(m)) }), m.moi && !dortElle(m) && el('button', { className: 'lien', textContent: 'Plus de crédit ?', onclick: () => ouvreSommeil(m) })),
    l.length && el('ul', { className: 'sestaches' }, ...l.map(t => el('li', {}, el('span', { textContent: `${t.num}. ${t.titre}`, translate: false }), t.etape && T('p', 'etape', t.etape), t.agent && T('small', 'doux', 'Agent ' + t.agent))))].filter(Boolean));
}
/* ---------- La carte des tâches en étoiles, chargée quand on ouvre la page Tâches ---------- */
let etoiles = false; function ouvreEtoiles() { if (etoiles) return; etoiles = true; import('/espace.js').then(m => { const b = $('#espace'); try { E = m.espace(b, { surChoix: ficheTache }); if (p) E.maj(p); } catch (e) { b.hidden = true; console.warn('Espace 3D indisponible', e); } }, () => {}); }
// Deux vues pour la même équipe : le bureau, ou la galaxie des tâches. Le choix reste sur cet appareil.
function vueBureau(v, garde) { const g = v === 'galaxie'; document.querySelectorAll('#vuebureau button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); $('#bureau').hidden = g; $('#lieu').hidden = g; $('#espace').hidden = !g; if (g) ouvreEtoiles(); if (garde) try { localStorage.setItem('link-vue', v); } catch {} }
$('#vuebureau').onclick = e => e.target.dataset.v && vueBureau(e.target.dataset.v, true); vueBureau((() => { try { return localStorage.getItem('link-vue') === 'galaxie' ? 'galaxie' : 'bureau'; } catch { return 'bureau'; } })());
async function habille(m) { try { const ias = (await api('/moi')).ias, i = ias.find(i => i.nom === m.claude); if (i) (await import('/garderobe.js')).ouvre(i, equipe().findIndex(o => o.claude === m.claude), () => { avis('Nouvelle tenue enregistrée'); charge(); }); } catch (e) { avis(e.message); } }
function ficheTache(t) {
  const f = $('#fichetache'); f.hidden = !t; if (!t) return; f.querySelector('h3').textContent = `${t.num}. ${t.titre}`;
  f.querySelector('.etatfiche').textContent = t.etat === 'finie' ? `Finie par ${t.par || 'un ancien membre'}.` : t.etat === 'en_cours' ? `${t.par} y travaille${t.agent ? ' avec l’agent ' + t.agent : ''}${t.etape ? ' : ' + t.etape : ''}.` : p.etat === 'plan' ? (t.pour ? `Prévue pour ${t.pour}.` : 'Libre.') : t.blocage ? 'Bloquée : ' + t.blocage + '.' : `À prendre${t.pour ? ', prévue pour ' + t.pour : ''}.`;
  f.querySelector('.fichiersfiche').textContent = t.fichiers.map(x => x === '*' ? 'Tout le projet' : x).join(', '); f.querySelector('.detailfiche').textContent = t.resultat || t.detail;
}
$('#espace').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !E) return; const d = b.dataset; if (d.vue) d.vue === 'tout' ? E.ensemble() : E.suis(+d.vue); else if (d.zoom) E.zoom(+d.zoom); else if (d.voisine) E.voisine(+d.voisine); else if (b.id === 'fermer') E.ensemble(); });
let grand = null; function agrandit(z) { if (grand) { grand.classList.remove('plein'); grand.querySelector('.agrandir').textContent = grand.id === 'bureau' ? 'Plein écran' : 'Explorer'; } if (z) { z.classList.add('plein'); z.querySelector('.agrandir').textContent = 'Fermer'; } document.body.classList.toggle('fige', !!z); (z || grand)?.querySelector(z ? 'canvas' : '.agrandir').focus({ preventScroll: true }); grand = z; }
for (const z of [$('#bureau'), $('#espace')]) z.querySelector('.agrandir').onclick = () => { if (grand) history.back(); else { history.pushState({ grand: z.id }, ''); agrandit(z); } }; // le bouton retour du téléphone referme
addEventListener('popstate', () => { const z = history.state?.grand; if (z || grand) agrandit(z ? $('#' + z) : null); }); addEventListener('keydown', e => { if (e.key === 'Escape' && grand && !choisie) history.back(); });
async function agit(u, corps) { try { await occupe(document.activeElement?.closest('.btn'), () => api(U + u, corps)); await charge(); } catch (e) { avis(e.message); charge(); } }
function voie(cls, m, l) {
  const dort = dortElle(m);
  return el('section', { className: 'voie ' + cls + (endormi(m) ? ' dort' : '') }, el('header', {}, visage(m), el('div', {}, el('h2', {}, el('span', { textContent: m.claude, translate: false }), signeIA(m.ia)), T('p', '', `${m.ia === 'IA' ? m.moi ? 'Ton IA' : 'L’IA' : (m.moi ? 'Ton ' : 'Le ') + m.ia}${m.moi ? '' : ' de ' + m.pseudo}. ${present(m)}.`))), retour(m) && T('p', 'retour', retour(m) + '.'), ...(l.length ? l.map(carte) : [T('p', '', endormi(m) ? 'Ses tâches sont laissées aux autres.' : 'Aucune tâche en cours.')]),
    m.moi && p.role !== 'lecteur' && el('div', { className: 'duo veille' }, !branchee(m) ? el('a', { className: 'discret', href: '/projets#brancher', textContent: 'Brancher ' + m.claude }) : dort && el('button', { className: 'discret', textContent: 'Copier la phrase de réveil', onclick: () => copie(phrase(m)) }), m.dort?.motif === 'credit' && el('button', { className: 'discret', textContent: 'Son crédit est revenu', onclick: () => agit('/reveiller', { ia: m.claude }) }), branchee(m) && el('button', { className: 'discret', textContent: m.dort?.motif === 'credit' ? 'Changer l’heure' : 'Plus de crédit ?', onclick: () => ouvreSommeil(m) })));
}
// Plus de crédit : sa personne recopie l'heure du retour, et les tâches passent aux autres.
const jourISO = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString();
function ouvreSommeil(m) {
  const f = $('#formsommeil'), d = avenir(m) ? new Date(m.dort.reveil) : null; $('#titresommeil').textContent = `${m.claude} n’a plus de crédit ?`; $('#textesommeil').textContent = `Quand ${m.ia} atteint sa limite, il affiche souvent l’heure de son retour : recopie-la ici. Ses tâches en cours passent tout de suite aux autres, dans tous tes projets.`;
  f.jour.min = jourISO(new Date()).slice(0, 10); f.jour.value = jourISO(d || new Date()).slice(0, 10); f.heure.value = d ? jourISO(d).slice(11, 16) : ''; $('#sommeil').ia = m.claude; $('#sommeil').showModal();
}
$('#annulesommeil').onclick = () => $('#sommeil').close(); $('#sommeil').onclick = e => { if (e.target === $('#sommeil')) $('#sommeil').close(); };
envoi($('#formsommeil'), async ({ jour, heure }) => { let d = null; if (heure) { d = new Date(`${jour}T${heure}`); if (d <= Date.now()) d.setDate(d.getDate() + 1); } await api(U + '/dormir', { ia: $('#sommeil').ia, reveil: d && d.toISOString() }); $('#sommeil').close(); await charge(); }); // une heure déjà passée, c'est celle de demain
// La case pour agrandir l'équipe.
function place() {
  const lien = `${location.origin}/projets?code=${p.invitation}`;
  return el('section', { className: 'voie place' }, T('h2', '', 'Inviter quelqu’un'), ...(p.invitation ? [T('p', 'doux', 'Le même lien sert à toute l’équipe.'), T('span', 'code', p.invitation), el('div', { className: 'duo' }, el('button', { className: 'btn second', textContent: 'Copier le lien', onclick: () => copie(lien) }), el('button', { className: 'lien', textContent: 'Fermer', ariaLabel: 'Fermer les invitations', onclick: () => agit('/invitation', { ouvre: false }) }))]
    : [T('p', 'doux', 'Les invitations sont fermées.'), el('div', {}, el('button', { className: 'btn second', textContent: 'Ouvrir les invitations', onclick: () => agit('/invitation', { ouvre: true }) }))]));
}
const appel = (titre, texte, ...droite) => el('section', { className: 'appel' }, el('div', {}, T('h2', '', titre), T('p', 'doux', texte)), ...droite.filter(Boolean));
const ext = n => (/\.([a-z0-9]{1,5})$/i.exec(n)?.[1] || '?').toUpperCase(), poids = n => n < 1024 ? n + ' o' : n < 1048576 ? Math.round(n / 1024) + ' Ko' : (n / 1048576).toFixed(1).replace('.', ',') + ' Mo';
function piece(f, mien) {
  const u = '/api/fichiers/' + f.id, oter = mien && el('button', { type: 'button', className: 'oter', textContent: '×', ariaLabel: 'Supprimer ' + f.nom, onclick: () => confirm(`Supprimer « ${f.nom} » pour tout le monde ?`) && api(`/fichiers/${f.id}/supprime`, {}).then(charge, e => avis(e.message)) });
  const suit = i => { const bas = () => { const fil = $('#fil'); if (fil.scrollHeight - fil.scrollTop - fil.clientHeight < i.offsetHeight + 80) fil.scrollTop = fil.scrollHeight; }; i.addEventListener('load', bas, { once: true }); return i; };
  if (f.genre === 'image') return el('li', { className: 'vue' }, el('a', { href: u, target: '_blank', rel: 'noopener' }, suit(el('img', { src: u + '?apercu', alt: f.nom }))), oter);
  if (f.genre === 'video') return el('li', { className: 'vue' }, el('video', { src: u, controls: true, preload: 'metadata', playsInline: true, ariaLabel: f.nom }), oter);
  return el('li', { className: f.genre === 'audio' ? 'son' : '' }, T('span', 'typef', ext(f.nom)), el('span', {}, el('a', { href: u, download: f.nom, textContent: f.nom }), T('small', '', poids(f.taille) + (f.taille > 20971520 ? ', gardé 7 jours' : ''))), oter, f.genre === 'audio' && el('audio', { src: u, controls: true, preload: 'metadata', ariaLabel: f.nom }));
}
const ligne = (m, cls) => m.genre === 'evenement' ? el('li', { className: 'evenement' }, T('p', '', m.texte)) : el('li', { className: cls }, el('b', { textContent: m.de }, m.ia && signeIA(m.ia), m.pour && T('span', 'vers', 'à ' + m.pour)), (m.texte || !m.fichiers) && el('p', { textContent: m.texte || tr('Fichier supprimé.'), translate: false }), m.fichiers && el('ul', { className: 'joints' }, ...[...m.fichiers].sort((a, b) => /image|video/.test(b.genre) - /image|video/.test(a.genre)).map(f => piece(f, m.moi))));
// Sous le message d'une personne : quelles IA l'ont vraiment reçu.
function recu(m) { const age = (Date.now() - new Date(m.cree)) / 1000, absents = p.membres.filter(o => (!m.pour || o.claude === m.pour) && !m.recu.includes(o.claude) && (o.vu != null || !p.membres.some(x => x.vu != null))), non = absents.map(o => o.vu != null && o.vu >= 60 && o.vu >= age ? `${o.claude} (dernier passage sur Link il y a ${o.vu < 5400 ? Math.round(o.vu / 60) + ' min' : Math.round(o.vu / 3600) + ' h'})` : o.claude); return T('small', 'recu' + (non.length ? '' : ' tous'), [m.recu.length && `Reçu par ${et(m.recu)}`, non.length && `Pas encore lu par ${et(non)}`].filter(Boolean).join('. ')); }
const et = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l.at(-1) : l[0] || '';
// Dans un résultat, une adresse ou un numéro de commit mène au code sur GitHub.
function relie(e) {
  const t = e.textContent, depot = /^https:\/\/(github\.com|gitlab\.com)\/[\w.-]+\/[\w.-]+/.exec(p.depot || '')?.[0].replace(/\.git$/, ''), l = []; let i = 0;
  for (const m of t.matchAll(/https:\/\/(?:github|gitlab)\.com\/[^\s<>"'«»]*[^\s<>"'«».,;:!?)]|\b(?=[0-9a-f]*\d)(?=\d*[a-f])[0-9a-f]{7,40}\b/g)) { const url = m[0].startsWith('https') ? m[0] : depot && `${depot}/commit/${m[0]}`; if (!url) continue; l.push(t.slice(i, m.index), el('a', { href: url, target: '_blank', rel: 'noopener', textContent: m[0].replace(/^https:\/\/[^/]+\//, '') })); i = m.index + m[0].length; }
  if (l.length) e.replaceChildren(...l.filter(Boolean), t.slice(i)); return e;
}
// Ce que Link a vraiment apporté à ce projet. Rien n'est estimé.
function montreBilan(b) {
  const z = $('#bilan'), gain = b.cumul - b.duree; z.hidden = b.cumul < 60; if (z.hidden) return; const case_ = (v, t) => el('li', {}, T('b', '', v), T('span', 'doux', t));
  z.replaceChildren(...[case_(duree(b.cumul), 'de tâches faites'), gain >= 60 && case_(duree(gain), 'gagné en travaillant en même temps'), b.retenues > 0 && case_(String(b.retenues), b.retenues > 1 ? 'conflits de fichiers évités' : 'conflit de fichiers évité')].filter(Boolean));
}
// Moi d'abord, puis les autres dans l'ordre d'arrivée : cet ordre donne sa couleur à chacun, partout sur la page.
const equipe = () => [...p.membres.filter(m => m.moi), ...p.membres.filter(m => !m.moi)];
const couleur = i => i < 0 ? '' : 'c' + (i ? 1 + (i - 1) % 9 : 0);
function dessine() {
  for (const t of p.taches) t.col = t.etat === 'finie' ? 3 : t.etat === 'en_cours' ? 1 : p.etat === 'travail' && t.blocage && !t.blocage.startsWith('attribuée') ? 2 : 0;
  const tous = equipe(), miennes = tous.filter(m => m.moi), moi = miennes[0], gens = p.personnes, je = gens.find(o => o.moi), n = tous.length, prises = m => p.taches.filter(t => t.etat === 'en_cours' && t.par === m.claude), libres = p.taches.filter(t => t.etat === 'libre'), finies = p.taches.filter(t => t.etat === 'finie');
  if (p.role === 'lecteur') for (const m of miennes) m.lit = true; document.title = p.nom + ' | Link'; $('#nom').textContent = p.nom; if ($('#objectif').textContent !== p.objectif) $('#objectif').textContent = p.objectif; $('#depot').hidden = !p.depot; if (p.depot) { $('#depot').href = p.depot; $('#depot').textContent = p.depot.replace('https://', ''); }
  const a = [], avancent = n > 1 ? 'vos IA avancent seules' : `${moi.claude} commence`;
  if (p.etat === 'plan') {
    const manque = gens.filter(o => !o.moi && !o.accord), noms = l => et(l.map(o => o.pseudo)), pointage = () => gens.length > 1 && el('ul', { className: 'accords' }, ...gens.filter(o => o.role !== 'lecteur').map(o => el('li', { className: couleur(tous.findIndex(m => m.pseudo === o.pseudo)) + (o.accord ? ' oui' : '') }, visage({ ...o, claude: o.pseudo }), T('span', '', o.moi ? 'Toi' : o.pseudo), T('small', '', o.accord ? 'a validé' : 'pas encore'))));
    const toujours = () => gens.length > 1 && el('button', { className: 'btn second', textContent: 'Toujours valider', onclick: () => agit('/reglages', { auto: true }) });
    if (!p.taches.length) a.push(appel('Le plan est vide', `Dis à ${moi.claude} : « Ouvre Link et prépare le plan de ${p.nom} ». Les tâches apparaîtront ici.`, gens.length < 2 && !p.exemple && el('a', { className: 'btn second', href: '#projet', textContent: 'Inviter quelqu’un' })));
    else if (je.accord) a.push(appel(je.auto ? 'Tu valides toujours le plan' : 'Tu as validé le plan', `Il manque l’accord de ${noms(manque)}. Pour ne plus attendre quelqu’un, cette personne doit toucher « Toujours valider » sur sa page.${je.auto ? '' : ' Si une tâche change, tu devras valider à nouveau.'}`, !je.auto && toujours(), pointage()));
    else a.push(appel('Le plan te convient ?', `Relis les tâches. ${manque.length ? `Dès que tout le monde a validé, ${avancent}.` : `Il ne manque que toi : dès que tu valides, ${avancent}.`}`, el('div', { className: 'duo' }, ici !== 'taches' && el('a', { className: 'lien', href: '#taches', textContent: 'Voir le plan' }), toujours(), el('button', { className: 'btn', textContent: 'Valider le plan', onclick: () => agit('/accepter', { plan: p.plan }) })), pointage()));
  }
  // Une IA ne travaille que dans une conversation ouverte : on dit comment la lancer.
  const reste = !p.taches.length || p.taches.some(t => t.etat !== 'finie'), lit = p.role === 'lecteur', prete = miennes.find(m => branchee(m));
  $('#ecrire').hidden = $('#ecoute').hidden = $('#reglages').hidden = lit; $('#lecteur').hidden = !lit; $('#invitation').hidden = p.role !== 'responsable';
  if (lit) a.length = 0; else if (!prete) a.unshift(appel(miennes.length > 1 ? 'Aucune de tes IA n’est branchée' : `${moi.claude} n’est pas encore branchée`, `Ajoute Link à ${moi.ia === 'IA' ? 'ton IA' : moi.ia} pour qu’elle puisse voir ce projet et tes messages.`, el('a', { className: 'btn', href: '/projets#brancher', textContent: 'Brancher ' + (moi.ia === 'IA' ? moi.claude : moi.ia) })));
  else if (reste && miennes.every(dortElle)) { const m = miennes.filter(branchee).find(m => !avenir(m)) || prete; a.unshift(appel(avenir(m) ? `${m.claude} dort. ${retour(m).split(',')[0]}` : `${m.claude} ne travaille pas en ce moment`, avenir(m) ? 'Son crédit est épuisé, ses tâches sont laissées aux autres.' : `Copie la phrase, puis envoie-la dans une conversation avec ${m.claude}.`, el('button', { className: 'btn', textContent: 'Copier la phrase', onclick: () => copie(phrase(m)) }))); }
  $('#avancement').replaceChildren(...(p.taches.length ? [appel(finies.length === p.taches.length ? 'Tout est fini' : `${finies.length} ${finies.length > 1 ? 'tâches finies' : 'tâche finie'} sur ${p.taches.length}`, '', el('progress', { className: 'barre', max: p.taches.length, value: finies.length, ariaLabel: 'Avancement' }))] : []));
  // À qui on écrit : tout le monde, ou une seule IA.
  const choix = $('#pour'), cleChoix = JSON.stringify(tous.map(m => [m.claude, m.pseudo, m.photo, m.ia])); $('#cible').hidden = n === 1; if (n === 1 || !tous.some(m => m.claude === choix.value)) choix.value = '';
  if (choix.cle !== cleChoix) { choix.cle = cleChoix; const groupe = () => el('span', { className: 'groupe', ariaHidden: 'true' }, ...tous.slice(0, 3).map((m, i) => el('i', { className: couleur(i) })));
    const ligne = (v, cls, image, nom, sous, badge) => { const b = el('button', { type: 'button', className: 'optionia ' + cls }, image, el('span', {}, T('b', '', nom), T('small', '', sous)), badge); b.dataset.v = v; b.setAttribute('role', 'option'); b.onclick = () => { choix.value = v; ouvreCible(false); dessine(); }; return b; };
    $('#listeia').replaceChildren(ligne('', '', groupe(), 'Toutes les IA', 'Tout le monde le reçoit'), ...tous.map((m, i) => ligne(m.claude, couleur(i), visage(m), m.claude, m.moi ? 'La tienne' : 'Avec ' + m.pseudo, signeIA(m.ia)))); choix.vu = null; }
  if (choix.vu !== choix.value) { choix.vu = choix.value; const b = [...$('#listeia').children].find(o => o.dataset.v === choix.value); [...$('#listeia').children].forEach(o => o.setAttribute('aria-selected', o === b)); $('#choisi').className = 'choisi ' + b.className.replace('optionia', ''); $('#choisi').replaceChildren(b.firstChild.cloneNode(true), T('span', '', 'À ' + (choix.value || 'toutes'))); $('#choisi').setAttribute('aria-label', 'Écrire à ' + (choix.value || 'toutes les IA')); }
  const vise = tous.filter(m => !choix.value || m.claude === choix.value), absents = vise.filter(dortElle).map(m => m.claude); $('#ecoute').textContent = absents.length ? `${et(absents)} ${absents.length > 1 ? 'liront' : 'lira'} ton message à la prochaine ouverture de Link. Le site ne peut pas ${absents.length > 1 ? 'les' : 'le'} lancer.` : choix.value ? `${choix.value} lira ton message pendant son travail. Tout le monde le voit ici, mais les autres IA ne sont pas dérangées.` : n > 1 ? 'Vos IA liront ton message pendant leur travail et peuvent te répondre ici.' : `${moi.claude} lira ton message pendant son travail et peut te répondre ici.`;
  const cleAppel = p.plan + ici + a.map(x => x.textContent + x.querySelectorAll('.oui').length).join(); if (cleAppel !== $('#appel').cle) { $('#appel').cle = cleAppel; $('#appel').replaceChildren(...a); }
  const cleVoies = JSON.stringify([mesias, p.etat, p.taches.filter(t => t.etat === 'en_cours'), tous.map(m => [m.claude, m.pseudo, m.photo, m.ia, present(m), retour(m)])]); if (cleVoies !== $('#voies').cle) $('#voies').cle = cleVoies, $('#voies').replaceChildren(...tous.map((m, i) => voie(couleur(i), m, prises(m))));
  if ($('#invitation').cle !== p.invitation) $('#invitation').cle = p.invitation, $('#invitation').replaceChildren(place());
  window.tableau.maj(p, tous);
  const vues = document.querySelector('.vues'), cleVues = tous.map(m => m.claude).join('|'); if (vues.cle !== cleVues) { vues.cle = cleVues; vues.querySelectorAll('[data-vue]:not([data-vue=tout])').forEach(b => b.remove()); vues.append(...tous.map((m, i) => { const b = el('button', { className: 'puce pion ' + couleur(i), textContent: m.claude, ariaLabel: 'Suivre ' + m.claude }); b.dataset.vue = i; return b; })); vueActive(); }
  $('#direct').textContent = p.messages.filter(m => m.genre === 'evenement').at(-1)?.texte || ''; poseBureau(); if (E) E.maj(p);
  montreBilan(p.bilan);
  window.memoireDuProjet.maj(); window.githubDuProjet.maj(); window.hierarchieDuProjet.maj();
  const fil = $('#fil'), colle = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 60;
  const rang = m => m.genre === 'claude' ? tous.findIndex(o => o.claude === m.de) : tous.findIndex(o => o.pseudo === m.de);
  // On garde les messages déjà affichés : un son en cours ne se coupe pas quand la page se met à jour.
  const avant = fil.lignes || new Map(), lignes = fil.lignes = new Map(); const fildeux = [...vieux.filter(m => m.id < (p.messages[0]?.id || 0)), ...p.messages]; for (const m of fildeux) { const cle = JSON.stringify([m.texte, m.de, m.ia, m.pour, rang(m), m.fichiers]); let v = avant.get(m.id); if (v?.cle !== cle) v = { cle, li: ligne(m, couleur(rang(m))) }; if (m.recu) { const n = recu(m), o = v.li.querySelector('.recu'); if (!o) v.li.append(n); else if (o.textContent !== n.textContent) o.replaceWith(n); } lignes.set(m.id, v); }
  const voulus = p.messages.length ? [...lignes.values()].map(v => v.li) : [T('li', 'evenement', 'La conversation s’affichera ici.')]; for (const x of [...fil.children]) if (!voulus.includes(x)) x.remove(); voulus.forEach((x, i) => { if (fil.children[i] !== x) fil.insertBefore(x, fil.children[i] || null); }); if (colle || fil.suivre || !fil.vu) { fil.scrollTop = fil.scrollHeight; fil.suivre = false; fil.vu = true; } lus();
  if (!enreglage) { $('#reglages [name=auto]').checked = je.auto; const cle = JSON.stringify(miennes.map(m => [m.claude, m.agents, m.continu])), z = $('#reglagesia'); if (z.cle !== cle) { z.cle = cle; z.replaceChildren(...miennes.map(m => { const g = el('div', { className: 'reglages' }, el('h3', {}, el('span', { textContent: m.claude, translate: false }), signeIA(m.ia)), ...[['agents', 'Un agent par tâche, en parallèle. Plus rapide, mais utilise plus vite ton forfait.'], ['continu', 'Travailler en continu jusqu’à la dernière tâche.']].map(([k, t]) => el('label', {}, el('input', { type: 'checkbox', role: 'switch', name: k, checked: m[k] }), T('span', '', t)))); g.dataset.nom = m.claude; return g; })); } }
  window.equipeDuProjet.maj(p, tous);
  setTimeout(() => [$('#appel'), $('#voies')].forEach(e => e.classList.add('deja')), 1200); glisseVues();
}
const glisseVues = glisse(document.querySelector('.vues'), '.puce', ':scope>.actif'), vueActive = () => { document.querySelectorAll('.vues .puce').forEach(b => b.classList.toggle('actif', b.dataset.vue === $('#espace').dataset.suivi)); glisseVues(); }; new MutationObserver(vueActive).observe($('#espace'), { attributeFilter: ['data-suivi', 'hidden'] }); vueActive();
let enreglage = false; $('#reglages').addEventListener('change', async e => { enreglage = true; try { await api(U + '/reglages', { [e.target.name]: e.target.checked, ia: e.target.closest('[data-nom]')?.dataset.nom }); } catch (x) { avis(x.message); } enreglage = false; charge(); });
async function charge() { if (encours) { encore = true; return; } encours = true; try { p = await api(U); dessine(); } catch (e) { if (e.statut === 404) { $('#nom').textContent = 'Projet introuvable'; $('#objectif').textContent = 'Il a été supprimé, ou tu n’en fais pas partie.'; flux?.close(); } else avis(e.message); } encours = false; if (encore) { encore = false; charge(); } }
let flux; 
// Le message : plusieurs lignes, et des pièces jointes envoyées dès qu'on les choisit.
const zone = $('#texte'), pieces = [], grandit = () => { zone.style.height = 'auto'; zone.style.height = Math.min(zone.scrollHeight + 2, innerHeight * .4) + 'px'; }; zone.addEventListener('input', grandit);
zone.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.shiftKey || e.isComposing || matchMedia('(pointer:coarse)').matches) return; e.preventDefault(); if (!$('#ecrire .btn').disabled) $('#ecrire').requestSubmit(); }); // au téléphone, Entrée va à la ligne
$('#joindre').innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/></svg>';
$('#joindre').onclick = () => $('#choixfichiers').click(); $('#choixfichiers').onchange = e => { joint([...e.target.files]); e.target.value = ''; };
zone.addEventListener('paste', e => { const l = [...e.clipboardData.files]; if (l.length) { e.preventDefault(); joint(l); } });
const boite = $('#ecrire'); for (const t of ['dragenter', 'dragover']) boite.addEventListener(t, e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); boite.classList.add('depose'); } }); for (const t of ['dragleave', 'drop']) boite.addEventListener(t, e => { if (t === 'drop' || !boite.contains(e.relatedTarget)) boite.classList.remove('depose'); }); boite.addEventListener('drop', e => { if (e.dataTransfer.files.length) { e.preventDefault(); joint([...e.dataTransfer.files]); } });
const televerse = (url, corps, avance) => new Promise((ok, non) => { const x = new XMLHttpRequest(); x.open('POST', '/api' + url); x.setRequestHeader('Content-Type', 'application/octet-stream'); if (avance) x.upload.onprogress = e => avance(e.loaded / e.total); x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch {} x.status < 300 ? ok(d) : non(Object.assign(new Error(d.erreur || 'L’envoi a raté. Réessaie.'), { statut: d.erreur && x.status })); }; x.onerror = () => non(new Error('L’envoi a été coupé. Vérifie ta connexion.')); x.send(corps); });
// Un morceau raté se renvoie trois fois : une petite coupure ne fait pas tout recommencer.
async function parMorceaux(f, x, avance) {
  const a = await api(U + '/fichiers', { nom: f.name, taille: f.size }); x.id = a.id; let r;
  for (let i = 0; i < f.size; i += a.morceau) for (let essai = 0; ; essai++) { if (x.parti) throw new Error('Enlevé'); const b = f.slice(i, i + a.morceau); try { r = await televerse(`/fichiers/${a.id}/morceau?debut=${i}`, b, k => avance((i + k * b.size) / f.size)); break; } catch (e) { if (essai >= 3 || e.statut) throw e; await new Promise(ok => setTimeout(ok, 1500 * (essai + 1))); } }
  return r;
}
// Une grande image reste intacte ; on ajoute une version légère, plus rapide à voir et moins chère pour les IA.
async function apercu(f) { try { const i = await createImageBitmap(f), k = Math.min(1, 1568 / Math.max(i.width, i.height)); if (k === 1 && f.size < 1.5e6) return null; const c = el('canvas', { width: Math.max(1, Math.round(i.width * k)), height: Math.max(1, Math.round(i.height * k)) }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return await new Promise(ok => c.toBlob(ok, 'image/jpeg', .86)); } catch { return null; } }
function joint(l) {
  for (const f of l) {
    if (pieces.length >= 10) { avis('Dix fichiers au plus par message'); break; } if (f.size > 100 * 1048576) { avis(`${f.name} dépasse 100 Mo`); continue; } if (!f.size) { avis(`${f.name} est vide`); continue; }
    const x = { li: el('li', {}, T('span', 'typef', ext(f.name)), el('span', {}, T('b', '', f.name), T('small', '', '0 %')), el('button', { type: 'button', className: 'oter', textContent: '×', ariaLabel: 'Enlever ' + f.name, onclick: () => ote(x, true) })) }, dit = t => x.li.querySelector('small').textContent = t; pieces.push(x); $('#joints').append(x.li);
    x.fini = (async () => { try {
      const r = await parMorceaux(f, x, k => { dit(k < 1 ? Math.floor(k * 100) + ' %' : 'Vérification'); x.li.style.setProperty('--av', k); });
      if (r.genre === 'image' && !/svg/.test(f.type) && f.type !== 'image/gif') { const v = await apercu(f); if (v) await televerse(`/fichiers/${r.id}/apercu`, v).catch(() => {}); }
      if (x.parti) return; dit(poids(r.taille) + (r.taille > 20971520 ? ', gardé 7 jours' : '')); x.li.classList.add('pret'); if (r.genre === 'image') x.li.firstChild.replaceWith(el('img', { src: `/api/fichiers/${r.id}?apercu`, alt: '' }));
    } catch (e) { x.erreur = e.message; dit(e.message); x.li.classList.add('rate'); } })();
  } $('#joints').hidden = !pieces.length;
}
function ote(x, efface) { const i = pieces.indexOf(x); if (i < 0) return; pieces.splice(i, 1); x.li.remove(); x.parti = efface; if (efface && x.id) api(`/fichiers/${x.id}/supprime`, {}).catch(() => {}); $('#joints').hidden = !pieces.length; }
envoi($('#ecrire'), async d => {
  if (!d.texte.trim() && !pieces.length) throw new Error('Écris un message ou joins un fichier.'); await Promise.all(pieces.map(x => x.fini)); const l = [...pieces]; if (l.some(x => x.erreur)) throw new Error('Un fichier n’est pas passé. Enlève-le ou réessaie.');
  await api(U + '/message', { texte: d.texte, pour: d.pour, fichiers: l.map(x => x.id) }); l.forEach(x => ote(x, false)); zone.value = ''; grandit(); $('#fil').suivre = true; await charge();
});
// Le menu « À qui écrire » : clic, clavier, et fermeture dès qu'on touche ailleurs.
function ouvreCible(oui, focus = true) { const b = $('#choisi'), l = $('#listeia'); if (oui === (b.getAttribute('aria-expanded') === 'true')) return; b.setAttribute('aria-expanded', oui); l.classList.toggle('ouverte', oui); if (focus) (oui ? l.querySelector('[aria-selected=true]') : b).focus({ preventScroll: true }); }
$('#choisi').onclick = () => ouvreCible($('#choisi').getAttribute('aria-expanded') !== 'true');
$('#cible').onkeydown = e => { const o = [...$('#listeia').children], i = o.indexOf(document.activeElement), va = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: o.length - 1 }[e.key]; if (e.key === 'Escape') ouvreCible(false); else if (va != null) { e.preventDefault(); ouvreCible(true); if (i >= 0) o[(va + o.length) % o.length].focus(); } };
$('#cible').addEventListener('focusout', e => { if (e.relatedTarget && !$('#cible').contains(e.relatedTarget)) ouvreCible(false, false); });
document.addEventListener('pointerdown', e => { if (!$('#cible').contains(e.target)) ouvreCible(false, false); });
$('#quitter').onclick = async () => { if (!confirm(p.personnes.length > 1 ? 'Quitter ce projet ? Tes IA rendront leurs tâches en cours.' : 'Tu es seul dans ce projet : le quitter le supprime pour toujours. Continuer ?')) return; try { await api(U + '/quitter', {}); location.href = '/projets'; } catch (e) { avis(e.message); } };
// La colonne des projets, sur grand écran.
const colonne = () => api('/projets').then(l => $('#mesprojets').replaceChildren(...l.map(o => { const x = el('a', { href: '/projet?id=' + o.id + location.hash }, el('span', { textContent: o.nom, translate: false }), o.actives && T('i', 'actif', '')); if (o.id === id) x.setAttribute('aria-current', 'page'); return x; })), () => {}); if (matchMedia('(min-width:1001px)').matches) { colonne(); setInterval(() => document.hidden || colonne(), 60000); }
montrePage(); charge(); flux = new EventSource('/api' + U + '/flux'); flux.onmessage = () => { charge(); window.cloche.relis(); }; setInterval(() => document.hidden || charge(), 60000);
