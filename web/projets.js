'use strict';
(async () => {
  const [moi, l, a] = await Promise.all([moiMeme, api('/projets'), api('/adresse')]);
  const u = a.mcp, mets = (id, t) => $('#' + id).textContent = typeof t === 'string' ? t : JSON.stringify(t, null, 2), serveur = d => ({ mcpServers: { link: d } }), vs = { name: 'link', type: 'http', url: u };
  document.querySelectorAll('[data-mcp]').forEach(e => e.textContent = u); mets('cmdcodex', `codex mcp add link --url ${u}`); mets('cmdclaude', `claude mcp add --transport http --scope user link ${u}`); mets('cmdgemini', `gemini mcp add --transport http --scope user link ${u}`); mets('cmdcode', `code --add-mcp '${JSON.stringify(vs)}'`);
  mets('jsoncursor', serveur({ url: u })); mets('jsonwindsurf', serveur({ serverUrl: u })); $('#versCursor').href = `cursor://anysphere.cursor-deeplink/mcp/install?name=link&config=${encodeURIComponent(btoa(JSON.stringify({ url: u })))}`; $('#versCode').href = 'vscode:mcp/install?' + encodeURIComponent(JSON.stringify(vs));
  $('#fairecle').onclick = () => occupe($('#fairecle'), async () => { const { cle } = await api('/cle', {}); mets('jsoncle', serveur({ type: 'http', [document.documentElement.dataset.ia === 'Windsurf' ? 'serverUrl' : 'url']: u, headers: { Authorization: 'Bearer ' + cle } })); $('#macle').hidden = false; }).catch(e => avis(e.message));
  // Pendant le branchement, la page attend l'IA et le dit dès qu'elle arrive.
  const signal = m => { const e = $('#attente'); e.hidden = false; e.classList.toggle('ok', m.branche); e.querySelector('span').textContent = m.branche ? `${m.claude} est branché. Tu peux commencer.` : `En attente de ${m.claude}…`; };
  signal(moi); if (!moi.branche) { const t = setInterval(async () => { if (document.hidden) return; try { const m = await api('/moi'); if (!m.branche) return; clearInterval(t); signal(m); choisirIA(m.ia); } catch {} }, 4000); }
  $('#liste').replaceChildren(...(l.length ? l.map(p => el('a', { href: '/projet?id=' + p.id }, el('h3', { textContent: p.nom }), el('span', { className: 'doux', textContent: p.autres.length ? 'avec ' : 'personne d’autre pour l’instant' }, ...p.autres.map(o => el('span', { className: 'membre', textContent: o.claude }, signeIA(o.ia)))), el('span', { className: 'doux', textContent: p.etat === 'plan' ? 'Plan à valider' : `${p.finies} ${p.finies > 1 ? 'tâches finies' : 'tâche finie'} sur ${p.taches}` }), el('progress', { className: 'barre', max: p.taches || 1, value: p.finies, ariaLabel: 'Avancement' }))) : [el('p', { className: 'doux', textContent: 'Aucun projet pour l’instant. Crée le premier ci-dessous, ou rejoins celui de ton partenaire avec son code.' })]));
})().catch(e => avis(e.message));
$('.choixia').addEventListener('change', async e => { try { if (!(await moiMeme).branche) await api('/ia', { ia: e.target.value }); } catch (x) { avis(x.message); } }); // déjà branché : c'est la connexion qui dit quelle IA est utilisée
const code = new URLSearchParams(location.search).get('code'); if (code) $('#rejoindre').code.value = code;
$('#essayer').onclick = () => occupe($('#essayer'), async () => location.href = '/projet?id=' + (await api('/projets/exemple', {})).id).catch(e => avis(e.message));
envoi($('#creer'), async d => location.href = '/projet?id=' + (await api('/projets', d)).id);
envoi($('#rejoindre'), async d => location.href = '/projet?id=' + (await api('/projets/rejoindre', d)).id);
