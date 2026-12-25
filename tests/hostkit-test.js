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
  // the next episode: asked at once, after 1 min, 2, 4, 5, 5; once in the last 3 min; no answer in 30 s counts as none
  { let t = 1000; const a = K.nextAsker(() => t), waits = [];
    for (let i = 0; i < 6; i++) { const from = t; while (!a.due(3000)) t += 1000; waits.push((t - from) / 1000); a.asked(); a.answered(); }
    assert.deepStrictEqual(waits, [0, 60, 120, 240, 300, 300]);
    assert.strictEqual(a.due(170), true); a.asked(); assert.strictEqual(a.due(160), false);
    assert.strictEqual(a.noAnswer(), false); t += 30000; assert.strictEqual(a.noAnswer(), true); a.answered(); assert.strictEqual(a.due(100), false); }
  // what is on now: asked when it isn't known or has ended, at most once a minute
  { let t = 1e6; const meta = { b: { now: 'x', end: t + 90e3 }, c: {} }, asked = [], ask = K.metaAsker(meta, (ids) => asked.push(ids.join()), () => t);
    ask(['a', 'b', 'c']); ask(['a', 'b']); t += 61e3; ask(['a', 'b']); t += 30e3; ask(['a', 'b']);
    assert.deepStrictEqual(asked, ['a', 'a', 'b']); }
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
  // the file's own before any download (the owner's rule, 25 Dec 2026); the languages come as codes from player.js
  const C = { mode: 'always', langs: ['en', 'is'], shown: ['en'], sounds: false };
  const auto = { source: 'opensubtitles', id: '1', lang: 'English', auto: true }, his = { source: 'opensubtitles', id: '1', lang: 'English' };
  const is = t('isl'), us = t('en-US'), und = t('und'), none = t('', 'Subtitles'), fr = t('fra'), frTitle = t('', 'Français'), forced = t('eng', '', true);
  assert.strictEqual(K.insteadOf(auto, C, [is, us]), us);          // English first, whatever its region
  assert.strictEqual(K.insteadOf(auto, C, [fr, is]), is);          // his other language in the file beats English online
  assert.strictEqual(K.insteadOf(auto, C, [fr, und]), und);        // one that doesn't say its language
  assert.strictEqual(K.insteadOf(auto, C, [none]), none);
  assert.strictEqual(K.insteadOf(auto, C, [und, is]), is);
  assert.strictEqual(K.insteadOf(auto, C, [fr, frTitle, forced]), null);   // nothing he reads: the download
  assert.strictEqual(K.insteadOf(auto, C, []), null);
  assert.strictEqual(K.insteadOf(his, C, [is, us]), us);           // he chose the language: that language's own
  assert.strictEqual(K.insteadOf(his, C, [is, und]), null);
  assert.strictEqual(K.insteadOf({ ...his, over: true }, C, [us]), null);  // he took the download over the file's own
  assert.strictEqual(K.insteadOf({ source: 'off' }, C, [us]), null);
  assert.strictEqual(K.pickedOwn({ source: 'file', id: 'track:und', lang: 'English' }, C, [fr, none]), none);
  assert.strictEqual(K.pickedOwn({ source: 'file', id: 'track:is', lang: 'Icelandic' }, C, [us, is]), is);
  assert.strictEqual(K.pickedOwn({ source: 'file', id: 'track:eng' }, C, [forced, us]), us);
  assert.strictEqual(K.ownSubtitle(C, [is, fr]), is);
  assert.strictEqual(K.ownSubtitle({ ...C, mode: 'foreign' }, [is, us], 'eng'), null);
  console.log('hostkit: ok');
})().catch((e) => { console.error(e); process.exit(1); });
