'use strict';
/* Claude, Codex ou ChatGPT : le signe de chacun, et les textes qui suivent l'IA choisie.
   data-ia-nom : le mot « IA » devient le nom de l'IA choisie. data-pour : visible seulement pour cette IA.
   data-ia-moi, data-ia-lui : le signe de mon IA, et d'une autre pour l'exemple. .choixia : le sélecteur. */
{
  const R = document.documentElement, CLE = 'link-ia', IAS = ['Claude', 'Codex', 'ChatGPT'], tous = s => document.querySelectorAll(s);
  const DESSINS = { Claude: '<path d="M12 3v18M3 12h18M5.600 5.600l12.800 12.800M18.400 5.600L5.600 18.400"/>', Codex: '<path d="M4 6l6 6-6 6M13 18.500h7.500"/>', ChatGPT: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>' };
  const remplit = (e, ia) => { e.dataset.ia = ia; e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${DESSINS[ia]}</svg>${ia}`; return e; };
  window.signeIA = ia => { const e = document.createElement('span'); e.className = 'ia'; return IAS.includes(ia) ? remplit(e, ia) : null; };
  const glisses = [];
  window.choisirIA = (ia, garde = true) => {
    if (!IAS.includes(ia)) return; if (garde) try { localStorage.setItem(CLE, ia); } catch {}
    R.dataset.ia = ia; tous('[data-ia-nom]').forEach(e => e.textContent = ia); tous('[data-ia-moi]').forEach(e => { e.classList.add('ia'); remplit(e, ia); }); tous('[data-ia-lui]').forEach(e => { e.classList.add('ia'); remplit(e, IAS.find(x => x !== ia)); });
    tous('.choixia input').forEach(i => i.checked = i.value === ia); glisses.forEach(f => f());
  };
  tous('.ia[data-ia]').forEach(e => remplit(e, e.dataset.ia));
  tous('.choixia>div').forEach(d => glisses.push(window.glisse(d, 'label', 'label:has(:checked)')));
  document.addEventListener('change', e => { if (e.target.closest('.choixia')) window.choisirIA(e.target.value); });
  let lu; try { lu = localStorage.getItem(CLE); } catch {} window.choisirIA(new URLSearchParams(location.search).get('ia') || lu, false);
}
