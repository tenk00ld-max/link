'use strict';
/* Les langues du site. Le code est écrit en français ; langues.txt donne les traductions, et le même moteur
   traduit les pages ici et les textes dynamiques dans le navigateur. Ajouter une langue : une colonne de plus, et son nom dans LANGUES. */
const fs = require('fs'), path = require('path'), { Router } = require('express');
const LANGUES = { fr: 'Français', en: 'English', es: 'Español' }, CODES = Object.keys(LANGUES), web = path.join(__dirname, '../web');
const LIGNES = fs.readFileSync(path.join(__dirname, 'langues.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.split('|'));

// Envoyé tel quel au navigateur : il ne doit rien utiliser d'autre que ses arguments.
function moteur(lignes) {
  const exact = new Map(), dedans = new Map(), motifs = []; const lisse = t => t.replace(/[\u00a0\u202f]/g, ' ');
  for (let [de, vers] of lignes) { const cache = de[0] === '~'; if (cache) de = de.slice(1); if (!/\{\d\}/.test(de)) { dedans.set(de, vers); if (!cache) exact.set(de, vers); continue; } motifs.push({ ferme: de.endsWith('.'), cache, vers, poids: de.replace(/\{\d\}/g, '').length, r: new RegExp('^' + de.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '([^]+?)') + '$') }); }
  motifs.sort((a, b) => b.poids - a.poids);
  const cherche = (t, dans, n, fermes) => {
    const e = (dans ? dedans : exact).get(t); if (e !== undefined) return e; if (n > 4) return null;
    for (const m of motifs) { if ((m.cache && !dans) || (fermes && !m.ferme)) continue; const x = m.r.exec(t); if (x) return m.vers.replace(/\{(\d)\}/g, (_, i) => cherche(x[+i + 1], true, n + 1) ?? x[+i + 1]); } return null;
  };
  const phrase = t => { const x = cherche(t, false, 0, t.endsWith('.')); if (x !== null) return x; if (t.endsWith('.')) { const y = cherche(t.slice(0, -1), false, 0); if (y !== null) return y + '.'; } return t; };
  return brut => {
    if (typeof brut !== 'string' || !/[A-Za-zÀ-ÿ$]/.test(brut)) return brut; const [, a, coeur, z] = /^(\s*)([^]*?)(\s*)$/.exec(brut), t = lisse(coeur), e = exact.get(t); if (e !== undefined) return a + e + z;
    const l = t.split(/(?<=[.!?]) (?=[A-ZÀ-Ý])/), f = l.map(phrase); return f.every((x, i) => x === l[i]) ? brut : a + f.join(' ') + z;
  };
}
const TR = Object.fromEntries(CODES.map((c, i) => [c, i ? moteur(LIGNES.map(l => [l[0], l[i]])) : t => t]));
// Dans le navigateur : traduit ce qui s'ajoute à la page, sauf ce que des personnes ont écrit (translate="no").
function page(tr) {
  window.tr = tr; const ATTR = ['aria-label', 'title', 'placeholder'], non = window.confirm.bind(window); window.confirm = t => non(tr(t));
  const texte = n => { const v = tr(n.data); if (v !== n.data) n.data = v; }, elem = e => { for (const a of ATTR) { const v = e.getAttribute(a); if (v) { const w = tr(v); if (w !== v) e.setAttribute(a, w); } } };
  const passe = n => { if (n.nodeType === 3) return n.parentElement?.closest('[translate=no],script,style,textarea') ? 0 : texte(n); if (n.nodeType !== 1 || n.closest('[translate=no]')) return; elem(n); for (const e of n.children.length || n.firstChild ? n.childNodes : []) passe(e); };
  new MutationObserver(l => { for (const m of l) m.type === 'attributes' ? m.target.closest('[translate=no]') || elem(m.target) : m.addedNodes.forEach(passe); }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ATTR });
}
function langueDe(req) {
  const c = req.query?.lang || /(?:^|;\s*)langue=(\w\w)/.exec(req.headers.cookie || '')?.[1]; if (CODES.includes(c)) return c;
  const voulu = String(req.headers['accept-language'] || '').split(',').map(x => { const [l, q] = x.trim().split(';q='); return [l.slice(0, 2).toLowerCase(), +(q ?? 1)]; }).sort((a, b) => b[1] - a[1]).find(([l]) => CODES.includes(l)); return voulu ? voulu[0] : 'en';
}
const net = t => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'), sur = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
function traduis(html, l) {
  const tr = TR[l], t = v => { const n = net(v), x = tr(n); return x === n ? v : sur(x); };
  return html.replace('<html lang="fr">', `<html lang="${l}">`).replace(/(<svg[^]*?<\/svg>|<script[^]*?<\/script>|<!--[^]*?-->)|>([^<>]+)(?=<)/g, (m, garde, v) => garde ? garde : '>' + t(v)).replace(/\b(aria-label|placeholder|title|content)="([^"]+)"/g, (_, a, v) => `${a}="${t(v)}"`);
}
const r = Router(), pages = new Map();
for (const f of fs.readdirSync(web).filter(f => f.endsWith('.html'))) { const h = fs.readFileSync(path.join(web, f), 'utf8'); for (const l of CODES) pages.set(f.slice(0, -5) + l, traduis(h.replace('<script src="/theme.js"></script>', `<script src="/langue.js?lang=${l}"></script><script src="/theme.js"></script>`).replace('</head>', CODES.map(c => `<link rel="alternate" hreflang="${c}" href="/${f === 'index.html' ? '' : f.slice(0, -5)}?lang=${c}">`).join('') + '</head>'), l)); }
const SCRIPT = Object.fromEntries(CODES.map((c, i) => [c, `'use strict';window.LANGUE=${JSON.stringify(c)};` + (i ? `(${page})((${moteur})(${JSON.stringify(LIGNES.map(l => [l[0], l[i]]))}));` : 'window.tr=t=>t;')]));
r.get('/langue.js', (req, res) => res.set('Cache-Control', 'no-cache').type('js').send(SCRIPT[langueDe(req)]));
r.get(/^\/([a-z0-9]*)(\.html)?$/, (req, res, next) => {
  const l = langueDe(req), p = pages.get((req.params[0] || 'index') + l); if (!p) return next();
  if (CODES.includes(req.query.lang)) res.append('Set-Cookie', `langue=${l}; Path=/; SameSite=Lax; Max-Age=31536000`);
  res.set({ 'Cache-Control': 'no-cache', Vary: 'Accept-Language, Cookie', 'Content-Language': l }).type('html').send(p);
});
module.exports = { routes: r, langueDe, TR, LANGUES, LIGNES, introuvable: req => pages.get('404' + langueDe(req)) };
