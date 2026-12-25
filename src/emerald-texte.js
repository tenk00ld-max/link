'use strict';
// Règles de texte d’Emerald, copie exacte de lib/texte.js : même noms de fichiers, même en-têtes, même refus des secrets.
(function (g) {
const FORMES = ['dragon', 'jaguar', 'loup', 'cerf', 'phenix', 'baleine', 'spirale', 'anneau', 'coeur', 'etoile', 'infini', 'papillon', 'lune', 'fleur'];
const norme = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const jour = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
function nomSur(s) { // un nom de fichier valable sous Windows, Mac et Linux, et dans un lien [[...]]
  let n = String(s ?? '').normalize('NFC').replace(/[\\/:*?"<>|#^[\]\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[._]+/, '').replace(/[. ]+$/, '');
  n = [...n].slice(0, 80).join('').trim();
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n)) n = 'Note ' + n;
  if (!n) throw new Error('Nom vide ou invalide.');
  return n;
}

const SECRETS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY/, 'une clé privée'], [/\bsk-[A-Za-z0-9_-]{20,}/, 'une clé d’API'], [/\b([sr]k_live_|whsec_)[A-Za-z0-9]{16,}/, 'une clé Stripe'],
  [/\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/, 'un jeton GitHub'], [/\bAKIA[0-9A-Z]{16}\b/, 'une clé AWS'],
  [/\bAIza[0-9A-Za-z_-]{30,}/, 'une clé Google'], [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'un jeton Slack'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\./, 'un jeton de connexion'], [/:\/\/[^\s:/@]+:[^\s@/]{4,}@/, 'un mot de passe dans une adresse'],
  [/(mot de passe|mdp|password|passwd|secret|api[ _-]?key|token)\s*[:=]\s*["'`]?(?=\S*\d)(?=\S*[A-Za-z])[^\s"'`]{8,}/i, 'un mot de passe ou une clé'],
];
const secretDans = s => SECRETS.find(([r]) => r.test(s))?.[1];

// En-tête YAML très simple. Les lignes inconnues (ajoutées par Obsidian, par exemple) sont gardées telles quelles.
function decoupe(brut) {
  brut = brut.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = brut.match(/^---\n([\s\S]*?)\n?---(?:\n|$)/), lignes = m ? m[1].split('\n').filter((l, i, t) => l || t.length > 1) : [], meta = {};
  let cle;
  const val = v => { v = v.trim(); if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } } if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'"); return v === 'true' ? true : v === 'false' ? false : v; };
  for (const l of lignes) {
    const k = l.match(/^([\w-]+):\s*(.*)$/), e = l.match(/^\s*-\s+(.*)$/);
    if (k) { cle = k[1]; meta[cle] = /^\[.*\]$/.test(k[2]) ? k[2].slice(1, -1).split(',').map(val).filter(x => x !== '') : val(k[2]); }
    else if (e && cle) { if (!Array.isArray(meta[cle])) meta[cle] = []; meta[cle].push(val(e[1])); }
  }
  return { meta, lignes, corps: (m ? brut.slice(m[0].length) : brut).trim() };
}
function assemble(lignes, change, corps) {
  lignes = [...lignes];
  for (const [k, v] of Object.entries(change)) {
    if (v === undefined) continue;
    const i = lignes.findIndex(l => l.startsWith(k + ':'));
    if (i >= 0) { let n = 1; while (i + n < lignes.length && /^\s*-\s|^\s+\S/.test(lignes[i + n])) n++; lignes.splice(i, n); }
    if (v === null || v === false || v === '' || (Array.isArray(v) && !v.length)) continue;
    const t = Array.isArray(v) ? '[' + v.join(', ') + ']' : v === true || /^\d{4}-\d\d-\d\d$/.test(v) || /^[\wÀ-ÿ][\wÀ-ÿ -]*$/.test(v) ? v : JSON.stringify(v);
    lignes.splice(i >= 0 ? i : lignes.length, 0, `${k}: ${t}`);
  }
  return (lignes.length ? `---\n${lignes.join('\n')}\n---\n\n` : '') + corps.trim() + '\n';
}
const LIEN = /\[\[([^\]|#]+)((?:#[^\]|]*)?(?:\|[^\]]*)?)\]\]/g;
const cible = l => l.split('/').pop().trim().replace(/\.md$/, '');

const DEPART = [
  ['', 'Tout ce que Claude sait et doit retenir.', 'dragon', '0'],
  ['Claude', 'Ce que Claude sait faire et comment travailler avec l’utilisateur.', 'jaguar', '0'],
  ['Claude/Mémoire', 'Ce qui vaut pour toutes les conversations.', 'coeur', '2'],
  ['Claude/Mémoire/Préférences', 'Comment l’utilisateur aime travailler, parler, présenter.', 'coeur', '2'],
  ['Claude/Mémoire/Décisions', 'Les choix déjà faits, avec leur raison, pour ne pas les rediscuter.', 'infini', '0'],
  ['Claude/Mémoire/Erreurs à éviter', 'Ce qui a raté, pourquoi, et la solution trouvée.', 'lune', '4'],
  ['Claude/Outils', 'Les outils que Claude utilise et leurs pièges.', 'spirale', '3'],
  ['Claude/Outils/Skills', 'Les skills utiles : quand les utiliser, avec quel résultat.', 'etoile', '1'],
  ['Claude/Outils/MCP', 'Les services reliés à Claude et ce qu’ils permettent.', 'fleur', '3'],
  ['Projets', 'Un projet = une galaxie. Ses constellations : contexte, technique, idées.', 'phenix', '1'],
  ['Inspiration', 'Ce qui plaît et peut resservir.', 'baleine', '2'],
  ['Inspiration/Design', 'Styles, effets et mises en page à réutiliser.', 'papillon', '2'],
  ['Inspiration/Design/Exemples', 'Exemples précis : ce qui plaît et comment le refaire.', 'fleur', '2'],
];

// Un chemin accepté par la synchro : 3 dossiers au plus, noms sûrs, fichier .md.
function cheminSur(c) {
  if (typeof c !== 'string' || !c.endsWith('.md')) return false;
  const s = c.slice(0, -3).split('/'); if (s.length > 4) return false;
  return s.every((x, i) => { if (i === s.length - 1 && x === '_fiche') return true; try { return nomSur(x) === x; } catch { return false; } });
}
const ficheDepart = ([c, resume, forme, couleur]) => ({ chemin: (c ? c + '/' : '') + '_fiche.md', contenu: assemble([], { forme, couleur }, resume) });
const T = { FORMES, norme, jour, nomSur, secretDans, decoupe, assemble, LIEN, cible, DEPART, cheminSur, ficheDepart };
if (typeof module !== 'undefined') module.exports = T; else g.Texte = T;
})(typeof self === 'undefined' ? globalThis : self);
