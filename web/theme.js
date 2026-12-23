'use strict';
/* Jour et nuit, comme MySleep. Chargé avant l'affichage : la page n'apparaît jamais dans la mauvaise couleur. */
{
  const R = document.documentElement, clair = matchMedia('(prefers-color-scheme: light)'), CLE = 'link-theme', lu = () => { try { return localStorage.getItem(CLE); } catch { return null; } };
  const pose = t => { R.dataset.theme = t; document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'jour' ? '#eef1fb' : '#000000'); document.querySelectorAll('.nuit').forEach(b => b.setAttribute('aria-checked', t === 'nuit')); };
  const voulu = () => ['jour', 'nuit'].includes(lu()) ? lu() : clair.matches ? 'jour' : 'nuit'; pose(voulu());
  addEventListener('DOMContentLoaded', () => pose(voulu())); clair.addEventListener('change', () => pose(voulu())); addEventListener('storage', e => e.key === CLE && pose(voulu()));
  function bascule() {
    const t = R.dataset.theme === 'jour' ? 'nuit' : 'jour'; try { localStorage.setItem(CLE, t); } catch {}
    const b = document.querySelector('.nuit'); if (!document.startViewTransition || matchMedia('(prefers-reduced-motion:reduce)').matches || !b) return pose(t);
    // La nouvelle lumière s'ouvre en cercle depuis l'interrupteur.
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; R.classList.add('change'); const v = document.startViewTransition(() => pose(t));
    v.ready.then(() => R.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {}); v.finished.finally(() => R.classList.remove('change'));
  }
  document.addEventListener('click', e => { if (e.target.closest?.('.nuit')) bascule(); }); addEventListener('keydown', e => { if (e.altKey && !e.ctrlKey && e.code === 'KeyT') { e.preventDefault(); bascule(); } });
}
