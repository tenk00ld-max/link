'use strict';
const test = require('node:test'), assert = require('node:assert'); process.env.DATABASE_URL ||= 'postgresql://x:x@localhost/x';
const M = require('../src/emerald');
test('même projet malgré une faute, jamais un autre numéro', () => {
  for (const [a, b] of [['Paralande 2', 'paraland 2'], ['Paraland 2', 'PARALAND  2'], ['Boréales', 'Boreales']]) assert.ok(M.voisins(a, b), a);
  for (const [a, b] of [['Paraland 1', 'Paraland 2'], ['Paraland', 'Paraland 2'], ['Jeu', 'Jet'], ['Emerald', 'Paraland']]) assert.ok(!M.voisins(a, b), a + b);
});
test('jeton chiffré, illisible si modifié', () => { const s = M.ferme('abc'); assert.equal(M.rouvre(s), 'abc'); assert.notEqual(s, M.ferme('abc')); assert.equal(M.rouvre('A' + s.slice(1)) === 'abc' && s[0] !== 'A', false); assert.equal(M.rouvre('zz'), null); });
