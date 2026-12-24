'use strict';
const p = new URLSearchParams(location.search), f = $('#f'); let mode = p.has('nouveau') ? 'nouveau' : 'entrer';
let retour = '/projets'; try { const u = new URL(p.get('retour') || '/projets', location.origin); if (u.origin === location.origin) retour = u.pathname + u.search; } catch {}
function montre() {
  const n = mode === 'nouveau', o = mode === 'oubli', t = n ? 'Créer un compte' : o ? 'Changer de mot de passe' : 'Se connecter';
  $('#titre').textContent = $('#ok').textContent = t; $('#lc').hidden = $('.choixia').hidden = $('.choixia').disabled = !n; f.claude.required = n; $('#ls').hidden = !o; f.secours.required = o; $('#aide').hidden = !n && !o; $('#lm').textContent = o ? 'Nouveau mot de passe' : 'Mot de passe';
  f.mdp.autocomplete = n || o ? 'new-password' : 'current-password'; $('#bascule').textContent = n || o ? 'J’ai déjà un compte' : 'Créer un compte'; $('#oubli').hidden = mode !== 'entrer'; f.querySelector('.erreur').textContent = '';
}
$('#bascule').onclick = () => { mode = mode === 'entrer' ? 'nouveau' : 'entrer'; montre(); }; $('#oubli').onclick = () => { mode = 'oubli'; montre(); };
envoi(f, async d => {
  const r = await api({ nouveau: '/inscription', oubli: '/secours', entrer: '/connexion' }[mode], d); if (!r.secours) return location.href = retour;
  $('#secours').textContent = r.secours; f.hidden = $('#bascule').hidden = $('#oubli').hidden = true; $('#fini').hidden = false; $('#titre').textContent = 'Ton code de secours';
});
if (p.has('claude')) f.claude.value = p.get('claude').slice(0, 20);
$('#suite').onclick = () => location.href = retour; montre();
