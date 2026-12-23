'use strict';
const test = require('node:test'), assert = require('node:assert'), { normalise: n, recouvre } = require('../src/chemins');
test('normalise', () => {
  for (const v of ['src/a.js', './src/a.js', 'src\\a.js', '/src//a.js']) assert.equal(n(v), 'src/a.js');
  assert.equal(n('src/'), 'src'); assert.equal(n('src/*.js'), 'src'); assert.equal(n('src/hero*.js'), 'src'); assert.equal(n('**/*.css'), '*'); assert.equal(n('.'), '*');
  assert.throws(() => n('../secret')); assert.throws(() => n('  '));
});
test('recouvre', () => {
  const r = (a, b) => recouvre(n(a), n(b)) && recouvre(n(b), n(a));
  assert(r('src/', 'src/a.js')); assert(r('SRC/A.js', 'src/a.js')); assert(r('.', 'x')); assert(r('src/*.js', 'src/b/c.js'));
  assert(!r('src/a.js', 'src/a.json')); assert(!r('src', 'src2/a.js')); assert(!r('a.js', 'b.js'));
});
