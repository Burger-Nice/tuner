// node tests/nextep-test.js: the rules for what comes after an episode (app/tv/js/nextep.js)
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');
(async () => {
  const { episodeAfter, episodesFrom, providerRun } = await import(pathToFileURL(path.join(__dirname, '../app/tv/js/nextep.js')));
  const p = (season, ep, id = `${season}-${ep}`) => ({ season: String(season), ep, prov: { id }, vid: null });
  const v = (season, ep, soon = '') => ({ season: String(season), ep, prov: null, vid: { id: `tt1:${season}:${ep}` }, soon });
  const name = (x) => (x ? `${x.prov ? 'p' : 'v'}${x.season}.${x.ep}` : x);
  const next = (l, a) => name(episodeAfter(l, a));
  // the next number, the next season, and any order in the list (season 10 after 9)
  assert.strictEqual(next([p(1, 1), p(1, 2)], p(1, 1)), 'p1.2');
  assert.strictEqual(next([p(10, 1), p(9, 2), p(1, 1), p(2, 1), p(9, 1)], p(9, 2)), 'p10.1');
  assert.strictEqual(next([p(1, 1), p(1, 3)], p(1, 1)), 'p1.3');
  // the last one, one not in the list, one that isn't out
  assert.strictEqual(next([p(1, 1)], p(1, 1)), null);
  assert.strictEqual(next([p(1, 1)], p(1, 2)), undefined);
  assert.strictEqual(next([v(1, 1), v(1, 2, '2099-01-01')], v(1, 1)), null);
  // Specials only after a special
  assert.strictEqual(next([p(0, 1), p(1, 1)], p(1, 1)), null);
  assert.strictEqual(next([p(0, 1), p(0, 2), p(1, 1)], p(0, 1)), 'p0.2');
  // one episode listed twice is one episode; the same source first
  const twice = [p(1, 1), v(1, 1), p(1, 2), v(1, 2)];
  assert.strictEqual(next(twice, twice[0]), 'p1.2');
  assert.strictEqual(next(twice, twice[1]), 'v1.2');
  assert.deepStrictEqual(episodesFrom([p(1, 1), p(1, 1, 'b'), p(1, 2), p(1, 2, 'b')], p(1, 1)).length, 2);
  // the provider's run stops where only the add-ons have the next one
  assert.deepStrictEqual(providerRun([p(1, 1), p(1, 2), v(1, 3), p(1, 4)], p(1, 1)).map((x) => x.id), ['1-1', '1-2']);
  console.log('nextep: ok');
})().catch((e) => { console.error(e); process.exit(1); });
