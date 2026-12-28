// PW=<playwright> node tests/trailers.js tv|desktop|phone <outdir>: the Trailer button on a film's and a series' page
// (app/tv/js/trailers.js, design/ui-v1/trailers/SPEC.md). Start tests/tv/serve.sh first; for the iPhone also build
// (node scripts/build-web.js phone) and serve www/ on 8779. YouTube is never reached: the test answers for its pictures
// and takes the link where the app hands it over.
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const fs = require('fs');
const which = process.argv[2] || 'tv', out = process.argv[3] || '/tmp/trailers', H = 'http://127.0.0.1:8899';
const URLS = { tv: 'http://127.0.0.1:8777/tv.html', desktop: 'http://127.0.0.1:8777/desktop.html', phone: process.env.PHONE_URL || 'http://127.0.0.1:8779/index.html' };
fs.mkdirSync(out, { recursive: true });
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(74)} ${ok ? '' : JSON.stringify(detail)}`); };
// two pictures as YouTube sends them: 320 wide for a video that is up, 120 for one that isn't
const svg = (w) => ({ status: w === 120 ? 404 : 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="90"/>` });
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'], ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}) });
  const ctx = await b.newContext(which === 'phone' ? { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : which === 'tv' ? { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 } : { viewport: { width: 1456, height: 820 } });
  const p = await ctx.newPage(), errs = [], opened = [], gone = new Set();
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.route(/i\.ytimg\.com/, (r) => r.fulfill(svg(gone.has(r.request().url().match(/vi\/([^/]+)/)[1]) ? 120 : 320)));
  await p.route(/www\.youtube\.com/, (r) => { opened.push(r.request().url()); return r.fulfill({ status: 204 }); });
  let videosOnly = null;   // what TMDB answers for a title with its videos: null = the fake one's
  await p.route(/\/tmdb\/3\/(movie|tv)\/\d+\?.*videos/, (r) => (videosOnly === 'down' ? r.abort() : r.continue()));
  await p.exposeFunction('__opened', (u) => { opened.push(u); });
  let has = true;
  if (which === 'tv') {
    await p.exposeFunction('__launch', (u) => { if (has) opened.push(u); return { ok: has }; });
    await p.addInitScript(() => {
      const info = { tv: true, version: 'test', code: 1, openApp: true }, no = async () => ({});
      window.TUNER_NATIVE = { platform: 'android', ready: Promise.resolve(info), info: () => info, version: async () => 'test', updates: { status: () => ({ state: 'current' }), check() {}, install() {}, onStatus() {} },
        player: { play: no, stop: no, command: no, onEvent() {} }, reports: no, onBack() {}, onResume() {}, exit() {}, lastCause: no, lastPlay: no, openApp: (o) => window.__launch(o.uri) };
    });
  }
  if (which === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
  await p.addInitScript(([H, w]) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api`, stremioLink: `${H}/stremio-link`, ratingsUrl: `${H}/ratings.json`, acctHost: 'http://127.0.0.1:8790', tmdbBase: `${H}/tmdb/3`, tmdbImg: `${H}/tmdb-img` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
    if (!sessionStorage.nokey) localStorage.setItem('tuner.tmdbKey', JSON.stringify('test-tmdb-token')); else localStorage.removeItem('tuner.tmdbKey');
    if (w === 'desktop') window.tuner.openExternal = (u) => { window.__opened(u); return Promise.resolve(true); };
  }, [H, which]);
  const ev = (f, a) => p.evaluate(f, a);
  const until = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await Promise.resolve(f()).catch(() => false)) return true; await p.waitForTimeout(100); } return false; };
  const key = async (k, n = 1, w = 120) => { for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(w); } };
  const ready = () => until(() => ev(() => !!window.__tunerTest?.state().acc), 15000);
  const shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${which}-${n}.png` }); };
  // ---------- sign in, with the add-ons that have copies ----------
  await p.goto(URLS[which]); await p.waitForTimeout(1500);
  if (which === 'tv') await require('./tv/signin.js')({ p, key });
  else {
    await until(() => ev(() => !!document.querySelector('[data-act="noacct"], #siServer')));
    await ev(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 })));   // (a fan of the Grizzlies: someone new has no team until they pick one)
  await ev(() => ['noacct', 'hubtv'].forEach((a) => document.querySelector(`[data-act="${a}"]`)?.click()));
    await p.waitForSelector('#siServer');
    await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo');
    await ev(() => document.querySelector('#siGo').click());
  }
  await ready();
  await ev(async (H) => {
    const acc = JSON.parse(localStorage.getItem('tuner.accounts') || '[]')[0], pre = `tuner.a:${acc.id}:`;
    const r = await fetch(`${H}/stremio-api/api/addonCollectionGet`, { method: 'POST', body: JSON.stringify({ authKey: 'AK-test-1' }) }).then((x) => x.json());
    const ok = r.result.addons.filter((x) => /\/addon\/(cinemeta|northlight)/.test(x.transportUrl));
    localStorage.setItem(pre + 'addons', JSON.stringify(ok.map((x, i) => ({ key: `ad${i}`, url: x.transportUrl, manifest: x.manifest, at: Date.now(), on: true, catalogs: {}, from: 'link', kind: {}, health: {} }))));
  }, H);
  const reload = async () => { await p.reload(); await ready(); await p.waitForTimeout(1200); };
  await reload();
  // ---------- the rule, on its own ----------
  const rank = (list, lang) => ev(async ([l, g]) => (await import('/tv/js/trailers.js')).rankVideos(l, g).map((x) => x.id[0] + (x.season || '')).join(''), [list.map((x) => ({ site: 'YouTube', type: 'Trailer', iso_639_1: 'en', official: true, size: 1080, published_at: '2020-02-01', ...x, key: x.key.padEnd(11, '_') })), lang]);
  check('a trailer before a teaser, an earlier one before a later one', await rank([{ key: 't', type: 'Teaser', published_at: '2019-01-01' }, { key: 'b', published_at: '2020-05-01' }, { key: 'a' }, { key: 'c', type: 'Clip' }]) === 'abt');
  check('English first, then the title\'s own language, never another', await rank([{ key: 'k', iso_639_1: 'ko' }, { key: 'f', iso_639_1: 'fr' }, { key: 'e', type: 'Teaser' }], 'ko') === 'ek');
  check('TV spots and re-releases after a fan\'s upload, all after the main one', /^mu(rs|sr)$/.test(await rank([{ key: 's', name: 'TV Spot: Run' }, { key: 'r', name: '25th Anniversary Trailer' }, { key: 'u', official: false }, { key: 'm', published_at: '2021-01-01' }])));
  check('later seasons\' last, and they say which', await rank([{ key: 'x', name: 'Season 5 Official Trailer' }, { key: 'y', name: 'Season 1 Trailer', type: 'Teaser' }, { key: 'z', name: 'The Final Season | Trailer' }]) === 'yx5z99', await rank([{ key: 'x', name: 'Season 5 Official Trailer' }, { key: 'y', name: 'Season 1 Trailer', type: 'Teaser' }, { key: 'z', name: 'The Final Season | Trailer' }]));
  check('only YouTube, and only real ids', await rank([{ key: 'v', site: 'Vimeo' }, { key: 'x"/../evil_too_long' }]) === '');
  check('the provider\'s: an id, a link, or nothing', (await ev(async () => { const { idIn } = await import('/tv/js/trailers.js'); return ['abcdefghijk', 'https://youtu.be/abcdefghijk?t=1', 'https://www.youtube.com/watch?app=1&v=abcdefghijk', 'https://www.youtube.com/embed/abcdefghijk', 'nope', '', null].map(idIn).join(); })) === 'abcdefghijk,abcdefghijk,abcdefghijk,abcdefghijk,,,');
  check('a film called "Series 7" isn\'t a season', await ev(async () => (await import('/tv/js/trailers.js')).rankVideos([{ site: 'YouTube', key: 'series7____', type: 'Trailer', iso_639_1: 'en', name: 'Series 7: The Contenders' }], 'en', false)[0].season) === 0);
  check('seasons in words too', await ev(async () => { const { seasonIn } = await import('/tv/js/trailers.js'); return ['Season Two | Trailer', 'S3 Trailer', 'Season One', 'Class of S 9', 'Series 4'].map(seasonIn).join(); }) === '2,3,0,0,4');
  // ---------- the button ----------
  const open = async (imdb, kind, name = require('./mock-tmdb.js').TITLES.find((x) => x.imdb === imdb)?.name || (imdb === 'tt9000020' ? 'The Bear' : 'The Long Night')) => {
    await ev(async ([w, it]) => { const SH = await import('/tv/js/shelves.js'); if (w === 'tv') return SH.openItem(it); return (await import(`/${w}/detail.js`)).openTitle(it); }, [which, { kind, id: imdb, imdb, name, src: 'cinemeta' }]);
    await until(() => ev((s) => !!document.querySelector(s)?.textContent.trim(), D + ' [data-act="play"]')); await p.waitForTimeout(1600);
  };
  const D = which === 'desktop' ? '.pg-detail' : '[data-screen="detail"]', T = `${D} [data-act="trailer"]`;
  const T1 = require('./mock-tmdb.js').bySlug;
  const label = () => ev((s) => [...document.querySelectorAll(s)].find((x) => x.offsetParent)?.innerText.trim() || '', T);
  const press = () => ev((s) => [...document.querySelectorAll(s)].find((x) => x.offsetParent).click(), T);
  const last = async () => { await until(async () => opened.length, 6000); await p.waitForTimeout(900); return opened.splice(0); };
  const wipe = () => ev(async () => { (await import('/tv/js/trailers.js')).forget(); (await import('/tv/js/tmdb.js')).forgetCache(); });
  const link = (u) => (which === 'tv' ? `intent://${u.slice(8)}#Intent;scheme=https;package=com.google.android.youtube.tv;end` : u);
  const watch = (id) => link(`https://www.youtube.com/watch?v=${id.padEnd(11, '_')}`);
  // everything in the button's row inside the screen, nothing cut, and its place to the others
  const fits = () => ev((s) => { const row = document.querySelector(s).parentElement, max = document.documentElement.clientWidth - (innerWidth === 960 ? 48 : 12); return [...row.children].filter((x) => x.offsetWidth && (x.getBoundingClientRect().right > max + 1 || (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow !== 'visible'))).map((x) => `${x.textContent.trim()} ${Math.round(x.getBoundingClientRect().right)}`); }, T);

  const film = T1('hailmary'), bb = T1('breakingbad'), bw = T1('boardwalk'), rams = T1('rams'), solo = T1('freesolo');
  await open(film.imdb, 'movie');
  check('a film has Trailer', await label() === 'Trailer', await label());
  check('its row fits', !(await fits()).length, await fits());
  await shot('film');
  if (which === 'tv') {
    check('Play has the focus, not Trailer', await ev(() => document.activeElement.dataset.act) === 'play');
    await key('ArrowRight', 2, 200); check('two to the right of Play: Trailer', await ev(() => document.activeElement.dataset.act) === 'trailer', await ev(() => document.activeElement.outerHTML.slice(0, 120)));
    await shot('film-focus'); await key('Enter');
  } else await press();
  await p.waitForTimeout(100); await p.screenshot({ path: `${out}/${which}-opening.png` });
  let o = await last();
  check('it opens the official English trailer in YouTube', o.join() === watch('hailmart1'), o);
  if (which === 'tv') check('the focus is still on Trailer after it', await ev(() => document.activeElement.dataset.act) === 'trailer');
  await press(); await press(); o = await last();
  check('a double press opens it once', o.length === 1, o);
  gone.add('sinnerst1__'); await open(T1('sinners').imdb, 'movie'); await press(); o = await last();   // (other films: a picture seen once is kept by the page)
  check('that one was taken down: the next best', o.join() === watch('sinnerst2'), o);
  for (const x of ['t1', 't2', 'sp', 'te', 'cin']) gone.add(`weapons${x}`.padEnd(11, '_').slice(0, 11));
  await open(T1('weapons').imdb, 'movie'); await press(); await p.waitForTimeout(400); const said = await p.locator('#toast .toast').isVisible(); await shot('gone'); o = await last();
  check('all of them gone: YouTube\'s search, with its name and year', o.length === 1 && decodeURIComponent(o[0]).includes('results?search_query=Weapons 2025 official trailer'), o);
  check('and it says so, where he can see it', said);
  // his last press wins: Play while the trailer is still opening (the first one gone, so it waits a moment)
  await open(T1('ozark').imdb, 'series'); for (const x of ['t1', 't2', 'te', 'sp', 'cin']) gone.add(`ozark${x}`.padEnd(11, '_'));
  if (which !== 'tv') {   // another app's button: Open in Infuse, or in its own window
    const n = await ev(async ([w, s]) => { [...document.querySelectorAll(s)].find((x) => x.offsetParent)?.click(); await new Promise((r) => setTimeout(r, 400)); const up = !document.querySelector('#toast').hidden; (await import(`/${w}/streams.js`)).handOff('data:,', 'Infuse'); return up; }, [which, T]);
    o = (await last()).filter((x) => /youtu/.test(x)); check('another app picked while it opens: no YouTube after it', n && !o.length, { n, o });
  }
  await ev(async (s) => { window.__t = await import('/tv/js/trailers.js'); [...document.querySelectorAll(s)].find((x) => x.offsetParent).click(); }, T); await p.waitForTimeout(500);
  const wait = await p.locator('#toast .toast').isVisible(); await ev((s) => [...document.querySelectorAll(s)].find((x) => x.offsetParent).click(), `${D} [data-act="play"]`);
  o = await last(); check('Play while it opens: no YouTube after it', wait && !o.length, { wait, o });
  await ev(() => window.__tunerTest?.stop?.()); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  gone.clear();
  if (which === 'tv') { has = false; await press(); check('no YouTube on the TV: it says so', await until(() => ev(() => /YouTube isn’t on this TV/.test(document.body.textContent)), 5000)); has = true; await p.waitForTimeout(3300); }
  await open(bb.imdb, 'series');
  check('a series has it', await label() === 'Trailer', await label());
  check('its row fits', !(await fits()).length, await fits());
  await shot('series');
  await press(); o = await last(); check('the show\'s own, not a later season\'s', o.join() === watch('breakint1'), o);
  await open(rams.imdb, 'movie'); await press(); o = await last();
  check('no English one: the title\'s own language', o.join() === watch('ramsis'), o);
  await open(solo.imdb, 'movie');
  check('a film nobody has a trailer of: no button', await label() === '', await label());
  await shot('none');
  await open('tt9000020', 'series'); check('a series with copies: its row fits', await label() === 'Trailer' && !(await fits()).length, await fits()); await shot('series-copies');
  await open('tt9000001', 'movie'); check('a film with copies: its row fits', await label() === 'Trailer' && !(await fits()).length, await fits()); await shot('film-copies');
  await press(); o = await last(); check('Cinemeta\'s, when TMDB has none', o.join() === watch('longnight'), o);
  await ev(async () => { (await import('/tv/js/state.js')).recordProgress({ kind: 'movie', id: 'tt9000001' }, 3700, 5800, true); }); await p.waitForTimeout(600);
  check('a film he is in the middle of: its row fits', await label() === 'Trailer' && !(await fits()).length, await fits()); await shot('film-resume');
  // ---------- only a later season's ----------
  await p.route(/\/addon\/cinemeta\/meta\//, async (r) => { const x = await r.fetch(), d = await x.json().catch(() => null); if (d?.meta?.id === bw.imdb) d.meta.trailerStreams = []; return r.fulfill({ response: x, json: d }); });
  await open(bw.imdb, 'series');
  check('only season 5\'s is known: the button says so', await label() === 'Season 5 trailer', await label());
  check('its row fits', !(await fits()).length, await fits());
  await shot('later-season');
  gone.add('boardwas5__'); await press(); o = await last();
  check('that one gone: the search names the season', o.length === 1 && decodeURIComponent(o[0]).includes('Boardwalk Empire season 5 official trailer'), o);
  for (const x of ['t1', 't2', 'te', 'sp']) gone.add(`ozark${x}`.padEnd(11, '_'));
  gone.add('ozarkcin___'); await open(T1('ozark').imdb, 'series'); await press(); o = await last();
  check('only a later season\'s left, but the button says Trailer: the search', o.length === 1 && decodeURIComponent(o[0]).includes('Ozark series official trailer'), o);
  gone.clear();
  // ---------- found late: nothing he may be about to press moves ----------
  if (which !== 'tv') {
    await wipe(); await p.route(/\/tmdb\/3\/(movie|tv)\/\d+\?.*videos/, async (r) => { await new Promise((ok) => setTimeout(ok, 4000)); return r.continue(); });
    const boxes = () => ev((d) => Object.fromEntries([...document.querySelectorAll(`${d} .dt-head .act [data-act]`)].filter((x) => x.offsetParent && x.dataset.act !== 'trailer').map((x) => { const r = x.getBoundingClientRect(); return [x.dataset.act, `${Math.round(r.left)},${Math.round(r.top)}`]; })), D);
    await open(bw.imdb, 'series'); const none = await label(), a = await boxes(); await shot('before-trailer');
    await until(() => ev((s) => !!document.querySelector(s), T)); const at = await boxes();
    { await press(); await p.waitForTimeout(400); check('a press as it appears, meant for what was there, isn\'t taken', !opened.length, opened); delete a.more; delete at.more; }
    check('a trailer found late moves neither Play nor Save', none === '' && JSON.stringify(a) === JSON.stringify(at), { a, at });
  }
  // ---------- TMDB down, then no key ----------
  videosOnly = 'down'; await wipe(); await open(film.imdb, 'movie'); await press(); o = await last();
  check('TMDB down: Cinemeta\'s', o.join() === watch('hailmarcin'), o);
  videosOnly = null; await ev(() => { sessionStorage.nokey = 1; }); await reload(); await open(film.imdb, 'movie'); await press(); o = await last();
  check('no TMDB key: Cinemeta\'s', o.join() === watch('hailmarcin'), o);
  check('no errors on the page', !errs.length, errs);
  console.log(bad ? `${bad} FAILED` : 'All passed');
  await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
