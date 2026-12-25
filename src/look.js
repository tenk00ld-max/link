'use strict';
// L'apparence d'une IA au bureau : seulement des pièces de la garde-robe (web/pixel/p) et des couleurs.
const { Erreur } = require('./outils'), PIECES = new Set(require('fs').readdirSync(require('path').join(__dirname, '../web/pixel/p')).map(f => f.slice(0, -4)));
const GENRES = { cheveux: 'hair', barbe: 'beard', haut: 'top', veste: 'jacket', bas: 'pants', chaussures: 'shoes', tenue: 'full', chapeau: 'hat', lunettes: 'shades' };
module.exports = l => {
  if (l == null) return null; const non = () => { throw new Erreur(400, 'Cette apparence n’existe pas.'); }, r = {}; if (typeof l !== 'object') non();
  r.corps = l.corps === 'bust' ? 'bust' : 'flat'; r.yeux = l.yeux === 'lashes' ? 'lashes' : 'plain'; r.peau = [0, 1, 2, 3].includes(l.peau) ? l.peau : non();
  for (const [k, d] of Object.entries(GENRES)) { const v = l[k] ?? null; if (v !== null && (typeof v !== 'string' || !PIECES.has(d + '-' + v))) non(); r[k] = v; }
  for (const k of ['cCheveux', 'cHaut', 'cVeste', 'cBas', 'cChaussures', 'cTenue', 'cChapeau']) r[k] = l[k] === '*' || /^#[0-9a-f]{6}$/.test(l[k]) ? l[k] : non();
  r.bijoux = ['necklace', 'earrings', 'watch', 'lanyard'].filter(b => Array.isArray(l.bijoux) && l.bijoux.includes(b)); return r;
};
