// Pictures of the cast row and the person pages for a design review: Windows, the iPhone and the TV, in the states a reviewer
// needs. It checks nothing (tests/people.js and tests/tv/people.js do). Run as tests/people.js:
// node tests/people-shots.js <outdir> [desktop|phone]; the TV: node tests/tv/drive.js <outdir> people-shots
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const T = require('./mock-tmdb.js');
const out = path.resolve(process.argv[2]), only = process.argv[3] || '', H = 'http://127.0.0.1:8899';
const APPS = {
  desktop: { url: 'http://127.0.0.1:8777/desktop.html', view: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, ready: () => window.__desktopReady },
  phone: { url: process.env.PHONE_URL || 'http://127.0.0.1:8779/index.html', view: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ready: () => window.__tunerTest },
};
async function run(b, app) {
  const A = APPS[app], p = await (await b.newContext(A.view)).newPage();
  if (app === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
  await p.addInitScript((H) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api`, stremioLink: `${H}/stremio-link`, ratingsUrl: `${H}/ratings.json`, tmdbBase: `${H}/tmdb/3`, tmdbImg: `${H}/tmdb-img`, tmdbKey: 'test-tmdb-token' })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
  }, H);
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, a, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return; await p.waitForTimeout(150); } };
  const shot = async (n, ms = 700) => { await p.waitForTimeout(ms); await p.screenshot({ path: `${out}/${app}-${n}.png` }); };
  const press = async (sel) => { const e = await p.waitForSelector(sel, { timeout: 6000 }); if (app === 'phone') await e.tap(); else { await e.click(); await p.mouse.move(1430, 28); } };
  const D = 'section[data-screen="detail"]:not([hidden])', N = 'section[data-screen="person"]:not([hidden])';
  await p.goto(A.url); await wait(A.ready);
  await wait(() => document.querySelector('[data-act="noacct"]') || document.querySelector('#siServer'));
  await ev(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 })));   // (a fan of the Grizzlies: someone new has no team until they pick one)
  await ev(() => ['noacct', 'hubtv'].forEach((a) => document.querySelector(`[data-act="${a}"]`)?.click())); await wait(() => document.querySelector('#siServer'));
  await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo'); await ev(() => document.querySelector('#siGo').click());
  await wait(() => window.__tunerTest.state().acc, 0, 15000); await wait(() => document.querySelector('[data-act="done"]'), 0, 8000); await ev(() => document.querySelector('[data-act="done"]')?.click()); await p.waitForTimeout(1000);
  const open = (slug) => { const x = T.bySlug(slug); return ev(async ({ app, x }) => (await import(`/${app}/detail.js`)).openTitle({ kind: x.type, id: x.imdb, imdb: x.imdb, tmdb: x.tmdb, name: x.name, year: x.year, genres: x.genres, poster: '' }), { app, x }); };
  const person = async (x) => { await ev(async ({ app, x }) => (await import(`/${app}/person.js`)).openPerson(x), { app, x }); await p.waitForTimeout(200); await wait((s) => document.querySelector(s) && !document.querySelector(`${s} .pn-sk`), N); };
  const scroll = (s, y) => ev(({ s, y }) => document.querySelector(s).scrollTo({ top: y, behavior: 'instant' }), { s, y });
  const cast = () => ev((s) => document.querySelector(`${s} .dt-who`).scrollIntoView({ block: 'center', behavior: 'instant' }), D);

  await ev(async (l) => { const s = await import('/tv/js/state.js'); for (const x of l) s.markWatched({ kind: 'movie', id: x.imdb, name: x.name, _title: x.name, year: x.year }); }, ['heat', 'niceguys', 'rams'].map((s) => T.bySlug(s)));
  await open('heat'); await wait((s) => document.querySelectorAll(`${s} .pp img`).length > 3, D); await shot('film-top', 2500);
  await cast(); await shot('film-cast');
  if (app === 'desktop') { await p.hover(`${D} [data-pi="2"]`); await shot('film-cast-hover'); await ev((s) => document.querySelector(`${s} [data-pi="1"]`).focus(), D); await p.mouse.move(1430, 28); await p.keyboard.press('ArrowRight'); await shot('film-cast-keyboard'); }
  await fetch(`${H}/_tmdb/slow?ms=1800`);
  await press(`${D} [data-pi="3"]`); await shot('person-loading', 500); await fetch(`${H}/_tmdb/reset`);
  await wait((s) => document.querySelectorAll(`${s} .poster`).length > 5, N); await shot('person-top', 1500);
  await press(`${N} .pn-bio`); await shot('person-bio-open'); await press(`${N} .pn-bio`);
  await scroll(N, 760); await shot('person-scrolled');
  if (app === 'desktop') { await p.setViewportSize({ width: 1200, height: 640 }); await scroll(N, 900); await shot('person-small-window'); await p.setViewportSize({ width: 1440, height: 900 }); await scroll(N, 760); }
  if (app === 'desktop') await p.click(`${N} .lb-grid .poster:nth-child(2)`, { button: 'right' }); else await ev((s) => document.querySelector(`${s} .lb-grid .poster:nth-child(5)`).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })), N);
  await shot('person-menu', 1200); await p.keyboard.press('Escape'); if (app === 'phone') await ev(async () => (await import('/phone/ui.js')).closeTopSheet()); await p.waitForTimeout(400);
  await scroll(N, 0); await press(`${N} [data-sec="series"]`); await shot('person-series');
  if (app === 'desktop') { await scroll(N, 0); await p.hover(`${N} .cards .poster:nth-child(2)`); await shot('person-hover'); await p.mouse.move(1430, 28); }
  await open('severance'); await wait((s) => document.querySelectorAll(`${s} .pp img`).length > 3, D); await shot('series-top', 2500); await cast(); await shot('series-cast');
  await person({ name: 'Ava Lind' }); await shot('director-top', 1200);
  await person({ tmdb: 5101, name: 'Rurik Dane' }); await shot('died', 1200);
  await person({ tmdb: 5009, name: 'Victor Holt' }); await scroll(N, 2600); await shot('long-career', 1200); await ev((s) => { const b = [...document.querySelectorAll(`${s} [data-sort="top"]`)].pop() || document.querySelector(`${s} .pn-sort .chip`); b.click(); }, N); await p.waitForTimeout(500); await ev(() => [...document.querySelectorAll('.lr')].find((x) => x.offsetParent && /Top rated/.test(x.textContent))?.click()); await p.waitForTimeout(400); await scroll(N, 700); await shot('long-career-top-rated', 900); await scroll(N, 0); await shot('long-career-top');
  await person({ name: 'Ava Nobody' }); await shot('nothing-found');
  await p.route('**/tmdb/3/**', (r) => r.abort()); await person({ name: 'Tenzin Norgay' }); await p.waitForTimeout(800); await shot('person-half'); await person({ tmdb: 5012, name: 'Ida Vance' }); await shot('person-error'); await p.unroute('**/tmdb/3/**');
  await p.context().close();
}
(async () => {
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  for (const app of ['desktop', 'phone']) if (!only || only === app) await run(b, app);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
