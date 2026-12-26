// What Rapt works out about titles itself (app/tv/js/alike.js, morelike.js; design/ui-v1/browse/SPEC.md) on Windows and the
// iPhone, in Chromium: this week's lists take over from the ones in the app, More like this is the file's, with TMDB's
// mixed in, and everything still works when the file can't be had. The TV's: tests/tv/alike.js.
// Run: tests/tv/serve.sh, node scripts/build-web.js phone and serve www/ on 8779, then
// node tests/alike.js <outdir> [desktop|phone]   (PW=<a playwright with browsers>)
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs');
const path = require('path');
const out = path.resolve(process.argv[2] || '.tmp/alike-shots');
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
  // (the file that is downloaded in the background is here now)
  const open = async (seg) => { await ev(async ({ app, seg }) => (await import(`/${app}/ui.js`)).go('lib', { seg }), { app, seg }); await wait((L) => document.querySelectorAll(`${L} .poster[data-i]`).length > 3, 12000, L); };

  const mood = (k, order) => ev(async ({ k, order }) => (await (await import('/tv/js/moods.js')).list('movie', k, order)).map((x) => x.name), { k, order });
  const file = (imdb) => ev(async (id) => (await (await import('/tv/js/alike.js')).like('movie', id, 8000)).map((x) => x.imdb), imdb);
  const SUPERBAD = 'tt0829482';
  await ev(async () => { await (await import('/tv/js/alike.js')).load(8000); });
  check('this week\'s list has the film the app didn\'t come with', (await mood('laugh', 'top'))[0] === 'The New Funny One', (await mood('laugh', 'top')).slice(0, 3));
  check('the file is kept on the device', await ev(async () => (await window.Core.cache.get('titles'))?.v === 1));
  check('how much of each mood a film has', await ev(async (id) => { const f = await (await import('/tv/js/alike.js')).feel('movie', id); return f.laugh > 0.8 && f.scary < 0.2; }, SUPERBAD));
  const want = await file(SUPERBAD);
  const page = async () => {
    await ev(async ({ app, id }) => { (await import(`/${app}/detail.js`)).openTitle({ kind: 'movie', id, imdb: id, name: 'Superbad', year: 2007, genres: ['Comedy'], poster: '' }); }, { app, id: SUPERBAD });
    await wait(() => document.querySelectorAll('.dt-more-h .poster').length > 3, 15000);
    return ev(() => [...document.querySelectorAll('.dt-more-h .poster .cap')].map((x) => x.firstChild.textContent));
  };
  const names = (ids) => ev(async (ids) => Promise.all(ids.map(async (id) => (await (await import('/tv/js/addons.js')).meta('movie', id).catch(() => null))?.name)), ids);
  const row = await page(), likely = (await names(want)).filter(Boolean);
  check('More like this: what the file says is like it, in its order', row.length > 8 && row.filter((n) => likely.includes(n)).length >= row.length * 0.7, row.slice(0, 6));
  check('… never the film itself, no title twice', !row.includes('Superbad') && new Set(row).size === row.length);
  await ev(() => document.querySelector('.dt-more-h')?.scrollIntoView({ block: 'center' })); await shot('more');
  await tap('.dt-more-h .poster', 1500);
  check('a press opens that film', await wait((n) => document.body.innerText.includes(n), 8000, row[0]), row[0]);
  // no file (offline, or the first minutes): the lists in the app, and Cinemeta's genre in the row
  await ev(async () => { await window.Core.cache.set('titles', null); });
  await p.route('**/titles.json', (r) => r.fulfill({ status: 404, body: '' }));
  await p.reload(); await wait(A.ready); await p.waitForTimeout(1200);
  const plain = await mood('laugh', 'top');
  check('without the file: the lists that came with the app', plain.length > 100 && !plain.includes('The New Funny One'), plain.length);
  const r2 = await page();
  check('… and More like this still shows films', r2.length > 3, r2.slice(0, 5));
  check('no page errors', !errs.length, errs.join(' | '));
  await p.context().close();
}
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  for (const app of ['desktop', 'phone']) if (!only || only === app) await run(b, app);
  await b.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
