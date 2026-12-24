'use strict';
(async () => {
  const [moi, l, a] = await Promise.all([moiMeme, api('/projets'), api('/adresse')]);
  $('#mcp').textContent = a.mcp; $('#cmdcodex').textContent = `codex mcp add link --url ${a.mcp}`; $('#cmd').textContent = `claude mcp add --transport http --scope user link ${a.mcp}`;
  $('#etatclaude').textContent = moi.branche ? `${moi.claude} est branché à Link, avec ${moi.ia}.` : `${moi.claude} n’est pas encore branché à Link.`;
  $('#liste').replaceChildren(...(l.length ? l.map(p => el('a', { href: '/projet?id=' + p.id }, el('h3', { textContent: p.nom }), el('span', { className: 'doux', textContent: p.autres.length ? 'avec ' : 'personne d’autre pour l’instant' }, ...p.autres.map(o => el('span', { className: 'membre', textContent: o.claude }, signeIA(o.ia)))), el('span', { className: 'doux', textContent: p.etat === 'plan' ? 'Plan à valider' : `${p.finies} ${p.finies > 1 ? 'tâches finies' : 'tâche finie'} sur ${p.taches}` }), el('progress', { className: 'barre', max: p.taches || 1, value: p.finies, ariaLabel: 'Avancement' }))) : [el('p', { className: 'doux', textContent: 'Aucun projet pour l’instant. Crée le premier ci-dessous, ou rejoins celui de ton partenaire avec son code.' })]));
})().catch(e => avis(e.message));
$('.choixia').addEventListener('change', async e => { try { if (!(await moiMeme).branche) await api('/ia', { ia: e.target.value }); } catch (x) { avis(x.message); } }); // déjà branché : c'est la connexion qui dit quelle IA est utilisée
const code = new URLSearchParams(location.search).get('code'); if (code) $('#rejoindre').code.value = code;
envoi($('#creer'), async d => location.href = '/projet?id=' + (await api('/projets', d)).id);
envoi($('#rejoindre'), async d => location.href = '/projet?id=' + (await api('/projets/rejoindre', d)).id);
