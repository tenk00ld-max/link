const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], panneaux = $$('.panneau'), liens = $$('[data-va]'); let etape = 0, S = null, nom = 'Nova', repos = 0;
/* ---------- Le son : coupé au départ ---------- */
let son = null; const note = (f, d = .5, v = .08, type = 'sine') => { if (!son) return; const t = son.currentTime, o = son.createOscillator(), g = son.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(son.destination); o.start(t); o.stop(t + d); };
const tinte = f => { note(f, 1.4, .07); note(f * 2.76, .7, .025); note(f * 5.4, .3, .012); };
$('#son').onclick = () => { if (son) { son.close(); son = null; } else { try { son = new AudioContext(); tinte(440); } catch {} } $('#son').setAttribute('aria-pressed', !!son); $('#son').title = son ? 'Couper le son' : 'Activer le son'; };
/* ---------- Aller d'une étape à l'autre ---------- */
function va(n, focus) {
  n = Math.max(0, Math.min(panneaux.length - 1, n)); etape = n; document.body.dataset.etape = n;
  panneaux.forEach((p, i) => { p.classList.toggle('la', i === n); p.inert = i !== n; }); liens.forEach(a => { const ici = +a.dataset.va === n; a.classList.toggle('ici', ici); a.closest('nav') && (ici ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')); });
  $$('.point').forEach(e => e.hidden = !S || n !== 0); $$('.nom').forEach(e => e.hidden = !S || n === 0 || n === 5); $('#moins').disabled = !n; $('#plus').disabled = n === panneaux.length - 1; glisse();
  S?.etape(n); S?.agents(n === 4 ? +$('#nb').value : 1); eclaire(); try { history.replaceState(null, '', n ? '#' + panneaux[n].id : location.pathname); } catch {} if (focus) panneaux[n].querySelector('h1,h2').focus({ preventScroll: true });
}
function glisse() { const a = $('header nav .ici'), g = $('header .glisseur'); if (a?.offsetWidth) { g.style.width = a.offsetWidth + 'px'; g.style.transform = `translateX(${a.offsetLeft}px)`; } }
addEventListener('resize', glisse); document.fonts.ready.then(glisse);
document.addEventListener('click', e => { const a = e.target.closest('[data-va]'); if (!a) return; e.preventDefault(); va(+a.dataset.va, e.detail === 0); note(330 + 60 * etape, .25, .04); });
$('#moins').onclick = () => va(etape - 1); $('#plus').onclick = () => va(etape + 1);
addEventListener('wheel', e => { const p = panneaux[etape]; if (e.ctrlKey || Math.abs(e.deltaY) < 12 || (p.contains(e.target) && p.scrollHeight > p.clientHeight + 4)) return; const t = Date.now(); if (t < repos) return; repos = t + 900; va(etape + Math.sign(e.deltaY)); }, { passive: true });
addEventListener('keydown', e => { if (e.target.closest('input') || e.altKey || e.ctrlKey || e.metaKey) return; const d = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); va(etape + d); } });
/* ---------- Claude : le nom ---------- */
const nomme = () => { $$('[data-nova]').forEach(e => e.textContent = nom); const ia = document.documentElement.dataset.ia; $$('a[href^="/connexion?nouveau"]').forEach(a => a.href = '/connexion?nouveau=1' + (ia ? '&ia=' + ia : '') + (nom === 'Nova' ? '' : '&claude=' + encodeURIComponent(nom))); };
document.addEventListener('change', e => { if (e.target.closest('.choixia')) { nomme(); S?.onde(0); note(620, .4, .05); } });
$('#nom').oninput = e => { nom = e.target.value.trim() || 'Nova'; nomme(); S?.onde(0); note(500 + Math.random() * 200, .15, .03); };
/* ---------- Fichiers : le jeu des réservations ---------- */
const DEPART = 'Fais glisser un fichier vers un anneau.', dit = (t, c = '') => { const e = $('#dit'); e.textContent = t; e.className = 'dit ' + c; }; let tourDan = 0;
const libres = () => S.fichiers.filter(f => !f.a);
function boutons() { if (!S) return; $('#jeu').replaceChildren(...S.fichiers.map(f => { const b = document.createElement('button'); b.textContent = f.nom; b.className = f.a < 0 ? 'bleu' : f.a > 0 ? 'corail' : ''; b.setAttribute('aria-label', `${f.nom}, ${f.a < 0 ? 'réservé par ' + nom : f.a > 0 ? 'réservé par Dan' : 'libre'}`); b.onclick = () => { const i = S.fichiers.indexOf(f); reserve(f, -1); $('#jeu').children[i].focus(); }; return b; })); $('#encore').hidden = libres().length === S.fichiers.length; }
function reserve(f, zone) {
  if (!zone) return dit(f.a ? `${f.nom} reste chez ${f.a < 0 ? nom : 'Dan'}.` : DEPART);
  if (f.a) { if (f.a !== zone) { S.secoue(f); note(110, .3, .1, 'triangle'); dit(`Refusé. ${f.a > 0 ? 'Dan' : nom} travaille déjà sur ${f.nom}.`, 'non'); } else dit(`${f.nom} est déjà réservé par ${f.a < 0 ? nom : 'Dan'}.`); return; }
  S.donne(f, zone); tinte(zone < 0 ? 523 : 392); dit(`${f.nom} est réservé par ${zone < 0 ? nom : 'Dan'}. ${libres().length ? '' : 'Tout avance en même temps, sans conflit.'}`, zone < 0 ? 'bleu' : 'corail'); boutons();
  if (zone < 0) { clearTimeout(tourDan); tourDan = setTimeout(() => { const l = libres(); if (!l.length || etape !== 2) return; const g = l[Math.random() * l.length | 0]; S.donne(g, 1); tinte(392); dit(`Dan réserve ${g.nom}. Essaie de le lui prendre.`, 'corail'); boutons(); }, 1300); }
}
$('#encore').onclick = () => { clearTimeout(tourDan); S.remets(); dit(DEPART); boutons(); };
/* ---------- Plan : deux accords ---------- */
const accords = [false, false];
function eclaire() { if (!S) return; if (etape !== 3) return S.lum(1, 1, .85); const [a, b] = accords; S.lum(a ? 1 : .1, b ? 1 : .1, a && b ? .72 : 1.28); }
$$('[data-accord]').forEach(b => b.onclick = () => { const i = +b.dataset.accord; accords[i] = !accords[i]; b.setAttribute('aria-pressed', accords[i]); const n = accords.filter(Boolean).length; $('#accord').textContent = ['Rien ne commence encore.', 'Il manque un accord. Vos IA attendent.', 'Plan validé. Vos IA avancent seules.'][n]; eclaire(); if (accords[i]) { S?.onde(i); tinte(i ? 392 : 523); } if (n === 2) setTimeout(() => { S?.onde(0); S?.onde(1); tinte(659); }, 350); });
/* ---------- Agents ---------- */
const TACHES = ['Boss', 'Musique', 'Menu', 'Niveau 2', 'Tests', 'Textes'];
function agents() { const n = +$('#nb').value; S?.agents(etape === 4 ? n : 1); $('#nbdit').textContent = n > 1 ? `${n} agents` : '1 agent'; $('#taches').replaceChildren(...TACHES.map((t, i) => { const l = document.createElement('li'); l.textContent = t; l.className = i < n ? 'bleu' : ''; return l; })); }
$('#nb').oninput = () => { agents(); note(300 + 70 * $('#nb').value, .3, .05); };
/* ---------- Départ ---------- */
nomme(); agents(); va(Math.max(0, panneaux.findIndex(p => '#' + p.id === location.hash))); document.body.classList.add('pret');
try { // la page marche déjà ; le décor s'ajoute quand il est chargé
  const { scene } = await import('./scene.js'); S = scene($('#scene'), { surAnneau(c) { tinte(c < 0 ? 523 : 392); if (!etape) va(1); }, surFichier: reserve, surGlisse: d => va(etape + d), surTension() { tinte(784); note(98, .4, .1, 'triangle'); } });
  $$('[data-suis]').forEach(e => S.suis(e, e.dataset.suis)); boutons();
} catch (e) { console.warn('Décor 3D indisponible', e); S = null; document.documentElement.classList.add('sans3d'); }
va(etape); document.body.classList.add('decor');
