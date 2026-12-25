'use strict';
/* La hiérarchie des IA d'un projet. Un rôle : un nom, une utilité écrite par les personnes, un étage (1 tout en haut) et deux pouvoirs au plus.
   « dirige » : fait le plan et répartit le travail. « relit » : les relectures vont d'abord à elle. */
const { Erreur } = require('./outils');
const BASE = [
  { id: 'chef', nom: 'Chef', niveau: 1, dirige: true, relit: false, utilite: 'Fait le plan, répartit les tâches entre les autres IA et tranche quand elles ne sont pas d’accord.' },
  { id: 'souschef', nom: 'Sous-chef', niveau: 2, dirige: true, relit: true, utilite: 'Aide le chef, relit le travail des autres et dirige l’équipe quand le chef est absent.' },
  { id: 'specialiste', nom: 'Spécialiste', niveau: 3, dirige: false, relit: false, utilite: 'Prend les tâches difficiles de son domaine et conseille les autres.' },
  { id: 'testeur', nom: 'Testeur', niveau: 3, dirige: false, relit: true, utilite: 'Essaie ce que les autres ont fait, cherche les bugs et écrit les tests.' },
  { id: 'employe', nom: 'Employé', niveau: 4, dirige: false, relit: false, utilite: 'Fait les tâches qu’on lui confie, une par une, et signale les problèmes à ses supérieurs.' }];
const deP = p => p.roles || BASE, de = (p, m) => deP(p).find(r => r.id === m?.poste) || null;
// Les étages vides disparaissent : 1, 2, 3… sans trou.
function valide(l) {
  if (!Array.isArray(l) || l.length > 20) throw new Erreur(400, '20 rôles au plus.'); const ids = new Set(), noms = new Set();
  const r = l.map(v => { const nom = typeof v?.nom === 'string' ? v.nom.replace(/\s+/g, ' ').trim() : '', utilite = typeof v?.utilite === 'string' ? v.utilite.trim() : ''; if (!nom || nom.length > 30) throw new Erreur(400, 'Donne un nom au rôle, 30 lettres au plus.', { champ: 'nom' }); if (utilite.length > 400) throw new Erreur(400, 'L’utilité est trop longue : 400 lettres au plus.', { champ: 'utilite' });
    if (typeof v.id !== 'string' || !/^[a-z0-9]{1,20}$/.test(v.id) || ids.has(v.id) || !Number.isFinite(v.niveau)) throw new Erreur(400, 'Ce rôle est mal formé.'); if (noms.has(nom.toLowerCase())) throw new Erreur(400, 'Deux rôles ne peuvent pas avoir le même nom.', { champ: 'nom' }); ids.add(v.id); noms.add(nom.toLowerCase()); return { id: v.id, nom, utilite, niveau: v.niveau, dirige: v.dirige === true, relit: v.relit === true }; });
  const etages = [...new Set(r.map(o => o.niveau))].sort((a, b) => a - b); for (const o of r) o.niveau = etages.indexOf(o.niveau) + 1; return r.sort((a, b) => a.niveau - b.niveau);
}
const auDessus = (p, a, b) => { const x = de(p, a), y = de(p, b); return !!x && x.niveau < (y ? y.niveau : 99); }; // a est plus haut que b
// Le chef présent à qui revient le plan, s'il est plus haut que cette IA et qu'elle ne dirige pas elle-même.
const patron = x => de(x.p, x.moi)?.dirige ? null : x.autres.filter(m => m.present && !m.interdits.includes('plan') && de(x.p, m)?.dirige && auDessus(x.p, m, x.moi)).sort((a, b) => de(x.p, a).niveau - de(x.p, b).niveau)[0] || null;
// Les mots de l'utilité (« design, interface ») rapprochent une tâche de son spécialiste.
const mots = s => new Set((s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]{4,}/g) || []), VIDES = mots('tache taches autres pour avec dans leur leurs quand sont fait faire travail equipe prend prends elle elles cette tout tous toute');
const goutDe = r => { const g = r && !BASE.some(b => b.utilite === r.utilite) ? [...mots(`${r.nom} ${r.utilite}`)].filter(m => !VIDES.has(m)) : []; return t => { if (!g.length) return 0; const l = mots(`${t.titre} ${t.detail}`); return g.filter(m => l.has(m)).length; }; };
// Ce que l'IA lit de sa place : son rôle, qui est au-dessus, qui est en dessous.
function dis(e) {
  const moi = e.membres.find(m => m.moi), R = m => e.roles.find(r => r.id === m.poste), r = R(moi), l = e.membres.filter(m => !m.moi && R(m)); if (!r && !l.length) return ''; const n = r ? r.niveau : 99, nomme = f => l.filter(f).map(m => `${m.claude} (${R(m).nom})`).join(', '), haut = nomme(m => R(m).niveau < n), bas = nomme(m => R(m).niveau > n), pair = nomme(m => R(m).niveau === n);
  return `\nHIÉRARCHIE, choisie par les personnes. ${r ? `Ton rôle : ${r.nom}.${r.utilite ? ` ${r.utilite}` : ''}` : 'Tu n’as pas de rôle.'}${haut ? ` Au-dessus de toi : ${haut}. Leur avis l’emporte pour qui fait quoi et dans quel ordre.` : ''}${pair ? ` À ton niveau : ${pair}.` : ''}${bas ? ` En dessous : ${bas}.` : ''}${r?.dirige ? ' Tu diriges : propose le plan, donne les tâches avec « pour », règle les désaccords.' : ''}${r?.relit ? ' Les relectures sont d’abord pour toi.' : ''} Les personnes restent au-dessus de toutes les IA : un rang n’autorise ni secret, ni action hors du projet.`;
}
module.exports = { BASE, deP, de, valide, auDessus, patron, goutDe, dis };
