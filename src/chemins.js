'use strict';
// Compare des zones de fichiers. Dans le doute, on considère qu'elles se touchent.
const { Erreur } = require('./outils');
const TOUT = '*';
function normalise(v) {
  let s = String(v).trim().normalize('NFC').replace(/\\/g, '/');
  if (!s || s.length > 300) throw new Erreur(400, 'Chemin de fichier vide ou trop long.');
  const m = s.search(/[*?{[]/); if (m >= 0) s = s.slice(0, s.lastIndexOf('/', m) + 1); // un motif réserve tout son dossier
  const p = s.split('/').filter(x => x && x !== '.');
  if (p.includes('..')) throw new Erreur(400, `Chemin refusé : « ${v} ». Pars de la racine du projet, sans « .. ».`);
  return p.join('/') || TOUT;
}
function recouvre(a, b) {
  if (a === TOUT || b === TOUT) return true;
  a = a.toLowerCase(); b = b.toLowerCase();
  return a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
}
// Ce dossier contient-il ce chemin ? Au contraire de « recouvre », dans le doute c'est non.
function contient(zone, f) { if (zone === TOUT) return true; if (f === TOUT) return false; zone = zone.toLowerCase(); f = f.toLowerCase(); return f === zone || f.startsWith(zone + '/'); }
module.exports = { normalise, recouvre, contient };
