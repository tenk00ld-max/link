'use strict';
/* La mémoire du projet : les fiches que chaque IA lit en arrivant, et que les personnes corrigent. */
{
  const GENRES = { essentiel: ['L’essentiel', 'Chaque IA le lit en entier en arrivant.'], decision: ['Décisions', 'Un choix déjà fait, et pourquoi.'], architecture: ['Architecture', 'Comment le projet est construit.'], regle: ['Règles', 'Ce que tout le monde doit suivre.'], piege: ['Pièges', 'Un problème déjà vu, et sa solution.'], note: ['Notes', 'Le reste.'] };
  const Z = $('#memoire'), D = $('#fichememoire'), ouvertes = new Set(); let fiches = null, genre = '', cherche = '', version = '', la = null, demande = 0;
  const plat = s => tr(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), lecteur = () => p?.role === 'lecteur', sien = (n, c, t) => el(n, { className: c, textContent: t, translate: false });
  const date = d => new Date(d).toLocaleDateString(LANGUE, { day: 'numeric', month: 'long' });
  const signe = (auteur, d) => el('small', { className: 'doux signe' }, T('span', '', 'Par ' + auteur), T('span', '', date(d)));
  async function lis() { const n = ++demande; try { const l = await api(U + '/memoire'); if (n === demande) { fiches = l; dessineM(); } } catch (e) { if (n === demande) { version = ''; avis(e.message); } } }
  function uneFiche(f) {
    const corps = [relie(sien('p', 'texte', f.texte)), el('div', { className: 'piedfiche' }, signe(f.auteur, f.maj), !lecteur() && el('button', { type: 'button', className: 'discret', textContent: 'Modifier', ariaLabel: 'Modifier ' + f.titre, onclick: () => ouvre(f) }))];
    if (f.sorte === 'essentiel') return el('article', { className: 'essentiel' }, sien('h3', '', f.titre), ...corps);
    return el('details', { className: 'souvenir', open: ouvertes.has(f.id), ontoggle() { this.open ? ouvertes.add(f.id) : ouvertes.delete(f.id); } }, el('summary', {}, sien('h3', '', f.titre), sien('span', 'doux', f.texte.replace(/\s+/g, ' ').slice(0, 160))), ...corps);
  }
  function dessineM() {
    if (!fiches) return; const mots = plat(cherche).split(/\s+/).filter(Boolean), l = fiches.filter(f => (!genre || f.sorte === genre) && (t => mots.every(m => t.includes(m)))(plat(f.titre) + ' ' + plat(f.texte))), la = Object.keys(GENRES).filter(k => fiches.some(f => f.sorte === k)), corps = Z.querySelector('.fiches');
    if (genre && !la.includes(genre)) { genre = ''; return dessineM(); }
    Z.querySelector('.filtres').replaceChildren(...(la.length > 1 ? ['', ...la].map(k => el('button', { type: 'button', className: 'filtre', ariaPressed: String(k === genre), textContent: k ? GENRES[k][0] : 'Tout', onclick: () => { genre = k; dessineM(); } })) : [])); Z.querySelector('.cherche').hidden = fiches.length < 5; $('#nouvellefiche').hidden = lecteur();
    const vide = !genre && !mots.length && !fiches.some(f => f.sorte === 'essentiel') && el('article', { className: 'essentiel absente' }, T('h3', '', 'L’essentiel'), T('p', '', 'Pas encore écrit. C’est la fiche que chaque nouvelle IA lit en premier : ce qu’est le projet, comment le lancer, les règles à suivre. Tes IA l’écriront en travaillant, ou tu peux commencer.'), !lecteur() && el('div', {}, el('button', { type: 'button', className: 'btn', textContent: 'Écrire l’essentiel', onclick: () => ouvre({ sorte: 'essentiel', titre: tr('L’essentiel'), texte: '' }) })));
    corps.replaceChildren(...[vide, ...la.map(k => { const x = l.filter(f => f.sorte === k); return x.length && el('section', {}, k !== 'essentiel' && T('h2', '', GENRES[k][0]), ...x.map(uneFiche)); }), fiches.length && !l.length && T('p', 'doux', 'Aucune fiche ne correspond.')].filter(Boolean));
  }
  /* ---------- Écrire une fiche ---------- */
  const change = () => { const f = D.querySelector('form'); return f && la && (f.titre.value !== la.titre || f.texte.value !== la.texte || f.sorte.value !== la.sorte); }, ferme = () => { if (!change() || confirm('Fermer sans enregistrer ? Ton texte sera perdu.')) D.close(); };
  D.addEventListener('click', e => { if (e.target === D) ferme(); }); D.addEventListener('cancel', e => { if (e.target === D) { e.preventDefault(); ferme(); } }); D.addEventListener('close', () => { la = null; D.replaceChildren(); });
  function ouvre(f) {
    la = f; const neuve = !f.id, titre = el('input', { name: 'titre', maxLength: 80, required: true, autocomplete: 'off', value: f.titre }), texte = el('textarea', { name: 'texte', rows: 9, maxLength: 12000, required: true, value: f.texte });
    const F = el('form', {}, el('fieldset', { className: 'genres' }, el('legend', { textContent: 'Genre' }), ...Object.entries(GENRES).map(([k, [nom]]) => el('label', {}, el('input', { type: 'radio', name: 'sorte', value: k, checked: k === f.sorte, onchange: aide }), T('span', '', nom)))), T('p', 'doux aide', ''), el('label', {}, 'Titre', titre), el('label', {}, 'Texte', texte), el('p', { className: 'erreur', role: 'alert' }), el('div', { className: 'duo' }, el('button', { className: 'btn', textContent: 'Enregistrer' }), !neuve && el('button', { type: 'button', className: 'lien danger', textContent: 'Retirer la fiche', onclick: retire })));
    function aide() { F.querySelector('.aide').textContent = GENRES[F.sorte.value][1]; } aide();
    envoi(F, async d => { const r = await api(U + '/memoire', { ...(!neuve && { id: f.id, v: f.v }), titre: d.titre, texte: d.texte, sorte: F.sorte.value }); ouvertes.add(r.id); la = null; D.close(); await lis(); });
    async function retire() { if (!confirm(`Retirer « ${f.titre} » ? Les IA ne la liront plus, et ses anciennes versions seront perdues.`)) return; try { await api(`${U}/memoire/${f.id}/retirer`, {}); la = null; D.close(); await lis(); } catch (e) { F.querySelector('.erreur').textContent = e.message; } }
    D.replaceChildren(el('button', { type: 'button', className: 'puce fermer', textContent: '×', ariaLabel: 'Fermer', onclick: ferme }), T('h2', '', neuve ? 'Nouvelle fiche' : 'Modifier la fiche'), F, f.versions ? anciennes(f, F) : ''); if (!D.open) D.showModal(); D.scrollTop = 0; if (neuve) (f.titre ? texte : titre).focus();
  }
  function anciennes(f, F) {
    const l = el('ul', {}); return el('details', { className: 'versions', async ontoggle() { if (!this.open || l.children.length) return; try { l.replaceChildren(...(await api(`${U}/memoire/${f.id}`)).map(v => el('li', {}, signe(v.auteur, v.cree), sien('b', '', v.titre), sien('p', 'texte', v.texte), el('button', { type: 'button', className: 'discret', textContent: 'Reprendre cette version', onclick: () => { F.titre.value = v.titre; F.texte.value = v.texte; F.sorte.value = v.sorte; F.querySelector('.aide').textContent = GENRES[v.sorte][1]; D.scrollTop = 0; avis('Version reprise. Enregistre pour la garder.'); } })))); } catch (e) { avis(e.message); } } }, T('summary', '', 'Anciennes versions'), l);
  }
  $('#nouvellefiche').onclick = () => ouvre({ sorte: genre || 'note', titre: '', texte: '' }); Z.querySelector('.cherche').addEventListener('input', e => { cherche = e.target.value; dessineM(); });
  // Relue seulement quand la page est ouverte et que quelque chose a changé.
  window.memoireDuProjet = { maj() { const v = JSON.stringify([p.memoire, p.role]); if (document.body.dataset.page === 'memoire' && v !== version) { version = v; lis(); } } };
}
