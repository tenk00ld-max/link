// Les personnages : une garde-robe de calques, tous du même dessinateur (voir pixel/CREDITS.txt). « * » : la couleur de l'IA.
export const PEAUX = [null, { '#493e38': '#705e56', '#e9a384': '#fcd6c4', '#fbbf97': '#ffede5', '#e29878': '#cf9d86', '#c5896e': '#e1aa91', '#ffd8b2': '#fff6f2', '#84523a': '#ba917e', '#ffa172': '#fff7f4', '#ffc694': '#fff7f4' }, { '#493e38': '#423732', '#e9a384': '#b67352', '#fbbf97': '#e08d64', '#e29878': '#ac6847', '#c5896e': '#8c583f', '#ffd8b2': '#ffa77c', '#ffc694': '#ffa172' }, { '#493e38': '#231e1d', '#e9a384': '#5f4132', '#fbbf97': '#75503d', '#e29878': '#593b2c', '#c5896e': '#493227', '#ffd8b2': '#865e4c', '#84523a': '#452e24', '#ffa172': '#855b46', '#403632': '#221e1c', '#ffc694': '#855b46' }];
const B = '#e8e8ec', N = '#2c2c36', BR = '#3a2c28';
const DEPART = [
  { cheveux: 'mop', cCheveux: '#8f6439', haut: 'tshirt' }, { corps: 'bust', yeux: 'lashes', peau: 2, cheveux: 'high_ponytail', cCheveux: '#2a2422', bas: 'skirt', cBas: '#30303c', haut: 'turtleneck', chaussures: 'boots', cChaussures: BR },
  { peau: 1, cheveux: 'spiky', cCheveux: '#cc741d', cBas: '#49557e', haut: 'tshirt', cHaut: B, veste: 'bomber', cVeste: '*' }, { corps: 'bust', yeux: 'lashes', cheveux: 'long_waves', cCheveux: '#8d2d27', lunettes: 'glasses', cBas: '#39466e', haut: 'long_sleeved_shirt' },
  { peau: 3, cheveux: 'short', cCheveux: '#221e1e', barbe: 'full_beard', cBas: N, haut: 'long_sleeved_shirt', cHaut: B, veste: 'vest', cVeste: '*', chaussures: 'boots', cChaussures: BR }, { corps: 'bust', peau: 1, cheveux: 'bob', cCheveux: '#daccc9', bas: 'shorts', haut: 'tshirt', cHaut: N, veste: 'open_shirt', cVeste: '*', chaussures: 'boots', cChaussures: BR },
  { peau: 2, cheveux: 'slicked_back', cCheveux: '#342218', barbe: 'stubble', lunettes: 'glasses', cBas: '#8a7464', haut: 'turtleneck', chaussures: 'boots', cChaussures: BR }, { cheveux: 'bowl_cut', cCheveux: '#a59231', cBas: '#3c5a48', haut: 'long_sleeved_shirt', chapeau: 'badge_cap', cChapeau: '*' },
  { corps: 'bust', yeux: 'lashes', peau: 3, cheveux: 'long', cCheveux: '#1f1a1a', cBas: '#49557e', haut: 'tshirt' }, { peau: 1, cheveux: 'side_swept', cCheveux: '#57351a', bas: 'shorts', cBas: '#6a5a4c', haut: 'tshirt', cHaut: B, veste: 'open_shirt', cVeste: '*', cChaussures: '#d94f3a' }];
const NEUTRE = { corps: 'flat', peau: 0, yeux: 'plain', cheveux: null, cCheveux: '#57351a', barbe: null, haut: 'tshirt', cHaut: '*', veste: null, cVeste: '*', bas: 'jeans', cBas: '#2c4a78', chaussures: 'sneakers', cChaussures: B, tenue: null, cTenue: '*', chapeau: null, cChapeau: '*', lunettes: null, bijoux: [] };
export const hache = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
export const lookDe = (nom, look) => ({ ...NEUTRE, ...(look || DEPART[hache(nom) % DEPART.length]) });
export const image = u => new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => non(new Error('image absente : ' + u)); i.src = '/pixel/' + u + '.png'; }), calques = new Map(), calque = n => calques.get(n) || calques.set(n, image('p/' + n)).get(n);
export const toile = (l, h) => { const c = document.createElement('canvas'); c.width = l; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; return x; }, rvb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// Un calque gris prend une couleur : les ombres foncent, les reflets éclaircissent.
export function teinte2(img, hex, table) {
  const x = toile(img.width, img.height); x.drawImage(img, 0, 0); if (!hex && !table) return x.canvas; const d = x.getImageData(0, 0, img.width, img.height), a = d.data; if (table) { for (let i = 0; i < a.length; i += 4) { const k = table['#' + [a[i], a[i + 1], a[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('')]; if (k && a[i + 3]) [a[i], a[i + 1], a[i + 2]] = rvb(k); } }
  else { const c = rvb(hex); let s = 0, n = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] && a[i] < 235) { s += a[i]; n++; } const m = n ? s / n : 128; for (let i = 0; i < a.length; i += 4) { const v = a[i]; for (let k = 0; k < 3; k++) a[i + k] = v <= m ? c[k] * (.18 + .82 * v / m) : c[k] + (255 - c[k]) * (v - m) / (255 - m) * .55; } }
  x.putImageData(d, 0, 0); return x.canvas;
}
// Une planche : 3 rangées (face, dos, profil), 9 poses : marche 0-2, tape 3-4, lit 5-6, assise 7, assise les yeux fermés 8.
export async function planche(L, coul) {
  const tout = async yeux => {
    const x = toile(128, 96), met = async (nom, hex, table) => x.drawImage(teinte2(await calque(nom), hex === '*' ? coul : hex, table), 0, 0), v = async (g, c) => L[g] && met(({ cheveux: 'hair', barbe: 'beard', haut: 'top', veste: 'jacket', bas: 'pants', chaussures: 'shoes', tenue: 'full', chapeau: 'hat', lunettes: 'shades' })[g] + '-' + L[g], c);
    await met('body-' + L.corps, null, PEAUX[L.peau]); await met('under-' + L.corps, '#d8d8de'); if (L.corps === 'bust') await met('utop-bust', '#d8d8de'); if (yeux === 'closed') await met('eyes-closed-lashes'); else { await met(`eyes-${yeux}-whites`); await met(`eyes-${yeux}-lashes`); }
    if (L.tenue) await v('tenue', /suit/.test(L.tenue) ? null : L.cTenue); else { await v('bas', L.cBas); await v('haut', L.cHaut); } await v('veste', L.cVeste); await v('chaussures', L.cChaussures); for (const b of L.bijoux) if (b !== 'earrings') await met(`${b}-${b}`, b === 'lanyard' ? coul : null);
    await v('cheveux', L.cCheveux); await v('barbe', L.cCheveux); await v('lunettes'); if (L.bijoux.includes('earrings')) await met('earrings-earrings'); await v('chapeau', L.cChapeau); await met('props-paper'); return x.canvas;
  };
  const [a, b] = [await tout(L.yeux), await tout('closed')], x = toile(144, 96); x.drawImage(a, 0, 0); x.drawImage(b, 112, 0, 16, 96, 128, 0, 16, 96); return x.canvas;
}
