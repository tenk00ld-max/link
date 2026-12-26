'use strict';
const $ = s => document.querySelector(s);
function el(nom, props = {}, ...enfants) { const e = document.createElement(nom); for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...enfants.filter(x => x)); return e; }
let fermer; function avis(t) { const a = $('#avis'); a.textContent = t; a.classList.add('vu'); clearTimeout(fermer); fermer = setTimeout(() => a.classList.remove('vu'), 3500); }
async function api(url, corps) {
  let r, d = {}; try { r = await fetch('/api' + url, corps && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }); d = await r.json(); } catch { throw new Error('Link ne répond pas. Vérifie ta connexion et réessaie.'); }
  if (r.status === 401) { location.href = '/connexion?retour=' + encodeURIComponent(location.pathname + location.search); return new Promise(() => {}); }
  if (!r.ok) throw Object.assign(new Error(d.erreur), { statut: r.status, champ: d.champ }); return d;
}
// Le bouton charge, puis montre une coche, ou se secoue si ça rate.
async function occupe(b, f) { if (!b) return f(); b.classList.remove('secoue'); const t = setTimeout(() => b.classList.add('charge'), 120); try { const r = await f(); b.classList.add('fait'); setTimeout(() => b.classList.remove('fait'), 1100); return r; } catch (e) { b.classList.add('secoue'); throw e; } finally { clearTimeout(t); b.classList.remove('charge'); } }
// Le visage d'une personne : sa photo, ou l'initiale de son Claude.
const visage = m => m.photo ? el('img', { className: 'visage', src: '/api/photo/' + m.photo, alt: '', width: 256, height: 256 }) : el('span', { className: 'visage', textContent: [...m.claude][0].toUpperCase(), ariaHidden: 'true' });
const monVisage = m => $('#profil')?.replaceChildren(visage(m)), moiMeme = /^\/(projets?|profil)(\.html)?$/.test(location.pathname) ? api('/moi') : null; moiMeme?.then(m => { monVisage(m); choisirIA(m.ia); }, () => {});
// Un formulaire : bouton bloqué pendant l'envoi, erreur affichée à sa place.
function envoi(f, action) { f.addEventListener('submit', async e => { e.preventDefault(); const b = f.querySelector('button:not([type=button])'), err = f.querySelector('.erreur'); b.disabled = true; err.textContent = ''; f.querySelectorAll('[aria-invalid]').forEach(c => c.removeAttribute('aria-invalid')); try { await occupe(b, () => action(Object.fromEntries(new FormData(f)))); } catch (x) { err.textContent = x.message; const c = x.champ && f.elements[x.champ]; if (c?.focus) { c.setAttribute('aria-invalid', 'true'); c.focus(); } } b.disabled = false; }); }
// À quelle IA donner cette connexion ? Une de celles du même genre, une jamais branchée, ou une nouvelle.
function quelleIA(zone, ias, ia) {
  const l = ias.filter(i => i.ia === ia || (!i.branche && i.vu == null)), neuve = el('input', { name: 'nouveaunom', maxLength: 20, autocomplete: 'off', placeholder: 'Son nom, facultatif' }), nom = el('label', { className: 'nouveaunom' }, 'Nom', neuve), choix = [...l.map(i => ({ v: i.id, t: i.nom })), ...(ias.length < 10 ? [{ v: 'neuve', t: 'Une nouvelle IA' }] : [])], pris = (l.find(i => i.ia === ia) || l[0])?.id || 'neuve', groupe = 'qui' + zone.id;
  const f = el('fieldset', { className: 'choixia quelle' }, el('legend', { textContent: 'C’est pour quelle IA ?' }), el('div', {}, ...choix.map(c => el('label', {}, el('input', { type: 'radio', name: groupe, value: c.v, checked: c.v === pris }), el('span', { className: 'ia', textContent: c.t, translate: c.v === 'neuve' }))))), val = () => f.querySelector(':checked')?.value, voit = () => nom.hidden = val() !== 'neuve';
  f.addEventListener('change', e => { e.stopPropagation(); voit(); }); zone.replaceChildren(f, nom); voit(); return () => ({ qui: val(), nom: val() === 'neuve' && neuve.value.trim() || undefined });
}
async function copie(t) { try { await navigator.clipboard.writeText(tr(t)); avis('Copié'); } catch { avis('Copie impossible : sélectionne le texte'); } }
document.addEventListener('click', e => { const b = e.target.closest('[data-copie]'); if (b) copie($('#' + b.dataset.copie).textContent); });

