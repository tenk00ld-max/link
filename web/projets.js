'use strict';
(async () => {
  const [moi, l, a] = await Promise.all([api('/moi'), api('/projets'), api('/adresse')]);
  $('#nommer').claude.value = moi.claude; $('#mcp').textContent = a.mcp; $('#cmd').textContent = `claude mcp add --transport http --scope user link ${a.mcp}`;
  $('#etatclaude').textContent = moi.branche ? `${moi.claude} est branché à Link.` : `${moi.claude} n’est pas encore branché à Link.`;
  $('#liste').replaceChildren(...(l.length ? l.map(p => el('a', { href: '/projet?id=' + p.id }, el('h3', { textContent: p.nom }), el('span', { className: 'doux', textContent: p.autre ? 'avec ' + p.autre : 'en attente d’un partenaire' }), el('span', { className: 'doux', textContent: p.etat === 'plan' ? 'Plan à valider' : `${p.finies} ${p.finies > 1 ? 'tâches finies' : 'tâche finie'} sur ${p.taches}` }), el('progress', { className: 'barre', max: p.taches || 1, value: p.finies, ariaLabel: 'Avancement' }))) : [el('p', { className: 'doux', textContent: 'Aucun projet pour l’instant. Crée le premier ci-dessous, ou rejoins celui de ton partenaire avec son code.' })]));
})().catch(e => avis(e.message));
const code = new URLSearchParams(location.search).get('code'); if (code) $('#rejoindre').code.value = code;
envoi($('#creer'), async d => location.href = '/projet?id=' + (await api('/projets', d)).id);
envoi($('#rejoindre'), async d => location.href = '/projet?id=' + (await api('/projets/rejoindre', d)).id);
envoi($('#nommer'), async d => { const r = await api('/claude', d); avis(`Ton Claude s’appelle ${r.claude}`); });
envoi($('#supprimer'), async d => { if (!confirm('Supprimer ton compte pour toujours ? Tu quitteras tous tes projets.')) return; await api('/compte/supprime', d); location.href = '/'; });
$('#debrancher').onclick = () => api('/debrancher', {}).then(() => location.reload(), e => avis(e.message));
$('#sortir').onclick = () => api('/deconnexion', {}).then(() => location.href = '/', e => avis(e.message));
