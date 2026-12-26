'use strict';
/* La cloche : ce qui s'est passé pour toi, dans tous tes projets, et les notifications de cet appareil. */
{
  const T = (n, c, t) => el(n, { className: c, textContent: t }), brut = (n, c, t) => el(n, { className: c, textContent: t, translate: false }), ICI = new URLSearchParams(location.search).get('id'), GENRES = [['message', 'On m’écrit, ou une IA me répond'], ['plan', 'Un plan attend ma validation'], ['sommeil', 'Une de mes IA s’arrête'], ['fini', 'Toutes les tâches sont finies'], ['essais', 'Les tests échouent sur GitHub'], ['equipe', 'Quelqu’un arrive, ou mon rôle change']];
  const b = el('button', { type: 'button', className: 'cloche', ariaLabel: 'Notifications', ariaExpanded: 'false' }); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10a6 6 0 0 1 12 0c0 6 2.500 7 2.500 7h-17S6 16 6 10M10 20.500a2.300 2.300 0 0 0 4 0"/></svg>';
  const z = el('section', { className: 'alertes', hidden: true, ariaLabel: 'Notifications' }), profil = $('#profil'); profil ? profil.before(b) : $('.haut .outils').append(b); document.body.append(z); let d = { liste: [], neuves: 0, muets: [] }, appareil = 'non';
  const age = c => { const s = (Date.now() - new Date(c)) / 1000; return s < 60 ? 'à l’instant' : s < 3600 ? `il y a ${Math.round(s / 60)} min` : s < 86400 ? `il y a ${Math.round(s / 3600)} h` : s < 172800 ? 'hier' : `il y a ${Math.round(s / 86400)} jours`; };
  const regarde = a => !document.hidden && a.projet === ICI && location.hash.split('/')[0] === '#' + a.page;
  async function relis() {
    try { d = await api('/alertes'); } catch { return; } const vues = d.liste.filter(a => !a.vue && regarde(a)); // ce que la page montre déjà ne sonne pas
    if (vues.length) { for (const g of new Set(vues.map(a => a.genre))) api('/alertes/vues', { projet: ICI, genre: g }).catch(() => {}); vues.forEach(a => a.vue = true); d.neuves = Math.max(0, d.neuves - vues.length); } pastille(); if (!z.hidden) montre();
  }
  function pastille() { let n = b.querySelector('b'); if (!d.neuves) n?.remove(); else { if (!n) { b.append(n = el('b')); b.classList.remove('sonne'); void b.offsetWidth; b.classList.add('sonne'); } n.textContent = d.neuves > 9 ? '9+' : d.neuves; } b.ariaLabel = tr(d.neuves > 1 ? `${d.neuves} nouvelles notifications` : d.neuves ? '1 nouvelle notification' : 'Notifications'); }
  function montre() {
    const ouverts = !!z.querySelector('details')?.open;
    z.replaceChildren(T('h2', '', 'Notifications'), d.liste.length ? el('ul', {}, ...d.liste.map(a => el('li', { className: a.vue ? '' : 'neuve' }, el('a', { href: `/projet?id=${a.projet}#${a.page}`, onclick: () => ferme() }, brut('small', '', a.nom), T('b', '', a.texte), a.extrait && brut('span', '', a.extrait), T('small', 'doux', age(a.cree)))))) : T('p', 'doux', 'Rien pour l’instant. Tu verras ici les messages, les plans à valider et les IA qui s’arrêtent.'),
      surAppareil(), el('details', { open: ouverts }, T('summary', '', 'Choisir ce qui me prévient'), el('div', { className: 'reglages' }, ...GENRES.map(([g, t]) => el('label', {}, el('input', { type: 'checkbox', role: 'switch', checked: !d.muets.includes(g), onchange: async e => { try { await api('/alertes/reglages', { genre: g, oui: e.target.checked }); d.muets = d.muets.filter(m => m !== g).concat(e.target.checked ? [] : g); } catch (x) { e.target.checked = !e.target.checked; avis(x.message); } } }), T('span', '', t))))));
  }
  const ouvre = async () => { z.hidden = false; b.ariaExpanded = 'true'; await etatAppareil(); montre(); if (d.neuves) { api('/alertes/vues', {}).catch(() => {}); d.neuves = 0; pastille(); } }, ferme = () => { if (z.hidden) return; z.hidden = true; b.ariaExpanded = 'false'; d.liste.forEach(a => a.vue = true); };
  b.onclick = () => z.hidden ? ouvre() : ferme(); document.addEventListener('pointerdown', e => { if (!z.contains(e.target) && !b.contains(e.target)) ferme(); }); document.addEventListener('keydown', e => { if (e.key === 'Escape' && !z.hidden) { ferme(); b.focus(); } });
  /* ---------- Cet appareil ---------- */
  const possible = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, iphone = /iPhone|iPad/.test(navigator.userAgent), octets = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const abo = async () => (await navigator.serviceWorker.getRegistration('/sw.js'))?.pushManager.getSubscription(), donne = s => { const { endpoint, keys } = s.toJSON(); return api('/alertes/appareil', { endpoint, keys }); };
  async function etatAppareil() { try { appareil = !possible ? 'impossible' : Notification.permission === 'denied' ? 'bloque' : Notification.permission === 'granted' && await abo() ? 'oui' : 'non'; } catch { appareil = 'impossible'; } }
  async function active() {
    if (await Notification.requestPermission() !== 'granted') { await etatAppareil(); montre(); return; } await navigator.serviceWorker.register('/sw.js'); const r = await navigator.serviceWorker.ready, { cle } = await api('/alertes/cle');
    await (await r.pushManager.getSubscription())?.unsubscribe(); await donne(await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) })); await etatAppareil(); montre(); avis('Cet appareil te préviendra');
  }
  async function coupe() { const s = await abo(); if (s) { await api('/alertes/appareil/retire', { endpoint: s.endpoint }); await s.unsubscribe(); } await etatAppareil(); montre(); avis('Cet appareil ne sonnera plus'); }
  function surAppareil() {
    if (appareil === 'impossible') return T('p', 'doux', iphone ? 'Sur iPhone, ajoute d’abord Link à l’écran d’accueil : bouton Partager, puis « Sur l’écran d’accueil ». Ouvre-le de là pour activer les notifications.' : 'Ce navigateur ne sait pas recevoir de notifications.');
    if (appareil === 'bloque') return T('p', 'doux', 'Les notifications de Link sont bloquées dans ton navigateur. Autorise-les dans les réglages du site.');
    const oui = appareil === 'oui', c = el('button', { type: 'button', className: oui ? 'lien' : 'btn', textContent: oui ? 'Ne plus prévenir cet appareil' : 'Me prévenir sur cet appareil', onclick: () => occupe(c, oui ? coupe : active).catch(e => avis(e.name === 'AbortError' ? 'Ton navigateur a refusé. Réessaie plus tard.' : e.message)) }); return el('div', {}, c, !oui && T('p', 'doux', 'Même quand Link est fermé.'));
  }
  // Une nouvelle connexion au site : l'appareil déjà autorisé se remet à la bonne personne.
  if (possible && Notification.permission === 'granted') moiMeme?.then(async () => { const s = await abo(); if (s) await donne(s); }).catch(() => {});
  let bientot; window.cloche = { relis: () => { clearTimeout(bientot); bientot = setTimeout(relis, 700); } }; relis(); setInterval(() => document.hidden || relis(), 60000); document.addEventListener('visibilitychange', () => document.hidden || relis()); addEventListener('hashchange', () => window.cloche.relis());
}
