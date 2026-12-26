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
moiMeme.then(m => { moi = m; montre(); montreIAs(); }, e => avis(e.message));
$('#choisir').onclick = () => $('#fichier').click(); $('#fichier').onchange = e => ouvre(e.target.files[0]); $('#annule').onclick = ferme; $('#zoom').oninput = e => change(+e.target.value);
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); doigts.set(e.pointerId, [e.clientX, e.clientY]); ecart = 0; };
cv.onpointermove = e => { const p = doigts.get(e.pointerId); if (!p) return; const k = N / cv.offsetWidth / doigts.size; cx += (e.clientX - p[0]) * k; cy += (e.clientY - p[1]) * k; p[0] = e.clientX; p[1] = e.clientY; if (doigts.size === 2) { const [a, b] = [...doigts.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (ecart) change(zoom * l / ecart); ecart = l; } peint(); };
cv.onpointerup = cv.onpointercancel = e => { doigts.delete(e.pointerId); ecart = 0; };
cv.onkeydown = e => { const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]; if (d) { e.preventDefault(); cx += d[0]; cy += d[1]; peint(); } };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); ouvre(e.dataTransfer.files[0]); });
// La photo est recadrée et réduite ici : l'original, avec sa position et sa date, ne quitte jamais l'appareil.
$('#garde').onclick = () => occupe($('#garde'), async () => { const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(cv, 0, 0, 256, 256); moi.photo = (await api('/photo', { image: c.toDataURL('image/jpeg', .86).split(',')[1] })).photo; montre(); setTimeout(ferme, 500); }).catch(e => avis(e.message));
$('#retire').onclick = async () => { try { await api('/photo', { image: null }); moi.photo = null; montre(); } catch (e) { avis(e.message); } };
const depuis = s => s < 3600 ? `vue il y a ${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `vue il y a ${Math.round(s / 3600)} h` : s < 172800 ? 'vue hier' : `vue il y a ${Math.round(s / 86400)} jours`;
const relis = async () => { const m = await api('/moi'); Object.assign(moi, m); montre(); montreIAs(); };
function montreIAs() {
  $('#mesias').replaceChildren(...moi.ias.map(i => {
    const f = el('form', {}, el('label', {}, 'Nom', el('input', { name: 'claude', required: true, maxLength: 20, autocomplete: 'off', value: i.nom })), el('p', { className: 'erreur', role: 'alert' }), el('div', { className: 'duo' }, el('button', { className: 'btn', textContent: 'Renommer' }), el('button', { type: 'button', className: 'lien', textContent: 'Changer son look', onclick: async () => (await import('/garderobe.js')).ouvre(i, moi.ias.indexOf(i), () => { avis('Nouvelle tenue enregistrée'); relis(); }) }), i.branche && el('button', { type: 'button', className: 'lien', textContent: 'Débrancher', onclick: () => confirm(`Débrancher ${i.nom} ? Ses tâches en cours seront de nouveau libres.`) && api(`/ias/${i.id}/debrancher`, {}).then(relis).then(() => avis(`${i.nom} est débranchée`), e => avis(e.message)) }), moi.ias.length > 1 && el('button', { type: 'button', className: 'lien danger', textContent: 'Supprimer', onclick: () => confirm(`Supprimer ${i.nom} ? Elle quittera tous tes projets.`) && api(`/ias/${i.id}/supprime`, {}).then(relis, e => avis(e.message)) })));
    envoi(f, async d => { const x = await api('/ias/' + i.id, { nom: d.claude }); await relis(); avis(`Elle s’appelle maintenant ${x.nom}`); });
    return el('li', {}, el('header', {}, el('b', { textContent: i.nom, translate: false }), signeIA(i.ia)), el('p', { className: 'doux', textContent: (i.branche ? i.vu == null ? 'Branchée' : `Branchée, ${depuis(i.vu)}` : 'Pas branchée') + '. ' + (i.projets > 1 ? `Dans ${i.projets} projets.` : i.projets ? 'Dans 1 projet.' : 'Dans aucun projet.') }), i.modele && el('p', { className: 'doux', textContent: `Modèle annoncé : ${i.modele}` }), el('details', {}, el('summary', { textContent: 'Modifier' }), f));
  }));
}
envoi($('#supprimer'), async d => { if (!confirm('Supprimer ton compte pour toujours ? Tu quitteras tous tes projets.')) return; await api('/compte/supprime', d); location.href = '/'; });
$('#debrancher').onclick = () => api('/debrancher', {}).then(() => { avis('Toutes tes IA sont débranchées'); relis(); }, e => avis(e.message));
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

pagine($('#mesias')); vues($('.page'), 'profil');
