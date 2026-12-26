// Actors and directors on Windows and the iPhone, in Chromium (app/tv/js/people.js, person.js; design/ui-v1/people/SPEC.md):
// a title's people, a person's page, a film from it, Back, opened from inside the player, no TMDB key; and which credits
// count. The TV's: tests/tv/people.js. Run: tests/tv/serve.sh, node scripts/build-web.js phone and serve www/ on 8779, then
// node tests/people.js <outdir> [desktop|phone]   (PW=<a playwright with browsers>)
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs');
const path = require('path');
const T = require('./mock-tmdb.js');
const out = path.resolve(process.argv[2] || '.tmp/people-shots'), only = process.argv[3] || '';
const H = 'http://127.0.0.1:8899';
fs.mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(60)} ${String(detail).replace(/\s+/g, ' ').slice(0, 220)}`); };
const APPS = {
  desktop: { url: 'http://127.0.0.1:8777/desktop.html', view: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, ready: () => window.__desktopReady },
  phone: { url: process.env.PHONE_URL || 'http://127.0.0.1:8779/index.html', view: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ready: () => window.__tunerTest },
};
async function run(b, app) {
  const A = APPS[app];
  console.log(`--- ${app}`);
  const p = await (await b.newContext(A.view)).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (app === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
  await p.addInitScript((H) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api`, stremioLink: `${H}/stremio-link`, ratingsUrl: `${H}/ratings.json`, tmdbBase: `${H}/tmdb/3`, tmdbImg: `${H}/tmdb-img` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
    if (!localStorage.getItem('test.nokey')) localStorage.setItem('tuner.tmdbKey', JSON.stringify('test-tmdb-token')); else localStorage.removeItem('tuner.tmdbKey');
  }, H);
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, a, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };
  const shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${app}-${n}.png` }); };
  const tap = async (sel, ms = 400) => { const e = await p.waitForSelector(sel, { timeout: 6000 }); await e.scrollIntoViewIfNeeded(); if (app === 'phone') await e.tap(); else await e.click(); await p.waitForTimeout(ms); };
  const D = 'section[data-screen="detail"]:not([hidden])', N = 'section[data-screen="person"]:not([hidden])';
  const name = () => ev((s) => document.querySelector(`${s} h1`)?.textContent || '', N);
  await p.goto(A.url); await wait(A.ready);
  await wait(() => document.querySelector('[data-act="noacct"]') || document.querySelector('#siServer'));
  await ev(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 })));   // (a fan of the Grizzlies: someone new has no team until they pick one)
  await ev(() => ['noacct', 'hubtv'].forEach((a) => document.querySelector(`[data-act="${a}"]`)?.click())); await wait(() => document.querySelector('#siServer'));
  await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo'); await ev(() => document.querySelector('#siGo').click());
  await wait(() => window.__tunerTest.state().acc, 0, 15000); await wait(() => document.querySelector('[data-act="done"]'), 0, 8000); await ev(() => document.querySelector('[data-act="done"]')?.click()); await p.waitForTimeout(1000);
  const open = (slug) => { const x = T.bySlug(slug); return ev(async ({ app, x }) => (await import(`/${app}/detail.js`)).openTitle({ kind: x.type, id: x.imdb, imdb: x.imdb, tmdb: x.tmdb, name: x.name, year: x.year, genres: x.genres, poster: '' }), { app, x }); };
  const person = async (x) => { await ev(async ({ app, x }) => (await import(`/${app}/person.js`)).openPerson(x), { app, x }); await wait((s) => !document.querySelector(`${s} .pn-sk`) && document.querySelector(s), N); };

  await open('departed');
  check('a film\'s people, with photos', await wait((s) => document.querySelectorAll(`${s} .pp img`).length > 3, D));
  const l = await ev((s) => [...document.querySelectorAll(`${s} .pp`)].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), D);
  check('the director first, then the cast in its order', /Director$/.test(l[0]) && /Agnes$/.test(l[1]) && l.length === 9, l.join(', '));
  await ev((s) => document.querySelector(`${s} .dt-who`).scrollIntoView({ block: 'center' }), D); await shot('film');
  await ev((s) => document.querySelector(`${s} .pp-row`).scrollTo({ left: 60, behavior: 'instant' }), D);
  await ev(async () => (await import('/tv/js/state.js')).emit('progress')); await p.waitForTimeout(400);
  check('a redraw leaves the row where he moved it', app === 'desktop' || await ev((s) => document.querySelector(`${s} .pp-row`).scrollLeft, D) === 60);
  await tap(`${D} [data-pi="1"]`, 100);
  check('a press opens the person', await wait((s) => document.querySelectorAll(`${s} .poster`).length > 5, N), await name());
  const first = await name(), txt = await ev((s) => document.querySelector(`${s} .pn-top`).innerText.replace(/\s+/g, ' '), N);
  check('who they are and a short biography', /Actor/.test(txt) && /Born 11 November 1974/.test(txt) && /harbour town/.test(txt) && !/Wikipedia/.test(txt), txt.slice(0, 120));
  await shot('person');
  const h = () => ev((s) => document.querySelector(`${s} .pn-bio`).offsetHeight, N), h0 = await h(); await tap(`${N} .pn-bio`); 
  check('a press opens the rest of it', (await h()) > h0 || await ev((s) => { const x = document.querySelector(`${s} .pn-bio`); return x.classList.contains('open') && x.scrollHeight <= x.clientHeight + 1; }, N), `${h0} -> ${await h()}`); await tap(`${N} .pn-bio`);
  await tap(`${N} [data-sec="series"]`); check('the Series chip shows the series', await ev((s) => document.querySelector(`${s} .chip.sel`).textContent.startsWith('Series') && document.querySelectorAll(`${s} .lb-grid .poster`).length > 1, N));
  const film = await ev((s) => document.querySelector(`${s} .lb-grid .poster .cap`).firstChild.textContent, N);
  // a right-click (a hold on the iPhone): the menu, and Save really saves
  await ev((s) => document.querySelector(`${s} .lb-grid .poster`).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 500 })), N);
  const rowOfMenu = (t) => ev((t) => { const l = [...document.querySelectorAll('body *')].filter((x) => x.offsetParent && x.children.length <= 3 && x.textContent.trim().replace(/S$/, '') === t); const b = l.map((x) => x.closest('button')).find(Boolean) || l[0]; if (b) b.click(); return !!b; }, t);
  let saved = false; for (let i = 0; i < 20 && !(saved = await rowOfMenu('Save')); i++) await p.waitForTimeout(150);
  await p.waitForTimeout(500); check('a poster\'s menu saves it', saved && await ev(async (n) => Object.values((await import('/tv/js/state.js')).S.favs).some((x) => x.name === n), film), film);
  await tap(`${N} .lb-grid .poster .cap`, 1200); check('a press opens that title', await wait(({ s, film }) => document.querySelector(s)?.innerText.includes(film) || document.querySelector(`${s} img.logo`)?.alt === film, { s: D, film }), film);
  await ev(async (app) => (await import(`/${app}/ui.js`)).back(), app); await p.waitForTimeout(500);
  check('Back: the person, still on Series', await name() === first && await ev((s) => document.querySelector(`${s} .chip.sel`).textContent.startsWith('Series'), N));
  await ev(async (app) => (await import(`/${app}/ui.js`)).back(), app); await p.waitForTimeout(500);
  check('Back: the film', await ev((s) => !!document.querySelector(`${s} .dt-who`), D));

  // a series: its people are under the episodes, a line at the top says who and goes there
  await open('severance'); const cl = await wait((s) => /^Creator .+ · .+ \+\d+$/.test(document.querySelector(`${s} .dt-cl .tx`)?.textContent || ''), D);
  await tap(`${D} .dt-cl`, 1200); check('a series: a line at the top goes to its people', cl && await ev((s) => { const r = document.querySelector(`${s} .dt-who`).getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; }, D)); await ev((s) => document.querySelector(s).scrollTo(0, 0), D); await shot('series');
  if (await ev((s) => !!document.querySelector(`${s}.pg-detail`), D)) {   // (Windows, by the keyboard: it goes along)
    await ev((s) => document.querySelector(`${s} .dt-cl`).focus(), D); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
    check('and by the keyboard the focus goes there too', await ev((s) => !!document.activeElement.closest(`${s} .dt-who .pp`), D)); await ev((s) => document.querySelector(s).scrollTo(0, 0), D);
  }

  // which credits count
  const rows = await ev(async () => { const P = await import('/tv/js/people.js'); const d = await P.person({ tmdb: 5000 }); return Object.fromEntries(d.rows.map((r) => [r.key, r.items.map((x) => `${x.name}|${x.as}`)])); });
  const all = JSON.stringify(rows);
  check('a talk show and a film nobody saw are left out', !/Late Chat|Nobody Saw/.test(all));
  check('Known for: never a face in the crowd', rows.known.length === 11 && !/Crowd Scene/.test(rows.known) && /Crowd Scene/.test(rows.movies), rows.known.slice(0, 4));
  check('two parts in one film: one card, both named', [...rows.movies, ...rows.series].filter((x) => / \/ The Twin/.test(x)).length === 1 && new Set(rows.movies).size === rows.movies.length);
  check('directed too: a row of its own; what isn\'t out is Coming up, dated first', rows.directed?.length === 1 && rows.soon?.map((x) => x.split('|')[0]).join() === 'The Next Harbour,Untitled Project', rows.soon);
  if (app === 'desktop') {   // scrolled past the chips: they stand in the bar with the name, and choose there too
    await person({ tmdb: 5000, name: 'Mara Holt' }); await p.setViewportSize({ width: 1200, height: 620 }); await ev((s) => document.querySelector(s).scrollTo({ top: 2000, behavior: 'instant' }), N); await p.waitForTimeout(500);
    const vis = () => ev((s) => getComputedStyle(document.querySelector(`${s} .pn-bc`)).visibility === 'visible', N);
    check('the name and the chips stay on top', await vis() && await ev((s) => document.querySelector(`${s} .pn-bar b`).textContent === 'Mara Holt', N)); await shot('bar');
    await p.click(`${N} .pn-bar [data-sec="series"]`); await p.waitForTimeout(400);
    const at = await ev((s) => ({ sel: document.querySelector(`${s} .pn-bar .sel`)?.dataset.sec, gap: Math.round(document.querySelector(`${s} .lb-grid`).getBoundingClientRect().top - document.querySelector(`${s} .pn-bar`).getBoundingClientRect().bottom) }), N);
    check('a chip there opens its list from the start', at.sel === 'series' && at.gap >= 0 && at.gap < 60, JSON.stringify(at)); await p.setViewportSize({ width: 1440, height: 900 });
  }
  await person({ name: 'Ava Lind' }); check('a director by the name alone: Directed first', await ev((s) => document.querySelector(`${s} .pn-one`).textContent.startsWith('Directed') && !document.querySelector(`${s} .chip`), N)); await shot('director');
  const sortTo = async (l) => { if (app === 'desktop') return ev(({ s, l }) => [...document.querySelectorAll(`${s} [data-sort]`)].find((x) => x.textContent === l).click(), { s: N, l }); await tap(`${N} .pn-sort .chip`, 500); await ev((l) => [...document.querySelectorAll('.lr')].find((x) => x.offsetParent && x.textContent.includes(l)).click(), l); await p.waitForTimeout(500); };
  // a long career: the top rated first when he asks, each poster still its own film; a watched one has a check
  await ev(async (x) => (await import('/tv/js/state.js')).markWatched({ kind: 'movie', id: x.imdb, name: x.name, _title: x.name, year: x.year }), T.bySlug('heat'));
  await person({ tmdb: 5009, name: 'Victor Holt' }); const caps = () => ev((s) => [...document.querySelectorAll(`${s} .lb-grid .cap`)].slice(0, 6).map((x) => x.firstChild.textContent).join(), N), c0 = await caps();
  await sortTo('Top rated'); const c1 = await caps(); const rt = await ev((s) => [...document.querySelectorAll(`${s} .lb-grid .cap small`)].slice(0, 6).map((x) => +(/★ ([\d.]+)/.exec(x.textContent) || [])[1]).every((v, i, l) => v && (!i || v <= l[i - 1])), N);
  check('Top rated: another order, with the rating', rt && c0 !== c1 && await ev((s) => /Top rated/.test((document.querySelector(`${s} [data-sort].sel`) || document.querySelector(`${s} .pn-sort .chip`)).textContent), N), c1);
  check('a film he has watched has a check', await ev((s) => { const l = [...document.querySelectorAll(`${s} .pn-seen`)]; return l.some((x) => x.closest('.poster').querySelector('.cap').firstChild.textContent === 'Heat'); }, N));
  if (app === 'phone') {   // far down the list: the order is in the bar
    await ev((s) => document.querySelector(s).scrollTo({ top: 3000, behavior: 'instant' }), N); await p.waitForTimeout(400);
    await tap(`${N} .pn-so`, 600); await shot('order'); await ev(() => [...document.querySelectorAll('.lr')].find((x) => x.offsetParent && /Newest/.test(x.textContent)).click()); await p.waitForTimeout(600);
    const ob = await ev((s) => { const t = document.querySelector(`${s} .lb-grid`).getBoundingClientRect().top, b = document.querySelector(`${s} .pn-bar`).getBoundingClientRect().bottom; return Math.round(t - b); }, N); check('the order from the bar: the list from its start', await caps() === c0 && ob >= 0 && ob < 120, `${ob} ${await caps() === c0}`);
    await sortTo('Top rated');
  }
  await ev((s) => document.querySelector(`${s} .lb-grid .poster:nth-child(2) .cap`).click(), N);
  check('… and the poster opens its own film', await wait(({ s, n }) => document.querySelector(s)?.innerText.includes(n) || document.querySelector(`${s} img.logo`)?.alt === n, { s: D, n: c1.split(',')[1] }, 5000), c1.split(',')[1]);
  await person({ imdb: 'nm995003', name: 'T. Holt' }); check('by the IMDb id', await name() === 'Theo Holt');
  await person({ name: 'Ava Nobody', photo: '' }); check('nobody else with a name like it', await ev((s) => /No movies or series found for Ava\sNobody/.test(document.querySelector(s).innerText), N));

  if (app === 'desktop') {   // the keyboard: the ring is round the photo, and a redraw leaves it there
    await open('departed'); await wait((s) => document.querySelectorAll(`${s} .pp img`).length > 3, D); await p.waitForTimeout(1500);
    await ev((s) => document.querySelector(`${s} [data-pi="1"]`).focus(), D); await p.keyboard.press('ArrowRight'); await ev(async () => (await import('/tv/js/state.js')).emit('progress')); await p.waitForTimeout(700);
    const k = await ev(() => { const a = document.activeElement, f = a.querySelector?.('.ph'); return { pi: a.dataset?.pi || a.tagName, kb: document.documentElement.classList.contains('kb'), ring: f ? getComputedStyle(f).boxShadow : '', card: getComputedStyle(a).boxShadow }; });
    check('the keyboard: the ring is round the photo, also after a redraw', k.pi === '2' && k.kb && k.ring !== 'none' && k.card === 'none', JSON.stringify(k)); await shot('keyboard');
  }

  // the ratings are IMDb's, as on a title's own page
  const im = await ev(async () => { const C = await import('/tv/js/catalog.js'), P = await import('/tv/js/people.js'); await C.loadRatings();
    const x = { kind: 'movie', name: 'The Long Night', year: 2001, rating: 6.1, top: 106.1 }, y = { kind: 'movie', name: 'Unheard Of', year: 2001, rating: 9.9, top: 109.9 };
    P.imdbRatings([{ items: [x, y] }, { items: [x] }], C.imdbScore); return [x.rating, y.rating, x.top > y.top, C.imdbScore('movie', 'The Long Night', 0)]; });
  check('the ratings are IMDb\'s where Rapt has them, the others last', im[0] === 7.4 && im[1] === 9.9 && im[2] && im[3] === null, JSON.stringify(im));

  const wd = await ev(async () => { const P = await import('/tv/js/people.js'); return [P.facts({ birthday: '1974-11-11', deathday: '2020-03-02', place_of_birth: 'Bergen, Norway' }).join(' | '), P.under({ date: '2027-05-14', year: 2027, as: 'Ray' }, 'soon'), P.under({ as: '' }, 'soon')]; });
  check('where from stands by the birth, and Coming up says the day', wd[0] === 'Born 11 November 1974 | Bergen, Norway | Died 2 March 2020 (age 45)' && wd[1] === 'Ray\n14 May 2027' && wd[2] === 'No date yet', JSON.stringify(wd));

  // from inside the player
  await ev(async () => { const C = await import('/tv/js/catalog.js'); await C.ensure('movie'); const t = C.catalog.movie.titles.find((x) => x.name === 'The Long Night'); (await import('/tv/js/player.js')).playVod(t.versions[0]); });
  const playing = () => ev(async (app) => { const m = await import(`/${app}/player.js`); return app === 'phone' ? m.playerOpen() : m.theater(); }, app);
  for (let i = 0; i < 40 && !(await playing()); i++) await p.waitForTimeout(150);
  check('a film plays', await playing());
  if (app === 'phone') { await ev(async () => (await import('/phone/player.js')).leavePlayer()); await p.waitForTimeout(3300);   // (the same film within 3 s counts as a double press)
    await ev(async () => { const C = await import('/tv/js/catalog.js'); (await import('/phone/detail.js')).playNow(C.catalog.movie.titles.find((x) => x.name === 'The Long Night')); });
    for (let i = 0; i < 60 && !(await playing()); i++) await p.waitForTimeout(150);
    check('Play now from a poster\'s menu: its page opens and plays', await playing()); }
  await person({ tmdb: 5003, name: 'Theo Holt' }); await p.waitForTimeout(600);
  check('opened from inside the player: the film stops, the page is on top', !(await playing()) && await name() === 'Theo Holt');

  // TMDB doesn't answer, then no key
  await p.route('**/tmdb/3/**', (r) => r.abort());
  await person({ name: 'Tenzin Norgay' }); check('films but no answer from TMDB: it is said, with Try again', await ev((s) => { const x = document.querySelector(s); return x.querySelectorAll('.poster').length > 0 && /TMDB didn't answer, so/.test(x.innerText) && !!x.querySelector('[data-act="again"]'); }, N)); await shot('half');
  await person({ tmdb: 5012, name: 'Ida Vance' }); check('TMDB not answering is said, with Try again', await wait((s) => !!document.querySelector(`${s} [data-act="again"]`), N));
  await p.unroute('**/tmdb/3/**'); await tap(`${N} [data-act="again"]`); check('Try again shows the page', await wait((s) => document.querySelectorAll(`${s} .poster`).length > 3, N));
  await ev(() => localStorage.setItem('test.nokey', '1')); await p.reload(); await wait(A.ready); await p.waitForTimeout(1500);
  await ev(async (app) => (await import(`/${app}/detail.js`)).openTitle({ kind: 'movie', id: 'tt9000010', imdb: 'tt9000010', name: 'Tenzing', year: 2026, genres: [], poster: '' }), app);
  check('no key: the names from the film\'s own details', await wait((s) => document.querySelectorAll(`${s} .pp`).length === 3, D));
  await tap(`${D} [data-pi="2"]`); check('… and the films found under that name', await wait((s) => [...document.querySelectorAll(`${s} .poster .cap`)].map((x) => x.firstChild.textContent).join() === 'Tenzing', N)); await shot('no-key');
  check('no page errors', !errs.length, errs.join(' | '));
  await p.context().close();
}
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security', '--autoplay-policy=no-user-gesture-required'] });
  for (const app of ['desktop', 'phone']) if (!only || only === app) await run(b, app);
  await b.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
