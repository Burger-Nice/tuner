// Finding something to watch (design/ui-v1/browse/SPEC.md) on Windows and the iPhone, in Chromium: the moods, several
// genres and genres left out, the live count, the tags, Surprise me, what's kept. The TV's: tests/tv/browse.js.
// Run: tests/tv/serve.sh, node scripts/build-web.js phone and serve www/ on 8779, then
// node tests/browse.js <outdir> [desktop|phone]   (PW=<a playwright with browsers>)
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs');
const path = require('path');
const out = path.resolve(process.argv[2] || '.tmp/browse-shots');
const only = process.argv[3] || '';
const H = 'http://127.0.0.1:8899';
fs.mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(60)} ${String(detail).replace(/\s+/g, ' ').slice(0, 220)}`); };
const APPS = {
  desktop: { url: 'http://127.0.0.1:8777/desktop.html', view: { viewport: { width: 1440, height: 900 } }, ready: () => window.__desktopReady },
  phone: { url: process.env.PHONE_URL || 'http://127.0.0.1:8779/index.html', view: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ready: () => window.__tunerTest },
};
async function signIn(p, app, { ev, wait }) {
  if (app === 'tv') { await require('./tv/signin.js')({ p, key: async (k, n = 1, w = 120) => { for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(w); } } }); await p.waitForTimeout(1500); return; }
  await wait(() => document.querySelector('[data-act="noacct"]') || document.querySelector('#siServer'));
  await ev(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 })));   // (a fan of the Grizzlies: someone new has no team until they pick one)
  await ev(() => ['noacct', 'hubtv'].forEach((a) => document.querySelector(`[data-act="${a}"]`)?.click()));
  await wait(() => document.querySelector('#siServer'));
  await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo');
  await ev(() => document.querySelector('#siGo').click());
  await wait(() => window.__tunerTest.state().acc, 15000);
  await wait(() => document.querySelector('[data-act="done"]'), 8000);
  await ev(() => document.querySelector('[data-act="done"]')?.click());
}

async function run(b, app) {
  const A = APPS[app], L = app === 'desktop' ? '.pg-lib' : '[data-screen="lib"]';
  console.log(`--- ${app}`);
  const p = await (await b.newContext(A.view)).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (app === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
  await p.addInitScript((H) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api`, stremioLink: `${H}/stremio-link`, ratingsUrl: `${H}/ratings.json`, tmdbBase: `${H}/tmdb/3`, tmdbImg: `${H}/tmdb-img`, tmdbKey: 'test-tmdb-token' })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
  }, H);
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, ms = 12000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };
  const shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${app}-${n}.png` }); };
  const text = (sel) => ev((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() || '', sel);
  const tap = async (sel, ms = 350) => { const e = await p.waitForSelector(sel, { timeout: 6000 }); await e.scrollIntoViewIfNeeded(); if (app === 'phone') await e.tap(); else await e.click(); await p.waitForTimeout(ms); };
  await p.goto(A.url); await wait(A.ready);
  await signIn(p, app, { ev, wait });
  await ev(async (H) => {
    const acc = JSON.parse(localStorage.getItem('tuner.accounts') || '[]')[0], pre = `tuner.a:${acc.id}:`;
    const r = await fetch(`${H}/stremio-api/api/addonCollectionGet`, { method: 'POST', body: JSON.stringify({ authKey: 'AK-test-1' }) }).then((x) => x.json());
    const ok = r.result.addons.filter((x) => /\/addon\/(cinemeta|northlight)/.test(x.transportUrl));
    localStorage.setItem(pre + 'addons', JSON.stringify(ok.map((x, i) => ({ key: `ad${i}`, url: x.transportUrl, manifest: x.manifest, at: Date.now(), on: true, catalogs: {}, from: 'link', kind: {}, health: {} }))));
  }, H);
  await p.reload(); await wait(A.ready); await p.waitForTimeout(1500);
  const open = async (seg) => { await ev(async ({ app, seg }) => (await import(`/${app}/ui.js`)).go('lib', { seg }), { app, seg }); await wait((L) => document.querySelectorAll(`${L} .poster[data-i]`).length > 3, 12000, L); };
  const names = () => ev((L) => [...document.querySelectorAll(`${L} .poster .cap`)].map((x) => x.firstChild.textContent), L);
  const tags = () => ev((L) => [...document.querySelectorAll(`${L} [data-tag]`)].map((x) => (x.classList.contains('out') ? '-' : '') + x.textContent.trim()).join(), L);
  const all = (s) => (app === 'phone' ? s.replace(/^((?:All|Any) of),(\w+(?:,(?:Romance|Crime|Music))?(?:,War)?)/, '$2,$1') : s);   // (the phone's narrow row: the genres first)
  const count = () => text(app === 'phone' ? `${L} .lb-ctx span` : `${L} .lb-n`);
  const settle = () => p.waitForTimeout(1100);
  // a mood while something is on: Windows has them in a menu then
  const mood = async (k, name) => { if (app === 'phone' || !(await ev((L) => !!document.querySelector(`${L} [data-act="moods"]`), L))) return tap(`${L} [data-pick="${k}"]`); await tap(`${L} [data-act="moods"]`); await ev((n) => [...document.querySelectorAll('.menu .lr')].find((x) => x.textContent.startsWith(n)).click(), name); };
  await open('movie');
  check('the moods are there to press', await ev((L) => document.querySelectorAll(`${L} [data-pick]`).length === 11, L));
  await shot('1-movies');
  await tap(`${L} [data-pick="laugh"]`); await settle();
  const listed = async (k, l) => ev(async ({ k, n }) => { const l = new Set((await (await import('/tv/js/moods.js')).list('movie', k)).map((x) => x.name)); return n.length > 3 && n.every((x) => l.has(x)); }, { k, n: l });
  check('Easy laughs: its tag, and only films from its list', (await tags()) === 'Easy laughs' && await listed('laugh', await names()), `${await tags()} ${(await names()).slice(0, 6)}`);
  await mood('date', 'Date night'); await settle();
  check('another mood takes its place', (await tags()) === 'Date night' && await listed('date', await names()), `${await tags()} ${(await names()).slice(0, 6)}`);
  await shot('2-mood');
  await mood('gem', 'Hidden gems'); await settle();
  const gems = await names();
  check('Hidden gems: its list, no Dune or Moana', await listed('gem', gems) && !gems.some((n) => /Dune|Moana/.test(n)), gems.slice(0, 8).join(', '));
  await shot('2b-gems');
  // a filter narrows a mood; the sheet counts the same films
  const whole = await ev(async () => (await (await import('/tv/js/moods.js')).list('movie', 'gem')).length);
  await tap(`${L} [data-act="filters"]`, 600);
  check('the sheet: no services with a mood', await ev(() => !document.querySelector('.bw-sh [data-k="svc"]')));
  await tap('.bw-g[data-g="Comedy"]'); await settle();
  const gc = await text('.bw-sh [data-act="show"]');
  await tap('.bw-sh [data-act="show"]', 600); await settle();
  check('a genre narrows the mood, and the count agrees', (await tags()) === 'Hidden gems,Comedy' && parseInt(gc.match(/\d+/)) < whole && gc.includes(await count()), `${await tags()} ${gc} / ${await count()} of ${whole}`);
  await tap(`${L} [data-act="surprise"]`); await wait(() => document.querySelector('.bw-tx b'), 5000);
  check('Surprise me offers one of them', await ev(async () => { const n = document.querySelector('.bw-tx b').textContent; return (await (await import('/tv/js/moods.js')).list('movie', 'gem')).some((x) => x.name === n && x.genres.includes('Comedy')); }), await text('.bw-tx b'));
  await shot('2c-surprise');
  await ev(async (app) => { document.querySelector('.bw-card')?.closest('.ov,.sheet,.dialog,[data-ov]'); const u = await import(`/${app}/ui.js`); (u.closeSheet || u.closeAll || u.closeTop || (() => {}))(); }, app); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await tap(`${L} [data-act="clear"]`); await settle();
  check('Clear all: the moods again', await ev((L) => !!document.querySelector(`${L} [data-pick]`), L));
  // the sheet
  await tap(`${L} [data-act="filters"]`, 600);
  await tap('.bw-g[data-g="Comedy"]'); await tap('.bw-g[data-g="Crime"]'); await tap('.bw-g[data-g="Drama"]'); await tap('.bw-g[data-g="Drama"]'); await settle();
  const b1 = await text('.bw-sh [data-act="show"]');
  check('the button counts', b1 === 'Show 8 films', b1);
  check('pressed once wanted, twice left out', await ev(() => document.querySelectorAll('.bw-g.in').length === 2 && document.querySelector('.bw-g.out').dataset.g === 'Drama'));
  await shot('3-sheet');
  await tap('.bw-sh [data-act="match"][data-v="1"]'); await settle();
  check('Any of these: more', parseInt((await text('.bw-sh [data-act="show"]')).match(/\d+/)) > 8, await text('.bw-sh [data-act="show"]'));
  await tap('.bw-sh [data-act="match"][data-v=""]'); await settle();
  await tap('.bw-sh [data-act="show"]', 600); await settle();
  check('the page: the same films, the same count', (await names()).length === 8 && (await count()) === '8 films', `${await count()} ${await names()}`);
  await shot('4-mixed');
  await tap(`${L} [data-tag][data-v="Drama"]`); await settle();
  check('a tag takes itself off', (await tags()) === all('All of,Comedy,Crime') && (await count()) === '9 films', `${await tags()} ${await count()}`);
  await tap(`${L} [data-tag="any"]`); await settle();
  check('All of ⇄ Any of on the page', /Any of/.test(await tags()) && parseInt(await count()) > 40, `${await tags()} ${await count()}`);
  await tap(`${L} [data-tag="any"]`); await settle();
  await tap(`${L} [data-shelf="top"]`); await settle();
  check('Top rated keeps the filter', (await tags()) === all('All of,Comedy,Crime') && (await count()) === '9 films', `${await tags()} ${await count()}`);
  // Surprise me
  await tap(`${L} [data-act="surprise"]`); await wait(() => document.querySelector('.bw-tx b'), 5000);
  const got = new Set([await text('.bw-tx b')]);
  await shot('5-surprise');
  for (let i = 0; i < 8; i++) { await tap('.bw-card [data-act="again"]', 600); got.add(await text('.bw-tx b')); }
  check('Surprise me: every one of the 9, then round again', got.size === 9 && !!(await text('.bw-tx .fa')).match(/\dh \d\dm/), [...got].join(', '));
  await tap('.bw-card [data-act="again"]', 700);
  check('… and never runs dry', !!(await text('.bw-tx b')));
  await tap('.bw-card [data-act="save"]', 700);
  check('Save saves it', (await text('.bw-card [data-act="save"]')) === 'Saved');
  await tap('.bw-card [data-act="open"]');
  check('Open opens its page', await wait(() => window.__tunerTest.state().screen === 'detail', 8000));
  // nothing matches
  await open('movie');
  await tap(`${L} [data-act="filters"]`, 600); await tap('.bw-sh [data-act="reset"]'); await settle();
  check('Clear all in the sheet: never "No films match"', !/^No /.test(await text('.bw-sh [data-act="show"]')), await text('.bw-sh [data-act="show"]'));
  for (const g of ['Western', 'Music', 'War']) await tap(`.bw-g[data-g="${g}"]`);
  await settle();
  check('nothing matches: the button says so', (await text('.bw-sh [data-act="show"]')) === 'No films match');
  await p.waitForTimeout(800);
  check('… and what any of them would give', /^Any of these: \d+ films/.test(await text('.bw-sh [data-act="match"][data-v="1"]')), await text('.bw-sh [data-act="match"][data-v="1"]'));
  await tap('.bw-sh [data-act="show"]', 500); await settle();
  await shot('6-nothing');
  await tap(`${L} .state [data-act="any"]`); await settle();
  check('Any of these genres fills the page', (await names()).length > 0);
  // left out for good: held (right-click), kept by Clear all, a mood and wanting it once
  const hold = (g) => ev((g) => document.querySelector(`.bw-g[data-g="${g}"]`).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })), g);
  await tap(`${L} [data-act="filters"]`, 600); await tap('.bw-sh [data-act="reset"]'); await hold('Horror'); await p.waitForTimeout(200);
  check('held: left out at once', await ev(() => document.querySelector('.bw-g.out')?.dataset.g === 'Horror'));
  await tap('.bw-sh [data-act="always"]'); await tap('.bw-g[data-g="Comedy"]'); await shot('8-always');
  await tap('.bw-sh [data-act="show"]', 500); await settle();
  await tap(`${L} [data-act="clear"]`); await settle();
  check('Clear all keeps what is always left out', (await tags()) === '-Horror' && !(await ev((L) => !!document.querySelector(`${L} [data-act="clear"]`), L)), await tags());
  await mood('date', 'Date night'); await settle();
  check('a mood too', (await tags()).includes('-Horror'), await tags());
  await mood('scary', 'Scare me'); await settle(); const sc = await tags();
  await tap(`${L} [data-act="clear"]`); await settle();
  check('wanted by a mood, then out again', sc === 'Scare me' && (await tags()) === '-Horror', `${sc} → ${await tags()}`);
  await tap(`${L} [data-tag][data-v="Horror"]`); await settle();
  check('its tag takes it off for good', !(await tags()), await tags());
  await tap(`${L} [data-act="filters"]`, 600); for (const g of ['Western', 'Music', 'War']) await tap(`.bw-g[data-g="${g}"]`); await tap('.bw-sh [data-act="match"][data-v="1"]'); await tap('.bw-sh [data-act="show"]', 500); await settle();
  // kept, and each kind its own
  await p.reload(); await wait(A.ready); await p.waitForTimeout(1500);
  await ev(async ({ app }) => (await import(`/${app}/ui.js`)).go('lib', { seg: 'movie' }), { app }); await settle();
  check('kept after a restart', (await tags()) === all('Any of,Western,Music,War'), await tags());
  await open('series');
  check('Series has its own', !(await tags()) && (await names()).length > 3);
  await tap(`${L} [data-act="filters"]`, 600); await tap('.bw-g[data-g="Anime"]'); await tap('.bw-g[data-g="Anime"]'); await tap('.bw-g[data-g="Comedy"]'); await shot('7-series'); await tap('.bw-sh [data-act="show"]', 500); await settle();
  const sr = await names();
  check('comedy series without the anime', sr.length > 3 && !sr.some((n) => /Spy x|KonoSuba|One Punch/.test(n)), sr.join(', '));
  const wide = await ev((L) => { const e = document.querySelector(L); return [e.scrollWidth, e.clientWidth]; }, L);
  check('nothing wider than the screen', wide[0] <= wide[1], wide.join('/'));
  check('no page errors', !errs.length, errs.join(' | '));
}
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  for (const a of Object.keys(APPS)) if (!only || only === a) await run(b, a);
  await b.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
