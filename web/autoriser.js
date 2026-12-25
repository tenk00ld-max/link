'use strict';
const d = Object.fromEntries(new URLSearchParams(location.search));
(async () => {
  const c = await api('/autoriser/voir', d), moi = await api('/moi');
  choisirIA(c.ia, false); $('#texte').textContent = `${c.nom} (${c.ou}) veut se connecter à ton compte ${moi.pseudo}.`; const quelle = quelleIA($('#laquelle'), moi.ias, c.ia); $('#droits').hidden = $('#choix').hidden = false; if (!c.sur) { $('#douteux').hidden = false; $('#adresse').textContent = c.ou; $('#oui').disabled = true; $('#confirme').onchange = e => $('#oui').disabled = !e.target.checked; }
  const va = async accepte => { $('#oui').disabled = $('#non').disabled = true; try { location.href = (await api('/autoriser', { ...d, ...quelle(), accepte, confirme: $('#confirme').checked })).vers; } catch (e) { $('.erreur').textContent = e.message; } };
  $('#oui').onclick = () => va(true); $('#non').onclick = () => va(false);
})().catch(e => { $('#texte').textContent = ''; $('.erreur').textContent = e.message; });
