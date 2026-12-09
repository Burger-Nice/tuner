// The hand-over between a film's copies, the app's side (design/ui-v1/addons/PORT-NATIVE.md 2 to 4; titlecopies.js):
// the player asks for a copy's link (need: copy) and for Up next (need: next), and the page has to answer in every case
// the owner meets: a play from Continue watching, a second press while the player started, and the page reloaded behind
// the player (Android ends it for memory; player.js keeps the play on the device). A stand-in native bridge records what
// the page sends the player and fires the player's events at it. The native side (the cards, the 12 s wait, the stuck
// copy's 20 s, the offline wait) is tested only by the emulator test on CI (tests/android-test-boot.js).
// Run: tests/tv/serve.sh (the fake servers and app/ on 8777), then node tests/tv/handover-test.js <out dir>  (exit 1 on a FAIL)
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs');
const C = require('./addons-common.js');
const out = process.argv[2] || '.tmp/handover-shots';
fs.mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(64)} ${String(detail).slice(0, 200)}`); return ok; };

(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'], ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await ctx.addInitScript(() => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ 'tuner.nbaBase': 'http://127.0.0.1:8899/espn', 'tuner.nbaWebBase': 'http://127.0.0.1:8899/espnweb', 'tuner.nbaContentBase': 'http://127.0.0.1:8899/espncontent' })) localStorage.setItem(k, JSON.stringify(v));
    // the stand-in player: each play gets the next session (kept across reloads, as the plugin's counter is); the
    // commands the page sends are kept with their arguments; __fire(e) is the player emitting an event
    window.__plays = []; window.__cmds = []; window.__evl = [];
    const playing = () => +sessionStorage.getItem('fakePlaying') || 0;
    window.TUNER_NATIVE = {
      platform: 'test', ready: Promise.resolve({ version: '', code: 0, tv: true, playing: playing() }), info: () => ({ version: '', code: 0, tv: true, playing: playing() }), version: async () => '',
      updates: { status: () => ({ state: 'idle' }), check: () => {}, install: () => {}, onStatus: () => {} },
      player: {
        play: async (o) => { const s = (+sessionStorage.getItem('fakeSession') || 0) + 1; sessionStorage.setItem('fakeSession', String(s)); sessionStorage.setItem('fakePlaying', String(s)); window.__plays.push({ session: s, o: JSON.parse(JSON.stringify(o)) }); return { ok: true, session: s }; },
        stop: () => {},
        command: ([what, arg]) => { let a = arg; try { a = JSON.parse(arg); } catch {} window.__cmds.push({ what, arg: a }); return Promise.resolve(); },
        onEvent: (f) => { window.__evl.push(f); return { remove() {} }; },
      },
      onBack: () => {}, onResume: () => {}, exit: () => {},
    };
    window.__fire = (e) => { for (const f of window.__evl) f(e); };
  });
  await p.goto('http://127.0.0.1:8777/tv.html');
  await p.waitForTimeout(1500);
  const key = async (k, n = 1, w = 120) => { for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(w); } };
  await C({ p, key }, { addons: true });
  const ev = (f, a) => p.evaluate(f, a);
  // what the page answered the player since the mark (a copy's link is checked only for being there, never printed)
  const mark = () => ev(() => window.__cmds.length);
  const answers = (from, what) => ev(({ from, what }) => window.__cmds.slice(from).filter((c) => c.what === what).map((c) => ({ key: c.arg?.key, error: c.arg?.error || '', link: !!c.arg?.entry?.url, entryKey: c.arg?.entry?.copyKey || '', none: c.arg?.none || '', next: !!c.arg?.entry })), { from, what });
  const waitAnswer = async (from, what, ms = 12000) => { const end = Date.now() + ms; let a = []; while (Date.now() < end) { a = await answers(from, what); if (a.length) break; await p.waitForTimeout(250); } return a; };
  const film = { kind: 'movie', id: 'tt9000001', name: 'The Long Night', _title: 'The Long Night', poster: '', year: 2000, copy: { source: '', key: '', binge: '', kind: 'movie', tkey: 'tt9000001', tid: 'tt9000001', title: 'The Long Night', runtime: 0 } };
  const lastPlay = () => ev(() => { const x = window.__plays[window.__plays.length - 1]; return x ? { session: x.session, n: window.__plays.length, first: x.o.entries[0].copyKey, copies: (x.o.entries[0].copies || []).map((c) => c.key) } : null; });
  const exit = (session) => ev((s) => window.__fire({ type: 'exit', session: s, index: 0, id: '', t: 0, d: 0 }), session);

  // ---- 1. Continue watching for an add-on film, then the player asks for the next copy ----
  await ev(async (film) => { const T = await import('/tv/js/titlecopies.js'); await T.resumeAddonItem(film); }, film);
  await p.waitForTimeout(800);
  let pl = await lastPlay();
  check('a resumed add-on film plays with other copies to hand over to', pl && pl.copies.length >= 2, pl ? `${pl.copies.length} other copies` : 'no play');
  let m = await mark();
  await ev(({ s, k }) => window.__fire({ type: 'need', what: 'copy', key: k, session: s, index: 0, id: 'movie:tt9000001' }), { s: pl.session, k: pl.copies[0] });
  let a = await waitAnswer(m, 'copy');
  check('need: copy is answered with that copy\'s link', a.length === 1 && a[0].key === pl.copies[0] && a[0].link && !a[0].error, JSON.stringify(a.map((x) => ({ ...x, key: !!x.key }))));
  const kept = await ev(async () => { const P = await import('/tv/js/player.js'); return P.ctx.cur?.items?.[0]?.copy?.key || ''; });
  check('the item now names the copy handed over to (Continue watching resumes it)', kept === pl.copies[0]);
  // a key the list doesn't have: gone at once (the player takes the next, no 12 s wait)
  m = await mark();
  await ev(({ s }) => window.__fire({ type: 'need', what: 'copy', key: 'cp:nobody:x', session: s, index: 0, id: 'movie:tt9000001' }), { s: pl.session });
  a = await waitAnswer(m, 'copy');
  check('an unknown copy is answered gone at once', a.length === 1 && a[0].error === 'gone', JSON.stringify(a));
  // the player marks the best copy failed; leaving and resuming plays another one
  await ev(({ s, k }) => window.__fire({ type: 'copy-failed', key: k, cause: 'network', session: s, index: 0 }), { s: pl.session, k: pl.first });
  const failedKey = pl.first;
  await exit(pl.session);
  await p.waitForTimeout(3200);   // (playVod drops a second start of the same video within 3 s)
  await ev(async (film) => { const T = await import('/tv/js/titlecopies.js'); await T.resumeAddonItem({ ...film, copy: { ...film.copy, key: '' } }); }, film);
  await p.waitForTimeout(800);
  pl = await lastPlay();
  check('resuming after a copy failed this session plays another copy', pl && pl.first && pl.first !== failedKey, pl ? (pl.first === failedKey ? 'the failed one again' : 'another') : 'no play');
  await exit(pl.session);
  await p.waitForTimeout(3200);

  // ---- 2. a second press while the player starts (the same title, a new item): the player's asks still answered ----
  await ev(async (film) => { const T = await import('/tv/js/titlecopies.js'); await T.resumeAddonItem(film); }, film);
  const n1 = (await lastPlay()).n;
  await ev(async (film) => { const T = await import('/tv/js/titlecopies.js'); await T.resumeAddonItem(film); }, film);
  await p.waitForTimeout(800);
  pl = await lastPlay();
  check('the second press doesn\'t start a second play', pl.n === n1, `${pl.n - n1} more`);
  m = await mark();
  await ev(({ s, k }) => window.__fire({ type: 'need', what: 'copy', key: k, session: s, index: 0, id: 'movie:tt9000001' }), { s: pl.session, k: pl.copies[0] });
  a = await waitAnswer(m, 'copy');
  check('after a second press, need: copy is still answered', a.length === 1 && a[0].link, JSON.stringify(a.map((x) => ({ ...x, key: !!x.key }))));

  // ---- 3. the page reloaded behind the player (the play kept on the device): need: copy ----
  const s3 = pl.session;
  await p.reload(); await p.waitForTimeout(3500);
  const took = await ev(async () => { const P = await import('/tv/js/player.js'); return !!P.ctx.cur?.restored; });
  check('the reloaded page took the play over', took);
  m = await mark();
  await ev(({ s, k }) => window.__fire({ type: 'need', what: 'copy', key: k, session: s, index: 0, id: 'movie:tt9000001' }), { s: s3, k: pl.copies[1] });
  a = await waitAnswer(m, 'copy', 11000);
  check('after a reload, need: copy is answered (the add-ons asked again) within the player\'s 12 s', a.length === 1 && a[0].key === pl.copies[1] && a[0].link, JSON.stringify(a.map((x) => ({ ...x, key: !!x.key }))));
  // a speed answer (no key): the best copy that isn't playing
  m = await mark();
  await ev(({ s }) => window.__fire({ type: 'need', what: 'copy', key: null, speedMbps: 30, session: s, index: 0, id: 'movie:tt9000001' }), { s: s3 });
  a = await waitAnswer(m, 'copy');
  check('after a reload, a speed ask gets a copy', a.length === 1 && a[0].link, JSON.stringify(a.map((x) => ({ ...x, key: !!x.key }))));
  await exit(s3);
  await p.waitForTimeout(3200);

  // ---- 4. an episode: reloaded behind the player, then Up next and a hand-over for the episode ----
  const ep = { kind: 'episode', id: 'tt9000020:1:1', name: 'System', season: 1, ep: 1, seriesId: 'tt9000020', seriesName: 'The Bear', imdbSeries: 'tt9000020', poster: '', year: 2022, copy: { source: '', key: '', binge: '', kind: 'series', tkey: 'tt9000020', tid: 'tt9000020', title: 'The Bear', runtime: 0 } };
  await ev(async (it) => { const T = await import('/tv/js/titlecopies.js'); await T.resumeAddonItem(it); }, ep);
  await p.waitForTimeout(800);
  pl = await lastPlay();
  const s4 = pl.session;
  await p.reload(); await p.waitForTimeout(3500);
  m = await mark();
  await ev(({ s }) => window.__fire({ type: 'need', what: 'next', binge: 'northlight|1080p|web', session: s, index: 0, id: 'episode:tt9000020:1:1' }), { s: s4 });
  a = await waitAnswer(m, 'queue-next', 15000);
  check('after a reload, need: next lines up the next episode', a.length === 1 && a[0].next, JSON.stringify(a.map((x) => ({ ...x, key: !!x.key }))));
  // the player moved on to it (index 1) and its copy failed: the next episode's copies are asked for
  await ev(({ s }) => window.__fire({ type: 'track', session: s, index: 1, id: 'episode:tt9000020:1:2' }), { s: s4 });
  const e2 = await ev(async () => { const P = await import('/tv/js/player.js'); const it = P.ctx.cur?.items?.[1]; return it ? { id: it.id, key: it.copy?.key || '' } : null; });
  check('the page has the next episode as the play\'s second item', e2 && e2.id === 'tt9000020:1:2', JSON.stringify(e2 && { id: e2.id }));
  m = await mark();
  await ev(({ s, k }) => window.__fire({ type: 'need', what: 'copy', key: k, session: s, index: 1, id: 'episode:tt9000020:1:2' }), { s: s4, k: e2?.key });
  a = await waitAnswer(m, 'copy');
  check('the second episode\'s own copy is found for a hand-over', a.length === 1 && a[0].link && a[0].key === e2?.key, JSON.stringify(a.map((x) => ({ ...x, key: !!x.key }))));
  // and after another reload (the item kept with its copy), still its own copies
  await p.reload(); await p.waitForTimeout(3500);
  m = await mark();
  await ev(({ s, k }) => window.__fire({ type: 'need', what: 'copy', key: k, session: s, index: 1, id: 'episode:tt9000020:1:2' }), { s: s4, k: e2?.key });
  a = await waitAnswer(m, 'copy', 11000);
  check('after a reload, a later episode\'s copy is found (its own ask)', a.length === 1 && a[0].link && a[0].key === e2?.key, JSON.stringify(a.map((x) => ({ ...x, key: !!x.key }))));
  await exit(s4);
  await p.waitForTimeout(3200);

  // ---- 5. Resume on a film's page, a provider copy part-watched: it plays with the other copies to hand over to ----
  const name5 = await ev(async () => {
    const [CA, IM, ST, AC] = await Promise.all(['catalog', 'imdb', 'state', 'actions'].map((m) => import(`/tv/js/${m}.js`)));
    await CA.ensure('movie');
    const t = CA.catalog.movie.titleById.get('5000') || CA.catalog.movie.titleById.get(5000);
    if (!t) return '';
    IM.pickMatch(t, 'tt9000001');
    ST.recordProgress(t.versions[0], 1200, 7200, true);
    AC.openDetail(t);
    return t.name;
  });
  await p.waitForTimeout(9000);   // (the add-ons answer, Kestrel in 6 s)
  const n5 = await ev(() => +sessionStorage.getItem('fakeSession') || 0);
  await ev(() => document.querySelector('[data-screen="detail"] [data-act="play"]')?.click());
  await p.waitForTimeout(1500);
  pl = await lastPlay();
  await p.screenshot({ path: `${out}/resume-provider.png` });
  check('Resume of a provider copy plays it with the other copies to hand over to', name5 && pl && pl.session === n5 + 1 && String(pl.first).startsWith('cp:provider:') && pl.copies.length >= 2, `${name5 ? 'film found' : 'no film 5000'}; ${pl ? `${pl.copies.length} other copies, first ${String(pl.first).split(':')[1]}` : 'no play'}`);
  if (pl) await exit(pl.session);

  await p.screenshot({ path: `${out}/end.png` });
  check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad} of ${results.length} passed`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
