// The look (design/brand-v7/rapt/BUILD-PLAN.md 1, stage 1; app/tv/js/look.js, looks.js, tv.html's start script):
// Classic by default; Rapt set through storage starts with its own Home and menu (stage 2), the rest Classic's; the look's
// keys never sync; a Rapt start is counted until it comes up (any first screen, or behind a play taken over), and after two failed starts the app starts in Classic and
// says so once; the release's raptOff flag forces Classic (and says so once); the screen list falls back to Classic's
// screen by screen; the player is told the look with every play; the build preloads only the chosen look's files.
// Run: tests/tv/serve.sh (the fake servers and app/ on 8777), then node tests/tv/look-test.js <out dir>  (exit 1 on a FAIL)
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs');
const path = require('path');
const out = process.argv[2] || '.tmp/look-shots';
fs.mkdirSync(out, { recursive: true });
const APP = 'http://127.0.0.1:8777/tv.html';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(60)} ${String(detail).slice(0, 160)}`); return ok; };
const NBA = { 'tuner.nbaBase': 'http://127.0.0.1:8899/espn', 'tuner.nbaWebBase': 'http://127.0.0.1:8899/espnweb', 'tuner.nbaContentBase': 'http://127.0.0.1:8899/espncontent' };

(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  // the fake ESPN, a test build's hooks, and a stand-in native bridge that keeps what each play was sent
  await ctx.addInitScript((nba) => {
    for (const [k, v] of Object.entries(nba)) localStorage.setItem(k, JSON.stringify(v));
    window.TUNER_TEST = 1;
    if (sessionStorage.getItem('fakeNative')) {
      window.__plays = [];
      window.TUNER_NATIVE = {
        // (fakePlaying: the player is still up with that session, as when the page reloads behind it)
        platform: 'test', ready: Promise.resolve({ version: '', code: 0, tv: true, playing: +sessionStorage.getItem('fakePlaying') || 0 }), info: () => ({ version: '', code: 0, tv: true, playing: +sessionStorage.getItem('fakePlaying') || 0 }), version: async () => '',
        updates: { status: () => ({ state: 'idle' }), check: () => {}, install: () => {}, onStatus: () => {} },
        player: { play: async (o) => { window.__plays.push(JSON.parse(JSON.stringify(o))); return { ok: true, session: window.__plays.length }; }, stop: () => {}, command: () => Promise.resolve(), onEvent: () => ({ remove() {} }) },
        onBack: () => {}, onResume: () => {}, exit: () => {},
      };
    }
  }, NBA);
  const ev = (f, a) => p.evaluate(f, a);
  const key = async (k, n = 1, w = 120) => { for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(w); } };
  const ls = (k) => ev((k) => localStorage.getItem(k), k);
  const setLs = (o) => ev((o) => { for (const [k, v] of Object.entries(o)) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } }, o);
  const launched = () => p.waitForFunction(() => !document.getElementById('app').classList.contains('l-on'), null, { timeout: 20000 });
  const homeDrawn = () => p.waitForFunction(() => window.__tunerTest?.state().screen === 'home' && !!document.querySelector('[data-screen="home"] .hf-e, [data-screen="home"].rapt .r-row .fx, [data-screen="home"].rapt .r-block .fx'), null, { timeout: 20000 });
  const toastText = () => ev(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; });
  const shot = (n) => p.screenshot({ path: path.join(out, `${n}.png`) });
  // What a start drew: the look, each screen's def (Classic's names), the top bar's markup and Home's structure
  const drawn = () => ev(() => ({
    look: document.documentElement.dataset.look, state: window.__tunerTest.state().look,
    bar: document.getElementById('topbar').innerHTML,
    home: [...document.querySelectorAll('[data-screen="home"] .hf > div')].map((d) => d.className).join(' '),
    lines: [...document.querySelectorAll('[data-screen="home"] .hf-e, [data-screen="home"].rapt .r-row .fx')].length,
  }));

  // ---------- 1. the default: Classic ----------
  await p.goto(APP);
  check('no look chosen: the page is marked Classic', await ev(() => document.documentElement.dataset.look) === 'classic');
  check('no look chosen: the start is not counted', (await ls('tuner.lookTries')) === null);
  await require('./signin.js')({ p, key });
  await homeDrawn(); await p.waitForTimeout(1500);
  const classic = await drawn();
  check('Classic: the app reports the look', classic.state === 'classic', classic.state);
  await shot('01-classic-home');
  // what Classic's tab walk looks like (for the same walk in Rapt below)
  const walk = async () => {
    const seen = [];
    await ev(() => window.__tunerTest.go('home')); await p.waitForTimeout(600);
    await key('ArrowUp', 3, 200);
    for (let i = 0; i < 6; i++) { await key('ArrowRight', 1, 450); seen.push(await ev(() => `${document.activeElement?.dataset?.tab}:${window.__tunerTest.state().screen}`)); }
    await key('Escape', 1, 500); seen.push(await ev(() => `back:${window.__tunerTest.state().screen}:${document.activeElement?.dataset?.tab || ''}`));
    await key('Escape', 1, 500); seen.push(await ev(() => `back:${window.__tunerTest.state().screen}`));
    return seen.join(' ');
  };
  const classicWalk = await walk();   // (Rapt's menu has its own order, so its walk is checked on its own below)

  // ---------- 2. Rapt set through storage: its own Home and menu (stage 2), every other screen Classic's ----------
  await setLs({ 'tuner.look': '"rapt"' });
  await p.reload();
  check('Rapt chosen: the page is marked Rapt', await ev(() => document.documentElement.dataset.look) === 'rapt');
  check('Rapt chosen: the start is counted while it starts', (await ls('tuner.lookTries')) === '1', await ls('tuner.lookTries'));
  await launched(); await homeDrawn(); await p.waitForTimeout(1500);
  const rapt = await drawn();
  check('Rapt: the app reports the look', rapt.state === 'rapt', rapt.state);
  check('Rapt: Home drawn clears the count', (await ls('tuner.lookTries')) === null, await ls('tuner.lookTries'));
  check('Rapt: its own top bar (the menu)', rapt.bar !== classic.bar && /r-mi/.test(rapt.bar) && !/class="tab /.test(rapt.bar));
  check('Rapt: its own Home, drawn', rapt.lines > 0 && !/hf-mq/.test(rapt.home), `${rapt.home} / ${rapt.lines} items`);
  check('Rapt: every other screen is Classic\'s', await ev(async () => {
    const L = await import('/tv/js/looks.js'), R = await import('/tv/js/router.js');
    return L.CLASSIC.every((s) => (s.name === 'home' ? R.screenDef('home') !== s : R.screenDef(s.name) === s));
  }));
  const raptWalk = await walk();
  check('Rapt: the menu\'s dwell and Back work as Classic\'s tabs (its order: Home, Series, Films, NBA, Live, Search, Saved)', /^series:series movie:movie nba:nba live:live search:search saved:saved back:home:\w* back:home/.test(raptWalk), raptWalk);
  await shot('02-rapt-home');
  check('Rapt: its styles stay on its own parts (never on the page as a whole)', await ev(() => !document.documentElement.classList.contains('rapt') && !document.body.classList.contains('rapt') && !document.getElementById('app').classList.contains('rapt')));

  // ---------- 3. never synced ----------
  check('the look\'s keys never sync', await ev(async () => {
    const Y = await import('/tv/js/account/sync.js');
    return ['look', 'lookTries', 'lookOff', 'lookNote'].every((k) => !Y.synced(k)) && !Y.SHARED.includes('look') && Y.synced('settings');
  }));
  check('the look is not a setting (nothing for the settings sync to carry)', await ev(() => !('look' in window.Core.settings())));
  check('the first sign-in\'s copy leaves the look out', await ev(async () => {
    const src = await (await fetch('/tv/js/account/merge.js')).text();
    const re = new RegExp(src.match(/if \((\/\^tuner\\\.\([^/]+\/)\.test\(k\)/)[1].slice(1, -1));
    return ['tuner.look', 'tuner.lookTries', 'tuner.lookOff', 'tuner.lookNote'].every((k) => !re.test(k)) && re.test('tuner.settings');
  }));

  // ---------- 4. two failed starts in a row: Classic, said once ----------
  await setLs({ 'tuner.look': '"rapt"', 'tuner.lookTries': null, 'tuner.lookNote': null });
  await p.route('**/tv/js/main.js', (r) => r.abort());   // a start that never gets to draw
  await p.reload(); await p.waitForTimeout(800);
  check('a failed Rapt start: counted once', (await ls('tuner.lookTries')) === '1', await ls('tuner.lookTries'));
  await p.reload(); await p.waitForTimeout(800);
  check('a second failed Rapt start: counted twice', (await ls('tuner.lookTries')) === '2', await ls('tuner.lookTries'));
  await p.unroute('**/tv/js/main.js');
  await p.reload();
  check('after two failed starts: this start is Classic', await ev(() => document.documentElement.dataset.look) === 'classic');
  check('after two failed starts: the choice goes back to Classic', (await ls('tuner.look')) === '"classic"', await ls('tuner.look'));
  await launched(); await homeDrawn(); await p.waitForTimeout(600);
  const t1 = await toastText();
  check('after two failed starts: he is told', /didn.t start twice/.test(t1), t1);
  await shot('03-fallback-toast');
  await p.reload(); await launched(); await homeDrawn(); await p.waitForTimeout(600);
  check('…once', !/didn.t start twice/.test(await toastText()));
  // A Rapt start whose own parts don't load goes on in Classic's and still counts
  await setLs({ 'tuner.look': '"rapt"', 'tuner.lookTries': null });
  await p.route('**/tv/js/rapt/screens.js', (r) => r.abort());
  await p.reload(); await launched(); await homeDrawn(); await p.waitForTimeout(800);
  check('Rapt\'s parts not loading: Home still draws (Classic\'s)', await ev(() => !!document.querySelector('[data-screen="home"] .hf-e')));
  check('Rapt\'s parts not loading: the start still counts as failed', (await ls('tuner.lookTries')) === '1', await ls('tuner.lookTries'));
  await p.unroute('**/tv/js/rapt/screens.js');
  errs.splice(0);   // (the aborted loads' own errors)

  // ---------- 4b. a start that comes up behind a play is not a failed one (Home doesn't draw while something plays) ----------
  // The page reloads behind the full-screen player (Android ends it for memory) and takes the play over again
  // (player.js playingNow): it came up, so it doesn't count, however many times it happens during one film.
  const film = JSON.stringify({ session: 1, index: 0, items: [{ kind: 'movie', id: 'tt0000001', name: 'A film', url: 'http://127.0.0.1:8899/movie/demo/demo/1.mp4' }], at: Date.now() });
  await setLs({ 'tuner.look': '"rapt"', 'tuner.lookTries': null, 'tuner.lookNote': null, 'tuner.playingNow': film });
  await ev(() => { sessionStorage.setItem('fakeNative', '1'); sessionStorage.setItem('fakePlaying', '1'); });
  const behindPlay = async () => {
    await p.reload();
    const counted = await ls('tuner.lookTries');
    await launched();
    await p.waitForFunction(() => window.__tunerTest?.state().watching, null, { timeout: 20000 });
    await p.waitForTimeout(800);
    return { counted, tries: await ls('tuner.lookTries'), look: await ev(() => document.documentElement.dataset.look), lines: await ev(() => document.querySelectorAll('[data-screen="home"] .hf-e, [data-screen="home"].rapt .r-row .fx').length) };
  };
  const r1 = await behindPlay();
  check('a reload behind a play: the start is counted while it starts', r1.counted === '1', r1.counted);
  check('a reload behind a play: the play is taken over and Home does not draw', r1.look === 'rapt' && r1.lines === 0, JSON.stringify(r1));
  check('a reload behind a play: it came up, so the count is cleared', r1.tries === null, r1.tries);
  const r2 = await behindPlay(), r3 = await behindPlay();
  check('two more reloads behind the play: never counted as failed', r2.tries === null && r3.tries === null && r3.look === 'rapt', `${r2.tries} ${r3.tries} ${r3.look}`);
  check('…and no fallback notice', !/didn.t start twice/.test(await toastText()) && (await ls('tuner.look')) === '"rapt"');
  // A start behind a play that really breaks still counts, and two of them fall back
  await p.route('**/tv/js/main.js', (r) => r.abort());
  await p.reload(); await p.waitForTimeout(800);
  await p.reload(); await p.waitForTimeout(800);
  check('behind a play, two starts that never come up: counted twice', (await ls('tuner.lookTries')) === '2', await ls('tuner.lookTries'));
  await p.unroute('**/tv/js/main.js');
  await p.reload(); await launched();
  check('…and the next start is Classic', await ev(() => document.documentElement.dataset.look) === 'classic' && (await ls('tuner.look')) === '"classic"');
  await ev(() => { sessionStorage.removeItem('fakeNative'); sessionStorage.removeItem('fakePlaying'); });
  await setLs({ 'tuner.playingNow': null, 'tuner.lookNote': null });
  // A Rapt screen that throws as it opens (its code loaded, but it didn't bring the app up) counts, twice falls back
  await setLs({ 'tuner.look': '"rapt"', 'tuner.lookTries': null });
  await p.route('**/tv/js/rapt/screens.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const screens = { home: { name: 'home', enter() { throw new Error('a broken Rapt Home'); } } }; export const bar = null;" }));
  await p.reload(); await p.waitForTimeout(3500);
  check('a Rapt Home that throws: the start counts as failed', (await ls('tuner.lookTries')) === '1', await ls('tuner.lookTries'));
  await p.reload(); await p.waitForTimeout(3500);
  check('…twice', (await ls('tuner.lookTries')) === '2', await ls('tuner.lookTries'));
  await p.unroute('**/tv/js/rapt/screens.js');
  await p.reload(); await launched(); await homeDrawn();
  check('…and the next start is Classic, Home drawn', await ev(() => document.documentElement.dataset.look) === 'classic');
  await setLs({ 'tuner.lookNote': null });
  errs.splice(0);   // (the aborted loads' and the broken Home's own errors)

  // ---------- 5. the remote flag ----------
  await setLs({ 'tuner.look': '"rapt"', 'tuner.lookTries': null, 'tuner.lookOff': 'true', 'tuner.lookNote': null });
  await p.reload();
  check('raptOff: Rapt chosen but this start is Classic', await ev(() => document.documentElement.dataset.look) === 'classic');
  check('raptOff: the choice is kept for when it is lifted', (await ls('tuner.look')) === '"rapt"');
  await launched(); await homeDrawn(); await p.waitForTimeout(600);
  const t2 = await toastText();
  check('raptOff: he is told', /switched off for now/.test(t2), t2);
  await p.reload(); await launched(); await homeDrawn(); await p.waitForTimeout(600);
  check('raptOff: …once', !/switched off/.test(await toastText()) && (await ls('tuner.lookOff')) === '"told"');
  check('raptOff: the update check sets and lifts it', await ev(async () => {
    const L = await import('/tv/js/look.js');
    L.remoteOff(true); const kept = localStorage.getItem('tuner.lookOff') === '"told"';   // (on again: not told twice)
    L.remoteOff(false); const lifted = localStorage.getItem('tuner.lookOff') === null;
    L.remoteOff(true); const on = localStorage.getItem('tuner.lookOff') === 'true';
    L.remoteOff(false);
    return kept && lifted && on;
  }));
  check('raptOff lifted: Rapt again', await (async () => { await p.reload(); return ev(() => document.documentElement.dataset.look === 'rapt'); })());
  check('native.js reads raptOff from android.json', /remoteOff\(latest\.raptOff === true\)/.test(fs.readFileSync(path.join(__dirname, '../../app/tv/js/native.js'), 'utf8')));
  {
    const tmp = path.join(out, 'android.json');
    const run = (env) => { require('child_process').execFileSync(process.execPath, [path.join(__dirname, '../../scripts/android-manifest.js'), '0.4.1', '1', tmp], { env: { ...process.env, ...env }, stdio: 'ignore' }); return JSON.parse(fs.readFileSync(tmp, 'utf8')); };
    check('android.json: no raptOff unless asked', !('raptOff' in run({ TUNER_RAPT_OFF: '' })));
    check('android.json: TUNER_RAPT_OFF=1 writes raptOff: true', run({ TUNER_RAPT_OFF: '1' }).raptOff === true);
  }

  // ---------- 6. the screen list ----------
  check('the screen list falls back to Classic screen by screen', await ev(async () => {
    const L = await import('/tv/js/looks.js');
    const names = L.CLASSIC.map((s) => s.name);
    const none = L.screensFor({});
    const fake = { name: 'home' }, extra = { name: 'reel' };
    const mixed = L.screensFor({ home: fake, reel: extra });
    return none.every((s, i) => s === L.CLASSIC[i])
      && mixed[0] === fake && mixed.slice(1, names.length).every((s, i) => s === L.CLASSIC[i + 1]) && mixed[names.length] === extra && mixed.length === names.length + 1
      && names.join() === 'home,live,movie,series,detail,nba,game,team,search,saved,account,first';
  }));
  check('Rapt\'s parts in stage 2: its Home and menu, every other screen Classic\'s', await ev(async () => {
    const L = await import('/tv/js/looks.js');
    const r = await L.lookParts('rapt');
    return L.lookParts('classic') === null && typeof r.bar?.html === 'function' && r.screens.length === L.CLASSIC.length && r.screens.every((s, i) => (i === 0 ? s !== L.CLASSIC[0] && s.name === 'home' : s === L.CLASSIC[i]));
  }));
  check('a look\'s own top bar draws into #topbar, and Classic\'s comes back', await ev(async () => {
    const R = await import('/tv/js/router.js');
    // (this page is Rapt: its menu is the bar; Classic's is drawn with useBar(null), then the menu put back)
    const menu = document.documentElement.dataset.look === 'rapt' ? (await import('/tv/js/rapt/menu.js')).bar : null;
    const before = document.getElementById('topbar').innerHTML;
    R.useBar({ html: ({ sel, tab }) => `<button class="tab fx sel" tabindex="-1" data-tab="${sel || tab}">X</button>` });
    const own = document.querySelectorAll('#topbar .tab').length === 1;
    R.useBar(null);
    const classic = !!document.querySelector('#topbar .tab.srch') && document.querySelectorAll('#topbar .tab').length === 7;
    R.useBar(menu);
    return own && classic && document.getElementById('topbar').innerHTML === before;
  }));

  // ---------- 7. the player is told the look ----------
  await setLs({ 'tuner.look': '"rapt"', 'tuner.lookOff': null, 'tuner.lookTries': null });
  await ev(() => sessionStorage.setItem('fakeNative', '1'));
  await p.reload(); await launched(); await homeDrawn(); await p.waitForTimeout(800);
  const playLook = async () => ev(async () => {
    const P = await import('/tv/js/player.js'), C = await import('/tv/js/catalog.js');
    await C.ensure('live'); const ch = C.catalog.live.items.find((c) => !c._sep);
    await P.playLive(ch, [ch], 'All channels');
    return window.__plays.map((o) => o.look).join(',');
  });
  const lr = await playLook();
  check('Rapt: the player is sent look: rapt', lr === 'rapt', lr);
  await setLs({ 'tuner.look': '"classic"' });
  await p.reload(); await launched(); await homeDrawn(); await p.waitForTimeout(800);
  const lc = await playLook();
  check('Classic: the player is sent look: classic', lc === 'classic', lc);
  await ev(() => sessionStorage.removeItem('fakeNative'));
  await setLs({ 'tuner.look': null });

  // ---------- 8. the build: only the chosen look's files are preloaded ----------
  {
    const www = fs.readFileSync(path.join(__dirname, '../../www/index.html'), 'utf8');
    const files = JSON.parse(www.match(/window\.TUNER_LOOKFILES = (.*?);<\/script>/)?.[1] || 'null');
    const static_ = [...www.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
    check('build: Rapt\'s own files are named for Rapt only', files && files.rapt?.includes('tv/js/rapt/screens.js'), JSON.stringify(files));
    check('build: Rapt\'s files are not in the always-preloaded list', files && files.rapt.every((f) => !static_.includes(f)) && static_.includes('tv/js/screens/home.js') && static_.includes('tv/js/looks.js'));
    check('build: the start script comes before every other script', www.indexOf('TUNER_LOOKFILES') < www.indexOf('id="look-start"') && www.indexOf('id="look-start"') < www.indexOf('<script', www.indexOf('id="look-start"') + 20) && www.indexOf('<link rel="stylesheet"') > www.indexOf('id="look-start"'));
  }

  // ---------- 9. the Stremio sync notices: shown by ui.js (all three apps load it), not by a TV screen ----------
  check('TV: the Stremio sync notice shows', await ev(async () => {
    const St = await import('/tv/js/state.js');
    St.emit('addon-toast', 'Stremio sync test notice');
    const t = document.getElementById('toast');
    return !!t && !t.hidden && t.textContent === 'Stremio sync test notice';
  }));
  {
    const js = path.join(__dirname, '../../app/tv/js');
    const n = (f) => (fs.readFileSync(path.join(js, f), 'utf8').match(/on\('addon-toast'/g) || []).length;
    check('the notice has one listener, in ui.js (none in screens/addons.js)', n('ui.js') === 1 && n('screens/addons.js') === 0);
  }

  check('no console errors', !errs.length, errs.join(' | '));
  await b.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length} of ${results.length} checks passed`);
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
