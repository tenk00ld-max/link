'use strict';
/* Le signe de chacun, et les textes qui suivent l'IA choisie.
   data-ia-nom : le mot « IA » devient le nom de l'IA choisie. data-pour : visible seulement pour cette IA.
   data-ia-moi, data-ia-lui : le signe de mon IA, et d'une autre pour l'exemple. .choixia : le sélecteur. */
{
  const R = document.documentElement, CLE = 'link-ia', IAS = ['Claude', 'ChatGPT', 'Codex', 'Cursor', 'Copilot', 'Gemini', 'Windsurf', 'Mistral', 'Grok', 'Perplexity', 'IA'], LONG = { IA: 'Autre' }, tous = s => document.querySelectorAll(s);
  const DESSINS = { Claude: '<path d="M12 3v18M3 12h18M5.600 5.600l12.800 12.800M18.400 5.600L5.600 18.400"/>', Codex: '<path d="M4 6l6 6-6 6M13 18.500h7.500"/>', ChatGPT: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>', Cursor: '<path d="M5 3l14 8-6 2-3 7z"/>', Copilot: '<path d="M3 12a5 5 0 0 1 9 0 5 5 0 0 1 9 0v3c-5 5-13 5-18 0z"/>', Gemini: '<path d="M12 3c0 6 3 9 9 9-6 0-9 3-9 9 0-6-3-9-9-9 6 0 9-3 9-9z"/>', Windsurf: '<path d="M3 9c3-4 6-4 9 0s6 4 9 0M3 16c3-4 6-4 9 0s6 4 9 0"/>', Mistral: '<path d="M4 19V5l8 8 8-8v14"/>', Grok: '<path d="M19 5L5 19M9 5a8 8 0 0 1 10 10"/>', Perplexity: '<path d="M12 3v18M5 8l7 6 7-6M5 20v-6l7-6 7 6v6"/>', IA: '<circle cx="12" cy="12" r="8"/>' };
  const remplit = (e, ia, court = true) => { e.dataset.ia = ia; e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${DESSINS[ia]}</svg>${court || ia !== 'IA' ? ia : LONG.IA}`; return e; };
  window.signeIA = ia => { const e = document.createElement('span'); e.className = 'ia'; return IAS.includes(ia) ? remplit(e, ia) : null; };
  const glisses = [];
  window.choisirIA = (ia, garde = true) => {
    if (!IAS.includes(ia)) return; if (garde) try { localStorage.setItem(CLE, ia); } catch {}
    R.dataset.ia = ia; tous('[data-pour]').forEach(e => e.hidden = e.dataset.pour !== ia); tous('[data-ia-nom]').forEach(e => e.textContent = ia); tous('[data-ia-moi]').forEach(e => { e.classList.add('ia'); remplit(e, ia); }); tous('[data-ia-lui]').forEach(e => { e.classList.add('ia'); remplit(e, IAS.find(x => x !== ia)); });
    tous('.choixia:not(.quelle) input').forEach(i => i.checked = i.value === ia); glisses.forEach(f => f());
  };
  tous('.ia[data-ia]').forEach(e => remplit(e, e.dataset.ia));
  tous('.choixia>div').forEach(d => d.innerHTML = IAS.map(ia => `<label><input type="radio" name="ia" value="${ia}" required><span class="ia"></span></label>`).join('')); tous('.choixia .ia').forEach((e, i) => remplit(e, IAS[i % IAS.length], false));
  tous('.choixia>div').forEach(d => glisses.push(window.glisse(d, 'label', 'label:has(:checked)')));
  document.addEventListener('change', e => { if (e.target.closest('.choixia:not(.quelle)')) window.choisirIA(e.target.value); });
  let lu; try { lu = localStorage.getItem(CLE); } catch {} window.choisirIA(new URLSearchParams(location.search).get('ia') || lu, false);
}
