// node tests/hostkit-test.js: what the Windows and iPhone players share with the TV's (app/tv/js/hostkit.js)
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');
(async () => {
  const K = await import(pathToFileURL(path.join(__dirname, '../app/tv/js/hostkit.js')));
  // the lag clock: a 6 s pause is 6 s behind, and stays so
  let now = 1000; const got = [];
  const c = K.lagClock((s) => got.push(s), () => now);
  c.set(true); now += 5000; c.set(true); c.set(false); now += 3000; c.set(false); now += 3000; c.set(true); now += 9000; c.set(true);
  assert.deepStrictEqual(got, [0, 3, 6]);
  c.skip(4); c.set(true); assert.strictEqual(got.at(-1), 2);
  c.reset(); c.set(true); assert.strictEqual(got.at(-1), 0);
  // the waits
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6].map((n) => K.retryWait(n)), [2000, 4000, 8000, 16000, 16000, 16000, null]);
  assert.deepStrictEqual([0, 1, 2, 9].map((n) => K.retryWait(n, true)), [10000, 20000, 30000, 30000]);
  // Sync's rows: newer clocks behind their own row
  const d = { seenAt: 5, list: [{ label: 'Q2 9:00', at: 3 }, { label: 'Q2 9:20', at: 2 }, { label: 'Q2 9:40', at: 1 }], current: 1 };
  assert.deepStrictEqual(K.clockRows(d).map((r) => r.v), ['newer', '2', '1']);
  assert.deepStrictEqual(K.clockRows(d, true).map((r) => r.v), ['3', '2', '1']);
  assert.deepStrictEqual(K.syncEvent(d, '2'), { type: 'sync', at: 2, seenAt: 5, said: false });
  // the file's own subtitles
  const t = (lang, title = '', forced = false) => ({ lang, title, forced });
  const P = { mode: 'always', langs: ['Icelandic', 'English'], shown: ['English'], sounds: false };
  const list = [t('isl'), t('eng', 'Forced', true), t('eng', 'SDH'), t('eng')];
  assert.strictEqual(K.ownSubtitle(P, list), list[3]);
  assert.strictEqual(K.ownSubtitle({ ...P, sounds: true }, list), list[2]);
  assert.strictEqual(K.ownSubtitle(P, [list[1], list[0]]), list[0]);
  assert.strictEqual(K.ownSubtitle(P, [list[1]]), list[1]);
  assert.strictEqual(K.ownSubtitle({ ...P, mode: 'off' }, list), null);
  assert.strictEqual(K.ownSubtitle({ ...P, mode: 'foreign' }, list, 'eng'), list[1]);
  assert.strictEqual(K.ownSubtitle({ ...P, mode: 'foreign' }, list, 'fra'), list[3]);
  assert.strictEqual(K.ownSubtitle(P, [t('fra')]), null);
  console.log('hostkit: ok');
})().catch((e) => { console.error(e); process.exit(1); });
