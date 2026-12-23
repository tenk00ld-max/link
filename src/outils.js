'use strict';
const crypto = require('crypto'), { promisify } = require('util'), scrypt = promisify(crypto.scrypt);
class Erreur extends Error { constructor(statut, message, plus) { super(message); this.statut = statut; Object.assign(this, plus); } }
const N = 2 ** 15, opt = { N, r: 8, p: 1, maxmem: 128 * N * 8 * 2 };
async function hacheMdp(m) { const sel = crypto.randomBytes(16); return ['scrypt', sel.toString('base64'), (await scrypt(m.normalize('NFKC'), sel, 64, opt)).toString('base64')].join('$'); }
let faux; // même durée quand le compte n'existe pas
async function verifieMdp(m, garde) {
  garde ||= (faux ||= await hacheMdp('personne')); const [, sel, h] = garde.split('$');
  return crypto.timingSafeEqual(await scrypt(String(m).normalize('NFKC'), Buffer.from(sel, 'base64'), 64, opt), Buffer.from(h, 'base64')) && garde !== faux;
}
function problemeMdp(m, pseudo) {
  if (typeof m !== 'string' || m.length < 10) return 'Le mot de passe doit faire au moins 10 caractères.';
  if (m.length > 200) return 'Le mot de passe est trop long.';
  const b = m.toLowerCase();
  if (b.includes(pseudo.toLowerCase())) return 'Le mot de passe ne doit pas contenir ton pseudo.';
  if (m.length < 16 && [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter(r => r.test(m)).length < 3) return 'Mélange minuscules, majuscules, chiffres ou symboles (3 sortes), ou fais au moins 16 caractères.';
  if (new Set(m).size < 5) return 'Ce mot de passe est trop répétitif.';
}
const jeton = () => crypto.randomBytes(32).toString('base64url'), h = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const code = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 8; i++) s += A[crypto.randomInt(A.length)]; return s.slice(0, 4) + '-' + s.slice(4); };
const seaux = new Map();
function limite(cle, max, minutes = 15) {
  const t = Date.now(); let s = seaux.get(cle); if (!s || s.fin < t) seaux.set(cle, s = { n: 0, fin: t + minutes * 60e3 });
  if (++s.n > max) throw new Erreur(429, 'Trop d’essais. Attends quelques minutes.');
}
setInterval(() => { const t = Date.now(); for (const [k, s] of seaux) if (s.fin < t) seaux.delete(k); }, 60e3).unref();
const egal = (a, b) => { a = Buffer.from(a); b = Buffer.from(b); return a.length === b.length && crypto.timingSafeEqual(a, b); };
module.exports = { egal, Erreur, hacheMdp, verifieMdp, problemeMdp, jeton, h, code, limite };
