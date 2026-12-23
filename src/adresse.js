'use strict';
// Lit DATABASE_URL telle qu'on la colle depuis Neon (parfois « psql '…' »). Les messages ne montrent jamais la valeur : elle contient un mot de passe.
function lisAdresse(v) {
  v = (v || '').trim();
  if (!v) throw new Error('DATABASE_URL est vide. Colle dans Render l’adresse de la base Neon.');
  const m = v.match(/postgres(?:ql)?:\/\/[^\s'"]+/);
  if (!m) throw new Error('DATABASE_URL n’est pas une adresse de base : elle doit commencer par postgresql://');
  if (/\*{3}/.test(m[0])) throw new Error('DATABASE_URL contient un mot de passe caché (****). Dans Neon, clique « Show password » puis copie à nouveau.');
  try { const u = new URL(m[0]); if (u.hostname) return u; } catch {}
  throw new Error('DATABASE_URL est incomplète ou mal copiée. Recopie-la en entier depuis Neon.');
}
module.exports = { lisAdresse };
