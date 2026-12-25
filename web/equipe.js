'use strict';
/* L'équipe : les rôles, les droits de chaque IA, et l'historique du projet. */
{
  const ROLES = { responsable: ['Responsable', 'Gère l’équipe, les rôles et les droits des IA.'], equipier: ['Équipier', 'Travaille : tâches, plan, messages.'], lecteur: ['Lecteur', 'Voit tout, ne change rien. Son IA non plus.'] }, DROITS = { travail: 'Prendre des tâches', plan: 'Proposer et modifier des tâches', fichiers: 'Envoyer des fichiers', notes: 'Retenir des notes pour l’équipe' };
  const D = $('#gestion'); let p, tous, qui = null; D.addEventListener('click', e => { if (e.target === D) D.close(); }); D.addEventListener('close', () => qui = null);
  // En clair, sous le nom d'une IA : ce qu'elle ne peut pas faire.
  const limites = m => [m.interdits.length && 'Pas le droit de : ' + m.interdits.map(k => tr(DROITS[k]).toLowerCase()).join(', ') + '.', m.zones.length && 'Ses dossiers : ' + m.zones.join(', ') + '.'].filter(Boolean);
  function maj(q, l) {
    p = q; tous = l; const chef = p.role === 'responsable', z = $('#equipe'), cle = JSON.stringify([p.role, p.personnes, tous.map(m => [m.claude, m.ia, m.pseudo, m.interdits, m.zones])]); if (z.cle === cle) return; z.cle = cle;
    z.replaceChildren(...p.personnes.map(o => { const ias = tous.filter(m => m.pseudo === o.pseudo); return el('li', {}, visage({ ...o, claude: o.pseudo }), el('div', {}, el('b', {}, o.moi ? T('span', '', 'Toi') : el('span', { textContent: o.pseudo, translate: false }), T('small', 'role ' + o.role, ROLES[o.role][0])), el('span', { className: 'sesias' }, ...ias.map(m => el('span', { className: 'membre', textContent: m.claude, translate: false }, signeIA(m.ia)))), ...ias.filter(m => limites(m).length).map(m => T('small', 'doux', (ias.length > 1 ? m.claude + '. ' : '') + limites(m).join(' ')))), chef && el('button', { className: 'discret', textContent: 'Gérer', ariaLabel: 'Gérer ' + (o.moi ? 'mes IA' : o.pseudo), onclick: () => ouvre(o.pseudo) })); }));
    if (qui && !D.querySelector('form.change')) { if (p.personnes.some(o => o.pseudo === qui)) remplis(); else D.close(); }
  }
  const ouvre = pseudo => { qui = pseudo; remplis(); D.showModal(); D.scrollTop = 0; };
  function remplis() {
    const o = p.personnes.find(o => o.pseudo === qui), ias = tous.filter(m => m.pseudo === qui), protege = !o.moi && p.createur === o.pseudo, seul = o.role === 'responsable' && p.personnes.filter(x => x.role === 'responsable').length < 2;
    const role = protege || (o.moi && seul) ? T('p', 'doux', protege ? 'Cette personne a créé le projet : personne ne peut changer sa place.' : 'Tu es le seul responsable. Pour changer de rôle, nomme d’abord quelqu’un d’autre.') : el('fieldset', { className: 'roles' }, el('legend', { textContent: 'Son rôle' }), ...Object.entries(ROLES).map(([k, [nom, quoi]]) => el('label', {}, el('input', { type: 'radio', name: 'role', value: k, checked: o.role === k, onchange: () => { if (k === 'lecteur' && o.role !== 'lecteur' && ias.length && !confirm('Passer en lecteur ? Ses tâches en cours seront de nouveau à faire.')) return remplis(); agit('/role', { pseudo: qui, role: k }).then(() => qui && remplis()); } }), el('span', {}, T('b', '', nom), T('small', '', quoi)))));
    D.replaceChildren(el('button', { type: 'button', className: 'puce fermer', textContent: '×', ariaLabel: 'Fermer', onclick: () => D.close() }), el('h2', { textContent: o.moi ? tr('Toi') : o.pseudo, translate: false }), role, ...(o.role === 'lecteur' ? [] : protege ? [] : ias.map(droits)), !o.moi && !protege ? el('button', { type: 'button', className: 'lien danger', textContent: 'Retirer du projet', onclick: () => confirm(`Retirer ${o.pseudo} du projet ? Ses tâches en cours seront de nouveau libres, et les invitations seront fermées.`) && agit('/exclure', { pseudo: o.pseudo }).then(() => D.close()) }) : '');
  }
  function droits(m) {
    const f = el('form', { className: 'droits' }, el('h3', {}, el('span', { textContent: m.claude, translate: false }), signeIA(m.ia)), el('div', { className: 'reglages' }, ...Object.entries(DROITS).map(([k, t]) => el('label', {}, el('input', { type: 'checkbox', role: 'switch', name: k, checked: !m.interdits.includes(k) }), T('span', '', t)))),
      el('label', {}, 'Ses dossiers', el('small', { className: 'doux', textContent: 'Vide : tous. Sinon, séparés par des virgules : elle ne prendra que les tâches qui restent dedans.' }), el('input', { name: 'zones', autocomplete: 'off', placeholder: 'site, images', value: m.zones.join(', ') })), el('p', { className: 'erreur', role: 'alert' }), el('div', {}, el('button', { className: 'btn', textContent: 'Enregistrer' })));
    f.addEventListener('input', () => f.classList.add('change')); envoi(f, async d => { await api(U + '/droits', { ia: m.claude, interdits: Object.keys(DROITS).filter(k => !f[k].checked), zones: d.zones.split(',').map(s => s.trim()).filter(Boolean) }); f.classList.remove('change'); await charge(); }); return f;
  }
  /* ---------- L'historique ---------- */
  const H = $('#volethisto'), SORTES = [['', 'Tout'], ['taches', 'Tâches'], ['plan', 'Plan'], ['ia', 'IA'], ['equipe', 'Équipe'], ['memoire', 'Mémoire'], ['droits', 'Droits et refus']]; let lignes = [], sorte = '', acteur = '', encore = false, demande = 0;
  const chips = (nom, l, val, change) => el('div', { className: 'filtres', role: 'group', ariaLabel: nom }, ...l.map(([v, t, sien]) => el('button', { type: 'button', className: 'filtre', ariaPressed: String(v === val), textContent: t, translate: !sien, onclick: () => change(v) })));
  async function lis(suite) {
    const n = ++demande; try { const r = await api(`${U}/historique?${new URLSearchParams({ sorte, qui: acteur, ...(suite && lignes.length && { avant: lignes.at(-1).id }) })}`); if (n !== demande) return; lignes = suite ? [...lignes, ...r.lignes] : r.lignes; encore = r.encore; dessineH(); } catch (e) { avis(e.message); }
  }
  function dessineH() {
    const z = $('#histo'), jour = d => { d = new Date(d); const j = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return j ? j === 1 ? 'Hier' : d.toLocaleDateString(LANGUE, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Aujourd’hui'; }, noms = [...new Set([...p.personnes.map(o => o.pseudo), ...tous.map(m => m.claude)])], l = []; let der;
    for (const x of lignes) { const j = jour(x.cree); if (j !== der) l.push(T('li', 'jourh', der = j)); l.push(el('li', { className: 'h-' + (x.sorte || 'autre') + (/^Refusé/.test(x.texte) ? ' refus' : '') }, el('time', { dateTime: x.cree, textContent: new Date(x.cree).toLocaleTimeString(LANGUE, { hour: '2-digit', minute: '2-digit' }) }), relie(T('p', '', x.texte)))); }
    z.replaceChildren(chips('Quoi', SORTES, sorte, v => { sorte = v; lis(); }), chips('Qui', [['', 'Tout le monde'], ...noms.map(n => [n, n, true])], acteur, v => { acteur = v; lis(); }), l.length ? el('ul', { className: 'histo' }, ...l) : T('p', 'doux', 'Rien de tel dans l’historique.'), encore ? el('button', { type: 'button', className: 'lien', textContent: 'Plus ancien', onclick: () => lis(true) }) : T('p', 'doux', 'L’historique garde les 120 derniers jours.'));
  }
  H.addEventListener('toggle', () => H.open && lis()); let suivi = 0;
  window.equipeDuProjet = { maj(q, l) { maj(q, l); const d = p.messages.at(-1)?.id || 0; if (H.open && d !== suivi && lignes.length <= 60) lis(); suivi = d; } };
}
