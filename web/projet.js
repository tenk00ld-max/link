'use strict';
let branche = true; moiMeme.then(m => { branche = m.branche; if (p) dessine(); }, () => {});
const id = new URLSearchParams(location.search).get('id'), U = '/projets/' + encodeURIComponent(id); let p, encours = false, encore = false;
const T = (n, c, t) => el(n, { className: c, textContent: t });
const present = s => s == null ? 'Pas encore venu' : s < 600 ? 'Au travail' : `Absent depuis ${s < 5400 ? Math.round(s / 60) + ' min' : s < 172800 ? Math.round(s / 3600) + ' h' : Math.round(s / 86400) + ' jours'}`;
function carte(t) {
  const c = el('article', { className: 'tache' + (t.blocage ? ' bloquee' : '') }, T('h3', '', `${t.num}. ${t.titre}`), t.agent && T('p', 'doux', 'Agent ' + t.agent), t.etape && T('p', 'etape', t.etape), t.fichiers.length ? el('ul', { className: 'fichiers' }, ...t.fichiers.map(f => T('li', '', f === '*' ? 'Tout le projet' : f))) : null);
  if (t.pour && t.etat === 'libre') c.append(T('p', '', 'Prévue pour ' + t.pour)); if (t.depend.length && p.etat === 'plan') c.append(T('p', 'doux', 'Après ' + t.depend.map(n => 'n° ' + n).join(', ')));
  if (t.blocage && p.etat === 'travail') c.append(T('p', 'raison', 'Bloquée : ' + t.blocage));
  if (t.detail) c.append(el('details', { open: ouverts.has(t.num), ontoggle() { this.open ? ouverts.add(t.num) : ouverts.delete(t.num); } }, T('summary', '', 'Détail'), T('p', 'quoi', t.detail)));
  if (p.etat === 'plan') c.append(el('div', {}, el('button', { className: 'lien', textContent: 'Retirer du plan', onclick: () => agit('/retirer', { num: t.num }) })));
  return c;
}
// Une tâche du plan : une ligne, qu'on ouvre pour le reste.
function repliee(t) {
  const c = carte(t); c.querySelector('h3').remove(); const d = c.querySelector('details'); if (d) d.replaceWith(T('p', 'quoi', t.detail)); const qui = t.pour ? t.pour : 'libre';
  return el('details', { className: 'ligne', open: ouverts.has(t.num), ontoggle() { this.open ? ouverts.add(t.num) : ouverts.delete(t.num); } }, el('summary', {}, T('span', '', `${t.num}. ${t.titre}`), T('small', t.pourmoi ? 'bleu' : t.pour ? 'corail' : 'doux', qui)), c);
}
const ouverts = new Set(); let E = null, dernierPlan = '';
function fiche(t) {
  const f = $('#fiche'); f.hidden = !t; if (!t) return; f.querySelector('h3').textContent = `${t.num}. ${t.titre}`;
  f.querySelector('.etatfiche').textContent = t.etat === 'finie' ? `Finie par ${t.par || 'un ancien membre'}.` : t.etat === 'en_cours' ? `${t.par} y travaille${t.agent ? ' avec l’agent ' + t.agent : ''}${t.etape ? ' : ' + t.etape : ''}.` : p.etat === 'plan' ? (t.pour ? `Prévue pour ${t.pour}.` : 'Libre.') : t.blocage ? 'Bloquée : ' + t.blocage + '.' : `À prendre${t.pour ? ', prévue pour ' + t.pour : ''}.`;
  f.querySelector('.fichiersfiche').textContent = t.fichiers.map(x => x === '*' ? 'Tout le projet' : x).join(', '); f.querySelector('.detailfiche').textContent = t.resultat || t.detail;
}
import('/espace.js').then(m => { const b = $('#espace'); b.hidden = false; try { E = m.espace(b, { surChoix: fiche }); if (p) E.maj(p); } catch (e) { b.hidden = true; console.warn('Espace 3D indisponible', e); } }, () => {});
$('#espace').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !E) return; const d = b.dataset; if (d.vue) d.vue === 'tout' ? E.ensemble() : E.suis(+d.vue); else if (d.zoom) E.zoom(+d.zoom); else if (d.voisine) E.voisine(+d.voisine); else if (b.id === 'fermer') E.ensemble(); });
function agrandit(oui) { $('#espace').classList.toggle('plein', oui); document.body.classList.toggle('fige', oui); $('#agrandir').textContent = oui ? 'Fermer' : 'Explorer'; (oui ? $('#espace canvas') : $('#agrandir')).focus({ preventScroll: true }); }
$('#agrandir').onclick = () => { if ($('#espace').classList.contains('plein')) history.back(); else { history.pushState({ espace: 1 }, ''); agrandit(true); } }; // le bouton retour du téléphone referme l'espace
addEventListener('popstate', () => agrandit(!!history.state?.espace)); addEventListener('keydown', e => { if (e.key === 'Escape' && $('#espace').classList.contains('plein')) history.back(); });
$('#suite').onclick = () => { const o = $('#objectif').classList.toggle('court'); $('#suite').setAttribute('aria-expanded', !o); $('#suite').textContent = o ? 'Lire tout l’objectif' : 'Replier l’objectif'; };
async function agit(u, corps) { try { await occupe(document.activeElement?.closest('.btn'), () => api(U + u, corps)); await charge(); } catch (e) { avis(e.message); charge(); } }
function voie(cls, titre, sous, l, vide, m) { return el('section', { className: 'voie ' + cls }, el('header', {}, m && visage(m), el('div', {}, el('h2', { textContent: titre }, m && signeIA(m.ia)), T('p', '', sous))), ...(l.length ? l.map(carte) : [T('p', '', vide)])); }
const appel = (titre, texte, ...droite) => el('section', { className: 'appel' }, el('div', {}, T('h2', '', titre), T('p', 'doux', texte)), ...droite.filter(Boolean));
function invite() {
  const lien = `${location.origin}/projets?code=${p.invitation}`;
  return appel('Invite ton partenaire', 'Envoie-lui ce code. Il ne sert qu’une fois.', el('div', { className: 'copie' }, T('span', 'code', p.invitation), el('button', { className: 'btn', textContent: 'Copier le lien', onclick: () => copie(lien) })));
}
// Sous le message d'une personne : quelles IA l'ont vraiment reçu.
function recu(m) { const age = (Date.now() - new Date(m.cree)) / 1000, absents = p.membres.filter(o => !m.recu.includes(o.claude)), non = absents.map(o => o.vu != null && o.vu >= 60 && o.vu >= age ? `${o.claude} (dernier passage sur Link il y a ${o.vu < 5400 ? Math.round(o.vu / 60) + ' min' : Math.round(o.vu / 3600) + ' h'})` : o.claude); return T('small', 'recu' + (non.length ? '' : ' tous'), [m.recu.length && `Reçu par ${m.recu.join(' et ')}`, non.length && `Pas encore lu par ${non.join(' et ')}`].filter(Boolean).join('. ')); }
function dessine() {
  const moi = p.membres.find(m => m.moi), lui = p.membres.find(m => !m.moi), prises = f => p.taches.filter(t => t.etat === 'en_cours' && f(t)), libres = p.taches.filter(t => t.etat === 'libre'), finies = p.taches.filter(t => t.etat === 'finie');
  const pareils = lui && lui.ia === moi.ia, vos = !lui ? `Ton ${moi.ia}` : pareils ? `Vos ${moi.ia}` : `${moi.ia} et ${lui.ia}`, ces = !lui ? '' : pareils ? `vos ${moi.ia}` : `${moi.ia} et ${lui.ia}`, aux = !lui ? `à ton ${moi.ia}` : pareils ? `aux deux ${moi.ia}` : `à ${moi.ia} et ${lui.ia}`; $('#ecrire').texte.placeholder = $('#ecrire').texte.ariaLabel = 'Écrire ' + aux;
  document.title = p.nom + ' | Link'; $('#nom').textContent = p.nom; if ($('#objectif').textContent !== p.objectif) { $('#objectif').textContent = p.objectif; const o = $('#objectif'); $('#suite').hidden = o.classList.contains('court') && o.scrollHeight <= o.clientHeight + 4; } $('#depot').hidden = !p.depot; if (p.depot) { $('#depot').href = p.depot; $('#depot').textContent = p.depot.replace('https://', ''); }
  const toujours = () => el('button', { className: 'btn second', textContent: 'Toujours valider', onclick: () => agit('/reglages', { auto: true }) });
  const a = []; if (!lui) a.push(invite());
  if (p.etat === 'plan' && lui) {
    if (!p.taches.length) a.push(appel('Le plan est vide', `Dis à ${moi.claude} : « Ouvre Link et prépare le plan de ${p.nom} ». Les tâches apparaîtront ici.`));
    else if (moi.accord) a.push(appel(moi.auto ? 'Tu valides toujours le plan' : 'Tu as validé le plan', `Il manque l’accord de ${lui.pseudo}. Pour que tu puisses lancer le travail sans l’attendre, ${lui.pseudo} doit toucher « Toujours valider » sur sa page.${moi.auto ? '' : ' Si une tâche change, tu devras valider à nouveau.'}`, !moi.auto && toujours()));
    else a.push(appel('Le plan te convient ?', `${lui.auto ? `${lui.pseudo} valide toujours : ton accord suffit. ` : lui.accord ? lui.pseudo + ' l’a validé. ' : ''}Relis les tâches.${lui.accord ? ` Dès que tu valides, ${ces} avancent seuls.` : ` Dès que vous l’avez validé tous les deux, ${ces} avancent seuls.`}`, el('div', { className: 'duo' }, el('button', { className: 'btn second', textContent: 'Voir le plan', onclick: () => { $('#volet').open = true; $('#volet').scrollIntoView({ behavior: 'smooth' }); } }), toujours(), el('button', { className: 'btn', textContent: 'Valider le plan', onclick: () => agit('/accepter', { plan: p.plan }) }))));
  }
  if (p.etat === 'travail' && p.taches.length) a.push(appel(finies.length === p.taches.length ? 'Tout est fini' : `${finies.length} ${finies.length > 1 ? 'tâches finies' : 'tâche finie'} sur ${p.taches.length}`, '', el('progress', { className: 'barre', max: p.taches.length, value: finies.length, ariaLabel: 'Avancement' })));
  // Une IA ne travaille que dans une conversation ouverte : on dit comment le lancer.
  const dort = m => m.vu == null || m.vu >= 600, reste = !p.taches.length || p.taches.some(t => t.etat !== 'finie'), phrase = `Ouvre Link et travaille sur le projet « ${p.nom} » avec ${lui ? lui.claude : 'mon partenaire'}. Lis les messages et réponds-y.${moi.agents ? ' Lance un agent par tâche, en parallèle.' : ''}${moi.continu ? ' Continue sans t’arrêter jusqu’à ce que toutes les tâches du projet soient finies.' : ''}`;
  if (dort(moi) && !branche) a.unshift(appel(`${moi.claude} n’est pas encore branché`, `Ajoute Link à ${moi.ia} pour qu’il puisse voir ce projet et tes messages.`, el('a', { className: 'btn', href: '/projets#brancher', textContent: 'Brancher ' + moi.ia })));
  else if (dort(moi) && reste) a.unshift(appel(`${moi.claude} ne travaille pas en ce moment`, `Ouvre une conversation dans ${moi.ia} et envoie-lui : ${phrase}`, el('button', { className: 'btn', textContent: 'Copier la phrase', onclick: () => copie(phrase) })));
  const absents = [moi, lui].filter(m => m && dort(m)).map(m => m.claude); $('#ecoute').textContent = absents.length ? `${absents.join(' et ')} ${absents.length > 1 ? 'liront' : 'lira'} ton message à la prochaine ouverture de Link. Le site ne peut pas les lancer.`.replace('les lancer', absents.length > 1 ? 'les lancer' : 'le lancer') : `${vos} ${lui ? 'liront ton message pendant leur travail et peuvent' : 'lira ton message pendant son travail et peut'} te répondre ici.`;
  const cleAppel = p.plan + a.map(x => x.textContent).join(); if (cleAppel !== $('#appel').cle) { $('#appel').cle = cleAppel; $('#appel').replaceChildren(...a); }
  const cleVoies = JSON.stringify([prises(() => true), [moi, lui].map(m => m && [m.claude, m.pseudo, m.photo, m.ia, present(m.vu)])]); if (cleVoies !== $('#voies').cle) $('#voies').cle = cleVoies, $('#voies').replaceChildren(
    voie('moi', moi.claude, `Ton ${moi.ia}. ${present(moi.vu)}.`, prises(t => t.amoi), 'Aucune tâche en cours.', moi),
    voie('autre', lui ? lui.claude : 'Personne', lui ? `Le ${lui.ia} de ${lui.pseudo}. ${present(lui.vu)}.` : 'La place de l’IA de ton partenaire.', lui ? prises(t => !t.amoi) : [], lui ? 'Aucune tâche en cours.' : 'Il apparaîtra ici quand ton partenaire aura utilisé le code.', lui));
  const cle = JSON.stringify([libres, p.etat]); if (cle !== dernierPlan) { dernierPlan = cle; libres.sort((x, y) => p.etat === 'plan' ? x.num - y.num : !!x.blocage - !!y.blocage || x.num - y.num); $('#titreplan').textContent = p.etat === 'plan' ? 'Plan proposé' : 'À prendre'; $('#compteplan').textContent = libres.length > 1 ? `${libres.length} tâches` : libres.length ? '1 tâche' : 'Aucune tâche'; $('#plan').replaceChildren(...(libres.length ? libres.map(repliee) : [T('p', 'doux', p.etat === 'plan' ? `${vos} ${lui ? 'n’ont' : 'n’a'} pas encore proposé de tâches.` : 'Toutes les tâches sont prises ou finies.')])); }
  [moi, lui].forEach((m, i) => { const b = document.querySelector(`[data-vue="${i}"]`); b.hidden = !m; if (b.textContent !== (m?.claude || '')) b.textContent = m ? m.claude : ''; b.setAttribute('aria-label', m ? 'Suivre ' + m.claude : ''); }); $('#direct').textContent = p.messages.filter(m => m.genre === 'evenement').at(-1)?.texte || ''; E?.maj(p);
  $('#voletfini').hidden = !finies.length; $('#comptefini').textContent = finies.length > 1 ? `${finies.length} tâches` : '1 tâche';
  $('#voletnotes').hidden = !p.savoirs.length; $('#comptenotes').textContent = p.savoirs.length > 1 ? `${p.savoirs.length} notes` : '1 note'; $('#notes').replaceChildren(...p.savoirs.map(s => el('li', {}, T('h3', '', s.titre), T('p', 'doux', s.texte), T('p', 'doux', 'Par ' + s.auteur))));
  const fil = $('#fil'), enBas = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 60;
  fil.replaceChildren(...(p.messages.length ? p.messages.map(m => el('li', { className: m.genre === 'evenement' ? 'evenement' : m.moi ? 'moi' : 'lui' }, m.genre !== 'evenement' && el('b', { textContent: m.de }, m.ia && signeIA(m.ia)), T('p', '', m.texte), m.recu && recu(m))) : [T('li', 'evenement', 'La conversation s’affichera ici.')])); if (enBas) fil.scrollTop = fil.scrollHeight;
  $('#finies').replaceChildren(...(finies.length ? finies.map(t => el('li', {}, T('h3', '', `${t.num}. ${t.titre}`), T('p', 'doux', `${t.par || 'Un ancien membre'} : ${t.resultat}`))) : [T('li', 'doux', 'Rien de terminé pour l’instant.')]));
  for (const k of ['agents', 'continu', 'auto']) if (!enreglage) document.querySelector(`#reglages [name=${k}]`).checked = moi[k]; $('#reglages').hidden = !lui; $('#nomreglages').textContent = `Réglages de ${moi.claude}`;
  setTimeout(() => [$('#appel'), $('#voies')].forEach(e => e.classList.add('deja')), 1200); glisseVues();
  $('#bas').hidden = false;
}
const glisseVues = glisse(document.querySelector('.vues'), '.puce', ':scope>.actif'), vueActive = () => { document.querySelectorAll('.vues .puce').forEach(b => b.classList.toggle('actif', b.dataset.vue === $('#espace').dataset.suivi)); glisseVues(); }; new MutationObserver(vueActive).observe($('#espace'), { attributeFilter: ['data-suivi', 'hidden'] }); vueActive();
let enreglage = false; $('#reglages').addEventListener('change', async e => { enreglage = true; try { await api(U + '/reglages', { [e.target.name]: e.target.checked }); } catch (x) { avis(x.message); } enreglage = false; charge(); });
async function charge() { if (encours) { encore = true; return; } encours = true; try { p = await api(U); dessine(); } catch (e) { if (e.statut === 404) { $('#nom').textContent = 'Projet introuvable'; $('#objectif').textContent = 'Il a été supprimé, ou tu n’en fais pas partie.'; flux?.close(); } else avis(e.message); } encours = false; if (encore) { encore = false; charge(); } }
let flux; envoi($('#ecrire'), async d => { await api(U + '/message', d); $('#ecrire').reset(); await charge(); });
$('#quitter').onclick = async () => { if (!confirm(p.membres.length > 1 ? `Quitter ce projet ? Ton ${p.membres.find(m => m.moi).ia} rendra ses tâches en cours.` : 'Tu es seul dans ce projet : le quitter le supprime pour toujours. Continuer ?')) return; try { await api(U + '/quitter', {}); location.href = '/projets'; } catch (e) { avis(e.message); } };
charge(); flux = new EventSource('/api' + U + '/flux'); flux.onmessage = charge; setInterval(() => document.hidden || charge(), 60000);
