'use strict';
const d = Object.fromEntries(new URLSearchParams(location.search));
(async () => {
  const c = await api('/autoriser/voir', d), moi = await api('/moi');
  $('#texte').textContent = `${c.nom} (${c.ou}) veut se connecter à ton compte ${moi.pseudo}. Il s’appellera ${moi.claude}.`; $('#droits').hidden = $('#choix').hidden = false;
  const va = async accepte => { $('#oui').disabled = $('#non').disabled = true; try { location.href = (await api('/autoriser', { ...d, accepte })).vers; } catch (e) { $('.erreur').textContent = e.message; } };
  $('#oui').onclick = () => va(true); $('#non').onclick = () => va(false);
})().catch(e => { $('#texte').textContent = ''; $('.erreur').textContent = e.message; });