// Un ciel discret derrière les pages : des étoiles qui scintillent et suivent un peu le défilement.
if (!document.body.classList.contains('scene')) {
  const c = el('canvas', { id: 'ciel', ariaHidden: 'true' }), x = c.getContext('2d'), calme = matchMedia('(prefers-reduced-motion:reduce)').matches; document.body.prepend(c); let W, H, l = [], f = null, suite = 3, der = 0;
  const taille = () => { const d = Math.min(devicePixelRatio || 1, 2); if (W === innerWidth && Math.abs(H - innerHeight) < 120) return; W = innerWidth; H = innerHeight; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); l = Array.from({ length: Math.min(190, W * H / 5200) }, () => ({ x: Math.random() * W, y: Math.random() * H, p: Math.random() ** 3, h: Math.random() * 9, c: Math.random() * 3 | 0 })); };
  const peint = ms => { if (!calme) requestAnimationFrame(peint); if (document.hidden || ms - der < 32) return; const dt = Math.min(.1, (ms - der) / 1000), t = ms / 1000; der = ms; x.clearRect(0, 0, W, H); const jour = document.documentElement.dataset.theme === 'jour', C = jour ? ['60,80,170', '47,85,255', '255,90,60'] : ['255,255,255', '150,172,255', '255,170,150'];
    for (const e of l) { const y = (((e.y - scrollY * (.04 + e.p * .16)) % H) + H) % H; x.fillStyle = `rgba(${C[e.c]},${(.18 + .6 * e.p) * (.65 + .35 * Math.sin(t * (.5 + e.p) + e.h))})`; x.beginPath(); x.arc((e.x + t * (1 + e.p * 3)) % W, y, .5 + e.p * 1.1, 0, 7); x.fill(); }
    if (!f && t > suite) f = { x: Math.random() * W * .8, y: Math.random() * H * .4, a: 0 }; if (f) { f.a += dt / .9; const u = f.a * 330, g = x.createLinearGradient(f.x + u, f.y + u * .45, f.x + u - 120, f.y + u * .45 - 54); g.addColorStop(0, `rgba(${C[0]},${.8 * Math.sin(Math.min(1, f.a) * Math.PI)})`); g.addColorStop(1, 'transparent'); x.strokeStyle = g; x.lineWidth = 1.5; x.beginPath(); x.moveTo(f.x + u, f.y + u * .45); x.lineTo(f.x + u - 120, f.y + u * .45 - 54); x.stroke(); if (f.a >= 1) { f = null; suite = t + 6 + Math.random() * 10; } } };
  taille(); addEventListener('resize', () => { taille(); if (calme) { der = 0; peint(99); } }); if (calme) { peint(99); new MutationObserver(() => { der = 0; peint(99); }).observe(document.documentElement, { attributeFilter: ['data-theme'] }); } else requestAnimationFrame(peint);
}

/* ---------- Tout tient à l'écran : des sous-onglets, et des listes qui tournent comme des pages ---------- */
// Les vues d'une page (« .vue », avec data-vue et data-titre) deviennent des onglets. La dernière ouverte reste, sur cet appareil.
function vues(page, nom, change) {
  const l = [...page.children].filter(e => e.dataset.vue), cle = 'link-vue-' + nom, nav = el('nav', { className: 'sous', role: 'tablist' }), noms = l.map(e => e.dataset.vue); let la = null; page.prepend(nav);
  const va = (v, garde) => { if (!noms.includes(v) || v === la) return; la = v; for (const e of l) e.hidden = e.dataset.vue !== v; for (const b of nav.children) { const oui = b.dataset.v === v; b.setAttribute('aria-selected', oui); b.tabIndex = oui ? 0 : -1; if (oui) nav.scrollTo({ left: b.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2, behavior: garde ? 'smooth' : 'auto' }); } if (garde) try { localStorage.setItem(cle, v); } catch {} change?.(v, garde); };
  nav.append(...l.map(e => { e.setAttribute('role', 'tabpanel'); const b = el('button', { type: 'button', role: 'tab', textContent: e.dataset.titre, onclick: () => va(e.dataset.vue, true) }); b.dataset.v = e.dataset.vue; return b; }));
  nav.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { va(noms[(noms.indexOf(la) + d + noms.length) % noms.length], true); nav.querySelector('[aria-selected=true]').focus(); } };
  let garde = null; try { garde = localStorage.getItem(cle); } catch {} va(noms.includes(garde) ? garde : noms[0]); return { va, get la() { return la; } };
}
// Une liste trop longue se coupe en pages : on montre ce qui tient, et « Suite » tourne la page.
const debuts = {};
function pagine(z, items = () => [...z.children], { cle = z.id || z.className, dedans = 0, apres } = {}) {
  const dit = el('span', { className: 'doux', role: 'status' }), avant = el('button', { type: 'button', textContent: 'Retour', onclick: () => { pile().pop(); range(); } }), suite = el('button', { type: 'button', textContent: 'Suite', onclick: () => { pile().push(fin); range(); } }), nav = el('nav', { className: 'suite', hidden: true, ariaLabel: 'Pages de la liste' }, avant, dit, suite); let fin = 0; const pile = () => debuts[cle] ||= [0]; dedans ? z.append(nav) : z.after(nav);
  function range() {
    if (!z.offsetWidth || !z.clientHeight) return; const l = items(), bas = e => e.offsetTop + e.offsetHeight, haut = () => z.clientHeight - (dedans && !nav.hidden ? dedans : 0) + 2; z.classList.remove('deborde'); for (const e of l) e.classList.remove('horspage'); nav.hidden = true; z.scrollTop = 0; fin = l.length;
    if (l.length && l.some(e => bas(e) > haut())) {
      nav.hidden = false; const p = pile(); while (p.length > 1 && p.at(-1) >= l.length) p.pop(); const d = p.at(-1); l.slice(0, d).forEach(e => e.classList.add('horspage')); let i = l.findIndex((e, i) => i >= d && bas(e) > haut()); if (i < 0) i = l.length; else if (i - 1 > d && l[i - 1].tagName === 'H2') i--; if (i === d) { i = d + 1; z.classList.add('deborde'); } l.slice(i).forEach(e => e.classList.add('horspage')); fin = i;
      nav.hidden = !d && i >= l.length; dit.textContent = `${d + 1} à ${i} sur ${l.length}`; avant.disabled = !d; suite.disabled = i >= l.length;
    } else debuts[cle] = [0]; apres?.();
  }
  let prevu = 0; const bientot = () => { cancelAnimationFrame(prevu); prevu = requestAnimationFrame(range); }; new ResizeObserver(bientot).observe(z); if (!dedans) { new MutationObserver(bientot).observe(z, { childList: true, subtree: true }); z.addEventListener('toggle', bientot, true); } document.fonts?.ready.then(bientot); return range;
}
