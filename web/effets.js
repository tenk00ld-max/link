'use strict';
/* Les effets de nos sites (Emerald, MySleep) : boutons aimantés, reflet, lumière, bulle, onglet glissant, dévoilement. */
{
  const calme = matchMedia('(prefers-reduced-motion:reduce)').matches, scene = document.body.classList.contains('scene'), AIMANTS = '.btn,.puce,.lien,.entrer,.rond,.bascule,.profil,.bas-nav button';
  const cree = c => { const d = document.createElement('div'); d.className = c; d.setAttribute('aria-hidden', 'true'); document.body.append(d); return d; };
  /* ---------- Boutons aimantés : le bouton se penche, son texte un peu plus ---------- */
  let aimants = [], prevu = 0; const force = new WeakMap();
  const habille = () => { prevu = 0; const tous = [...document.querySelectorAll(AIMANTS)]; aimants = tous.filter(a => !a.closest('.vues')); for (const a of tous) if (!a.firstElementChild && a.textContent) { const s = document.createElement('span'); s.className = 'mag'; s.append(...a.childNodes); a.append(s); } };
  habille(); new MutationObserver(() => prevu ||= requestAnimationFrame(habille)).observe(document.body, { childList: true, subtree: true });
  function penche(a, x, y, marge, k) {
    const r = a.getBoundingClientRect(), f = force.get(a) || [0, 0]; if (!r.width || a.disabled) return false; const dx = x - (r.left - f[0] + r.width / 2), dy = y - (r.top - f[1] + r.height / 2);
    if (Math.abs(dx) > r.width / 2 + marge || Math.abs(dy) > r.height / 2 + marge) { lache(a); return false; }
    const mx = Math.max(-16, Math.min(16, dx * .16 * k)), my = Math.max(-12, Math.min(12, dy * .28 * k)); force.set(a, [mx, my]); a.classList.add('pres'); a.style.translate = `${mx}px ${my}px`; a.style.setProperty('--mx', mx * .6 + 'px'); a.style.setProperty('--my', my * .6 + 'px'); return true;
  }
  function lache(a) { if (!force.has(a)) return; force.delete(a); a.classList.remove('pres'); a.style.translate = ''; a.style.setProperty('--mx', '0px'); a.style.setProperty('--my', '0px'); }
  /* ---------- Lumière qui suit la souris, bleue à gauche, corail à droite ---------- */
  const lum = scene ? null : cree('lumiere'), bulle = cree('bulle'); let ev = null, dem = 0, cible = null, x = 0, y = 0, lx = 0, lt = 0, angle = 0, but = 0, raf = 0;
  const balance = () => { angle += (but - angle) * .18; but *= .88; const w = bulle.offsetWidth / 2 + 8, haut = y + 70 > innerHeight; bulle.style.transform = `translate(${Math.max(w, Math.min(innerWidth - w, x))}px,${haut ? y - 58 : y + 24}px) translateX(-50%) rotate(${angle}deg)`; raf = cible || Math.abs(angle) > .1 ? requestAnimationFrame(balance) : 0; };
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return; const t = e.target.closest?.('.zooms .puce,.rond,.profil,.nuit,#fermer,.bas-nav button') || null; if (t !== cible) { cible = t; if (t) bulle.textContent = t.getAttribute('aria-label'); bulle.classList.toggle('la', !!t); }
    const n = performance.now(), v = (e.clientX - lx) / Math.max(n - lt, 8); lx = x = e.clientX; lt = n; y = e.clientY; if (!calme) but = Math.max(-22, Math.min(22, but - v * 9)); raf ||= requestAnimationFrame(balance);
    ev = e; if (dem || calme) return; dem = requestAnimationFrame(() => { dem = 0; for (const a of aimants) penche(a, ev.clientX, ev.clientY, 22, 1); if (lum) { const k = ev.clientX / innerWidth; lum.classList.add('la'); lum.style.setProperty('--cx', ev.clientX + 'px'); lum.style.setProperty('--cy', ev.clientY + 'px'); lum.style.setProperty('--t', [47 + 208 * k, 85 + 5 * k, 255 - 195 * k].map(Math.round).join(' ')); } });
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { aimants.forEach(lache); lum?.classList.remove('la'); bulle.classList.remove('la'); cible = null; });
  addEventListener('scroll', () => { if (cible) { cible = null; bulle.classList.remove('la'); } }, { passive: true });
  /* ---------- Au doigt : le bouton suit le doigt tant qu'il appuie, puis revient comme un ressort ---------- */
  let tenu = null; addEventListener('pointerdown', e => {
    const a = e.target.closest?.(AIMANTS); if (!a || a.disabled || a.closest('.vues')) return; // dans le menu glissant, seul le blanc bouge
    const r = a.getBoundingClientRect(); a.style.setProperty('--px', e.clientX - r.left + 'px'); a.style.setProperty('--py', e.clientY - r.top + 'px'); a.classList.remove('appui'); void a.offsetWidth; a.classList.add('appui'); setTimeout(() => a.classList.remove('appui'), 700);
    if (e.pointerType !== 'mouse' && !calme) { tenu = a; penche(a, e.clientX, e.clientY, 60, 1.5); }
  }, { passive: true });
  addEventListener('touchmove', e => { if (tenu) penche(tenu, e.touches[0].clientX, e.touches[0].clientY, 60, 1.5) || (tenu = null); }, { passive: true });
  for (const n of ['pointerup', 'pointercancel', 'touchend', 'touchcancel']) addEventListener(n, e => { if (tenu && !(n === 'pointercancel')) { lache(tenu); tenu = null; } }, { passive: true });
  /* ---------- Onglet glissant : l'avant part en premier, l'arrière rattrape ---------- */
  window.glisse = (boite, quoi, actif) => {
    const g = document.createElement('i'); g.className = 'etirable'; g.setAttribute('aria-hidden', 'true'); boite.prepend(g); let avant = null;
    const vise = () => { const e = boite.querySelector(actif); boite.querySelectorAll(quoi).forEach(b => b.classList.toggle('sur', b === e)); if (!e?.offsetWidth) { g.classList.remove('la'); avant = null; return; } const l = e.offsetLeft; g.className = 'etirable la' + (avant === null || l === avant ? '' : l > avant ? ' droite' : ' gauche'); g.style.setProperty('--t', e.offsetTop + 'px'); g.style.setProperty('--h', e.offsetHeight + 'px'); g.style.setProperty('--l', l + 'px'); g.style.setProperty('--r', boite.clientWidth - l - e.offsetWidth + 'px'); avant = l; };
    new ResizeObserver(vise).observe(boite); document.fonts?.ready.then(vise); vise(); return vise;
  };
  /* ---------- Les blocs se dévoilent quand on arrive dessus ---------- */
  if (!calme && !scene && 'IntersectionObserver' in window) {
    const o = new IntersectionObserver(l => l.forEach(({ isIntersecting: i, target: t }) => { if (!i) return; o.unobserve(t); t.classList.remove('attend'); t.classList.add('devoile'); t.addEventListener('animationend', e => e.target === t && t.classList.remove('devoile')); }));
    document.querySelectorAll('.entete,.volet,.bas,.etroit:not(.profilpage),.profilpage>section,.deux section').forEach((e, i) => { e.style.setProperty('--d', Math.min(i, 5) * .07 + 's'); e.classList.add('attend'); o.observe(e); });
  }
}
