'use strict';
const cv = $('#cadre'), x = cv.getContext('2d'), N = 512; cv.width = cv.height = N; let moi, im = null, cx = 0, cy = 0, zoom = 1, doigts = new Map(), ecart = 0;
const echelle = () => N / Math.min(im.width, im.height) * zoom;
function peint() {
  x.fillStyle = '#0b0d18'; x.fillRect(0, 0, N, N); if (!im) return; const e = echelle(), l = im.width * e, h = im.height * e;
  cx = Math.max(-(l - N) / 2, Math.min((l - N) / 2, cx)); cy = Math.max(-(h - N) / 2, Math.min((h - N) / 2, cy)); x.drawImage(im, (N - l) / 2 + cx, (N - h) / 2 + cy, l, h);
}
function change(z) { const v = zoom; zoom = Math.max(1, Math.min(4, z)); cx *= zoom / v; cy *= zoom / v; $('#zoom').value = zoom; peint(); }
async function ouvre(f) {
  if (!f) return; if (!f.type.startsWith('image/')) return avis('Choisis une image.'); let b; try { b = await createImageBitmap(f); } catch { return avis('Cette image ne peut pas être lue. Essaie avec une photo JPEG ou PNG.'); }
  im = b; cx = cy = 0; zoom = 1; $('#zoom').value = 1; peint(); $('#regle').hidden = false; $('#rond').hidden = true; cv.hidden = false;
}
const ferme = () => { im = null; $('#regle').hidden = true; cv.hidden = true; $('#rond').hidden = false; $('#fichier').value = ''; };
function montre() { $('#rond').replaceChildren(visage(moi)); $('#retire').hidden = !moi.photo; $('#choisir').textContent = moi.photo ? 'Changer la photo' : 'Ajouter une photo'; $('#pseudo').textContent = moi.pseudo; monVisage(moi); }
moiMeme.then(m => { moi = m; $('#nommer').claude.value = m.claude; montre(); }, e => avis(e.message));
$('#choisir').onclick = () => $('#fichier').click(); $('#fichier').onchange = e => ouvre(e.target.files[0]); $('#annule').onclick = ferme; $('#zoom').oninput = e => change(+e.target.value);
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); doigts.set(e.pointerId, [e.clientX, e.clientY]); ecart = 0; };
cv.onpointermove = e => { const p = doigts.get(e.pointerId); if (!p) return; const k = N / cv.offsetWidth / doigts.size; cx += (e.clientX - p[0]) * k; cy += (e.clientY - p[1]) * k; p[0] = e.clientX; p[1] = e.clientY; if (doigts.size === 2) { const [a, b] = [...doigts.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (ecart) change(zoom * l / ecart); ecart = l; } peint(); };
cv.onpointerup = cv.onpointercancel = e => { doigts.delete(e.pointerId); ecart = 0; };
cv.onkeydown = e => { const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]; if (d) { e.preventDefault(); cx += d[0]; cy += d[1]; peint(); } };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); ouvre(e.dataTransfer.files[0]); });
// La photo est recadrée et réduite ici : l'original, avec sa position et sa date, ne quitte jamais l'appareil.
$('#garde').onclick = () => occupe($('#garde'), async () => { const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(cv, 0, 0, 256, 256); moi.photo = (await api('/photo', { image: c.toDataURL('image/jpeg', .86).split(',')[1] })).photo; montre(); setTimeout(ferme, 500); }).catch(e => avis(e.message));
$('#retire').onclick = async () => { try { await api('/photo', { image: null }); moi.photo = null; montre(); } catch (e) { avis(e.message); } };
envoi($('#nommer'), async d => { moi.claude = (await api('/claude', d)).claude; montre(); avis(`Ton ${moi.ia} s’appelle ${moi.claude}`); });
$('.choixia').addEventListener('change', async e => { try { moi.ia = (await api('/ia', { ia: e.target.value })).ia; avis(`Link affiche maintenant ${moi.ia}`); } catch (x) { choisirIA(moi.ia); avis(x.message); } });
envoi($('#supprimer'), async d => { if (!confirm('Supprimer ton compte pour toujours ? Tu quitteras tous tes projets.')) return; await api('/compte/supprime', d); location.href = '/'; });
$('#debrancher').onclick = () => api('/debrancher', {}).then(() => avis('Toutes tes IA sont débranchées'), e => avis(e.message));
$('#sortir').onclick = () => api('/deconnexion', {}).then(() => location.href = '/', e => avis(e.message));
/* Emerald : la personne accepte sur le site d'Emerald, cette page attend sa réponse. */
let guette; const zone = $('#lienemerald'), rate = e => avis(e.message);
function emerald(d) {
  clearTimeout(guette); const avant = zone.etat; zone.etat = d.etat;
  if (d.etat === 'relie') { zone.replaceChildren(el('p', { className: 'relie', textContent: `Relié au compte de ${d.pseudo}.` }), el('button', { className: 'lien danger', textContent: 'Délier Emerald', onclick: () => confirm('Délier Emerald ? Les étoiles déjà rangées y restent.') && api('/emerald/delie', {}).then(emerald, rate) })); if (avant === 'attente') avis('Emerald est relié'); return; }
  if (d.etat === 'attente') {
    if (avant !== 'attente' || zone.code !== d.code) { zone.code = d.code; zone.replaceChildren(el('p', { textContent: 'Vérifie que ce code est bien affiché sur Emerald, puis accepte :' }), el('p', { className: 'code', textContent: d.code }), el('a', { className: 'btn', href: d.lien, target: '_blank', rel: 'noopener', textContent: 'Accepter sur Emerald' })); }
    guette = setTimeout(regarde, 3000); return;
  }
  const b = el('button', { className: 'btn', textContent: 'Relier Emerald', onclick: () => occupe(b, async () => emerald(await api('/emerald/relier', {}))).catch(rate) }); zone.replaceChildren(b); if (avant === 'attente') avis('La demande a expiré. Recommence.');
}
const regarde = () => document.hidden ? 0 : api('/emerald/verifie', {}).then(emerald, () => { guette = setTimeout(regarde, 8000); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && zone.etat === 'attente') { clearTimeout(guette); regarde(); } });
api('/emerald').then(emerald, () => {});
