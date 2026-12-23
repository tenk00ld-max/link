'use strict';
const $ = s => document.querySelector(s);
function el(nom, props = {}, ...enfants) { const e = document.createElement(nom); for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...enfants.filter(x => x)); return e; }
let fermer; function avis(t) { const a = $('#avis'); a.textContent = t; a.classList.add('vu'); clearTimeout(fermer); fermer = setTimeout(() => a.classList.remove('vu'), 3500); }
async function api(url, corps) {
  let r, d = {}; try { r = await fetch('/api' + url, corps && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }); d = await r.json(); } catch { throw new Error('Link ne répond pas. Vérifie ta connexion et réessaie.'); }
  if (r.status === 401) { location.href = '/connexion?retour=' + encodeURIComponent(location.pathname + location.search); return new Promise(() => {}); }
  if (!r.ok) throw Object.assign(new Error(d.erreur), { statut: r.status }); return d;
}
// Un formulaire : bouton bloqué pendant l'envoi, erreur affichée à sa place.
function envoi(f, action) { f.addEventListener('submit', async e => { e.preventDefault(); const b = f.querySelector('button:not([type=button])'), err = f.querySelector('.erreur'); b.disabled = true; err.textContent = ''; try { await action(Object.fromEntries(new FormData(f))); } catch (x) { err.textContent = x.message; } b.disabled = false; }); }
async function copie(t) { try { await navigator.clipboard.writeText(t); avis('Copié'); } catch { avis('Copie impossible : sélectionne le texte'); } }
document.addEventListener('click', e => { const b = e.target.closest('[data-copie]'); if (b) copie($('#' + b.dataset.copie).textContent); });
