'use strict';
(async () => {
  const d = await api('/offres'), c = $('#contact'); if (c) { if (d.contact) { c.hidden = false; c.querySelector('b').textContent = d.contact; } return; }
  $('#lancement').hidden = d.actif; if (new URLSearchParams(location.search).has('merci')) avis('Merci ! Ton offre s’active dans quelques secondes.');
  const paye = d.moi && d.moi !== 'gratuit', va = (b, u, corps) => occupe(b, async () => location.href = (await api(u, corps)).vers).catch(e => $('#erreuroffre').textContent = e.message); $('#gerer').hidden = !paye; $('#gerer').onclick = () => va($('#gerer'), '/offres/gerer', {});
  if (d.connecte) document.querySelectorAll('.offre').forEach(o => o.classList.toggle('mienne', d.actif && o.dataset.offre === d.moi));
  document.querySelectorAll('[data-prend]').forEach(b => { if (!d.actif) { b.textContent = 'Bientôt'; return; } b.disabled = d.moi === b.dataset.prend; if (b.disabled) b.textContent = 'Ton offre'; b.onclick = () => d.connecte ? va(b, '/offres/payer', { offre: b.dataset.prend }) : location.href = '/connexion?retour=/tarifs'; });
})().catch(e => avis(e.message));
