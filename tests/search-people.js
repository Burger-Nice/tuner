// Actors and directors in Search on Windows and the iPhone, and in Windows' Ctrl K (app/tv/js/findpeople.js;
// design/ui-v1/people/SPEC.md "In Search"); and the rules: who is found, the order, where they stand. The TV's:
// tests/tv/search-people.js. Run: tests/tv/serve.sh, node scripts/build-web.js phone and serve www/ on 8779, then
// node tests/search-people.js <outdir> [desktop|phone|rules]   (PW=<a playwright with browsers>)
const fs = require('fs');
const path = require('path');
const out = path.resolve(process.argv[2] || '.tmp/search-people'), only = process.argv[3] || '';
const H = 'http://127.0.0.1:8899';
fs.mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(60)} ${String(detail).replace(/\s+/g, ' ').slice(0, 220)}`); };
const APPS = {
  desktop: { url: 'http://127.0.0.1:8777/desktop.html', view: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, ready: () => window.__desktopReady },
  phone: { url: process.env.PHONE_URL || 'http://127.0.0.1:8779/index.html', view: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ready: () => window.__tunerTest },
};
async function rules(p) {
  const r = await p.evaluate(async () => {
    const F = await import('/tv/js/findpeople.js'), kf = (title, vote_count) => ({ media_type: 'movie', title, vote_count });
    const R = (id, name, popularity, known_for = [kf('X', 9000)], more = {}) => ({ id, name, popularity, known_for, known_for_department: 'Acting', profile_path: '/a.jpg', ...more });
    const names = (q, l) => F.rank(q, l).map((x) => x.name).join();
    const P = (name, votes = 9000, more = {}) => ({ tmdb: 1, name, votes, known: [], ...more });
    return {
      match: [['tom han', 'Tom Hanks'], ['hanks tom', 'Tom Hanks'], ['obrien', "Dylan O'Brien"], ["o'brien", "Dylan O'Brien"], ['dicaprio', 'Leonardo DiCaprio'], ['olafur darri', 'Ólafur Darri Ólafsson'], ['thor', 'Þór Tulinius'], ['mads mik', 'Mads Mikkelsen'], ['jr', 'Robert Downey Jr.'], ['jean luc', 'Jean-Luc Godard'], ['jeanluc', 'Jean-Luc Godard']].filter(([q, n]) => !F.matches(q, n)).map((x) => x.join('/')).join(),
      not: [['anks', 'Tom Hanks'], ['tom hardy', 'Tom Hanks'], ['', 'Tom Hanks'], ['...', 'Tom Hanks']].filter(([q, n]) => F.matches(q, n)).map((x) => x.join('/')).join(),
      order: names('russell c', [R(1, 'Russell Coll', 1), R(2, 'Russell Crowe', 40), R(3, 'Russell Cole', 3)]),
      whole: names('chris evan', [R(1, 'Chris Evans', 60), R(2, 'Chris Evan', 1)]),
      out: names('tom h', [R(1, 'Tom Hanks', 9), R(1, 'Tom Hanks', 9), R(2, 'Tom Ha', 1, [], { profile_path: null }), R(3, 'Tom Hx', 5, [], { adult: true }), R(4, 'Somebody Else', 99, [kf('Y', 10)])]),
      alias: names('the rock', [R(5, 'Dwayne Johnson', 80, [kf('Jumanji', 9000)]), R(6, 'Rocky Nobody', 80, [kf('Z', 9000)])]) + names('tom h', [R(1, 'Tom Hanks', 9), R(2, 'Famous Other', 80)]),
      one: names('zendaya', [R(5, 'Famous Other', 80)]),
      place: [F.place('ida h', [P('Ida Holt')], ['Heat']), F.place('heat', [P('Heather G')], ['Heat', 'Heathers']), F.place('tom', [P('Tom Hanks')], ['Tom and Jerry']), F.place('tom', [P('Tom Nobody', 3)], ['Tom and Jerry']), F.place('tom hanks', [P('Tom Hanks')], ['Tom Hanks: a film']), F.place('fox', [P('Megan Fox')], ['Fox News']), F.place('cage', [P('Nicolas Cage')], ['Cage', 'Birdcage']), F.place('cage', [P('Tom Cage', 3)], ['Cage']), F.place('x', [], []), F.place('ed wood', [P('Ed Wood')], ['Ed Wood']), F.place('ed wood', [P('Ed Wood', 3)], ['Ed Wood'])].join(),
      near: [['leonardo dicapro', 'Leonardo DiCaprio'], ['schwarznegger', 'Arnold Schwarzenegger'], ['jhonny depp', 'Johnny Depp'], ['mat damon', 'Matt Damon'], ['scarlet johanson', 'Scarlett Johansson']].filter(([q, n]) => !F.near(q, n)).map((x) => x.join('/')).join(),
      far: [['the long night', 'Night Shyamalan'], ['tom hanks', 'Tom Hardy'], ['', 'Tom']].filter(([q, n]) => F.near(q, n)).map((x) => x.join('/')).join(),
      instead: ['leonardo dicapro', 'schwarznegger', 'tom hnaks', 'zzz'].map((q) => F.instead(q).join('+')).join(),
      titles: F.fromTitles('ida', [{ name: 'A', cast: ['Ida Holt', 'Bo'] }, { name: 'B', cast: ['Ida Holt'], director: ['Ida Lind'] }]).map((x) => `${x.name}/${x.job}/${x.known}`).join(' '),
      bad: F.rank('tom', undefined).length + F.fromTitles('tom', undefined).length + F.fromTitles('tom', [{ name: 'A' }]).length,
    };
  });
  check('names are found by their beginnings, any order, any accent', !r.match, r.match); check('and not by a middle, or by nothing', !r.not, r.not);
  check('misspelt names: near', !r.near, r.near); check('… and others not', !r.far, r.far); check('what is asked instead', r.instead === 'leonardo+dicapro+leona,schwa,tom+hnaks,', r.instead);
  check('the best known first, whatever order TMDB gives', r.order === 'Russell Crowe,Russell Cole,Russell Coll', r.order);
  check('the whole name typed goes before a better known one', r.whole === 'Chris Evan,Chris Evans', r.whole);
  check('left out: twice the same, nothing to tell them by, adult, another name', r.out === 'Tom Hanks', r.out);
  check('by another name: one famous one, if nobody has it', r.alias === 'Dwayne JohnsonTom Hanks' && !r.one, `${r.alias} ${r.one}`);
  check('where they stand', r.place === 'first,last,mid,last,first,mid,mid,last,,mid,last', r.place);
  check('without a key: those the titles name', r.titles === 'Ida Holt/Actor/A,B Ida Lind/Director/B', r.titles); check('nothing in, nothing out', r.bad === 0);
}
async function run(b, app) {
  const A = APPS[app];
  console.log(`--- ${app}`);
  const p = await (await b.newContext(A.view)).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (app === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
  await p.addInitScript((H) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api`, stremioLink: `${H}/stremio-link`, ratingsUrl: `${H}/ratings.json`, tmdbBase: `${H}/tmdb/3`, tmdbImg: `${H}/tmdb-img`, tmdbKey: 'test-tmdb-token' })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
  }, H);
  // (a slow TMDB, for this page only: another run may share the fake server)
  const SLOW = '**/search/person?**', slow = async (ms) => { await p.unroute(SLOW); if (ms) await p.route(SLOW, (r) => setTimeout(() => r.continue().catch(() => {}), ms)); };
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, a, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(100); } return false; };
  const shot = async (n) => { await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${app}-${n}.png` }); };
  await p.goto(A.url); await wait(A.ready);
  if (only === 'rules') return rules(p);
  await wait(() => document.querySelector('[data-act="noacct"]') || document.querySelector('#siServer'));
  await ev(() => ['noacct', 'hubtv'].forEach((a) => document.querySelector(`[data-act="${a}"]`)?.click())); await wait(() => document.querySelector('#siServer'));
  await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo'); await ev(() => document.querySelector('#siGo').click());
  await wait(() => window.__tunerTest.state().acc, 0, 15000); await wait(() => document.querySelector('[data-act="done"]'), 0, 8000); await ev(() => document.querySelector('[data-act="done"]')?.click()); await p.waitForTimeout(800);
  const S = 'section[data-screen="search"]:not([hidden])', N = 'section[data-screen="person"]:not([hidden])';
  const ui = (f, ...a) => ev(async ({ app, f, a }) => { (await import(`/${app}/ui.js`))[f](...a); }, { app, f, a });
  const heads = () => ev((s) => [...document.querySelectorAll(`${s} .sr-res .sec-h, ${s} .sr-res .state b`)].map((x) => x.textContent).join(' | '), S);
  const faces = () => ev((s) => [...document.querySelectorAll(`${s} .sr-who [data-pi]`)].map((x) => `${x.querySelector('b').innerText} ${x.querySelector('small').innerText}`.replace(/\s+/g, ' ').trim()), S);
  const type = async (t, ms = 2200) => { await p.fill('#sr-q', t); await p.waitForTimeout(ms); };
  const press = async (sel) => { const e = await p.waitForSelector(sel, { timeout: 6000 }); if (app === 'phone') await e.tap(); else await e.click(); };
  await ui('go', 'search'); await p.waitForTimeout(700); await shot('empty');
  await type('ida'); await shot('name');
  check('a name nothing else has: the people first', /^Top result \| More actors and directors/.test(await heads()) && /^Ida Lindqvist Actor \S/.test((await faces())[0]), `${await heads()} :: ${(await faces()).join(', ')}`);
  await press(`${S} .sr-who [data-pi]`);
  check('a press opens their page', await wait((s) => document.querySelector(`${s} h1`)?.textContent === 'Ida Lindqvist' && document.querySelectorAll(`${s} .poster`).length > 3, N)); await shot('person');
  await ui('back'); await p.waitForTimeout(500); if (app === 'desktop') await p.setViewportSize({ width: 1440, height: 900 }); check('Back: Search, as it was', await ev(() => document.querySelector('#sr-q').value) === 'ida' && (await faces()).length > 1);
  await type('ida holt'); await slow(900); await p.fill('#sr-q', 'ida hol'); await p.waitForTimeout(600); check('a letter deleted: those who still fit stay while it asks', /^Ida Holt/.test((await faces())[0])); await p.waitForTimeout(1500); await slow(0);
  await type('dinner'); await press(`${S} [data-t]`); await p.waitForTimeout(900); await ui('back'); await p.waitForTimeout(500); await type('ava'); await press(`${S} .sr-who [data-pi]`); await p.waitForTimeout(700); await ui('back'); await p.waitForTimeout(500);
  await type(''); await shot('recent'); const rec = await ev((s) => [...document.querySelectorAll(`${s} .sr-rec [data-o] b`)].map((x) => x.textContent).join(), S); check('opened from Search: under Recent, the latest first', rec === 'Ava Lind,Friday Night Dinner,Ida Lindqvist', rec);
  if (app === 'desktop') { await p.focus('#sr-q'); await p.keyboard.press('ArrowDown'); check('Down with nothing typed: the latest one, not Clear', await ev(() => document.activeElement.querySelector('b')?.textContent) === 'Ava Lind'); }
  check('popular films under them', await ev((s) => document.querySelectorAll(`${s} .sr-pop .poster`).length > 3, S));
  await press(`${S} .sr-rec [data-o]:last-child`); check('… and a press opens them again', await wait((s) => document.querySelector(`${s} h1`)?.textContent === 'Ida Lindqvist', N)); await ui('back'); await p.waitForTimeout(400);
  if (app === 'desktop') {
    await p.focus('#sr-q'); await p.fill('#sr-q', 'ida ho'); await p.keyboard.press('Enter'); check('Enter at once: the first result, once they have answered', await wait((s) => document.querySelector(`${s} h1`)?.textContent === 'Ida Holt', N)); await ui('back'); await p.waitForTimeout(400);
    await p.focus('#sr-q'); await type('ida'); const on = () => ev(() => document.activeElement.querySelector('b')?.innerText || document.activeElement.id); await p.keyboard.press('ArrowDown'); check('Down: the top result', await on() === 'Ida Lindqvist', await on());
    await ev(async () => (await import('/tv/js/state.js')).emit('nba')); await shot('keys'); check('a redraw leaves the keyboard there', await on() === 'Ida Lindqvist'); await p.keyboard.press('ArrowDown'); check('Down again: the next one', /^Ida/.test(await on()) && await on() !== 'Ida Lindqvist', await on()); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); check('Up: back in the field', await on() === 'sr-q', await on());
  }
  await type('lin'); await shot('many'); const f = await faces(), h = await heads();
  check('a name in titles too: people over the films', f.length > (app === 'phone' ? 2 : 5) && h.indexOf('Actors') < h.indexOf('Movies'), `${h} :: ${f.length}`);
  check('nothing wider than the window', await ev(() => document.documentElement.scrollWidth <= innerWidth));
  if (await p.$(`${S} [data-act="all"]`)) { await press(`${S} [data-act="all"]`); await shot('all'); if (app === 'desktop') check('See all keeps the keyboard on it', await ev(() => document.activeElement.dataset.act) === 'all'); check('See all: everybody as rows', await ev((s) => document.querySelectorAll(`${s} .sr-who .sr-row`).length > 5 && !document.querySelector(`${s} .sr-who .cards`), S)); await press(`${S} [data-act="all"]`); } else check('See all', false);
  if (app === 'desktop') {
  await ev((s) => document.querySelector(`${s} .sr-who .cards`).scrollTo({ left: 90, behavior: 'instant' }), S); await ev(async () => (await import('/tv/js/state.js')).emit('nba')); await p.waitForTimeout(300);
  check('a redraw leaves the row where he moved it', await ev((s) => document.querySelector(`${s} .sr-who .cards`).scrollLeft, S) === 90);
  }
  if (app === 'desktop') {   // (the mouse: an arrow where there is more)
    await p.setViewportSize({ width: 1000, height: 800 }); await p.hover(`${S} .sr-who .pp`); await p.waitForTimeout(300);
    const at0 = await ev((s) => document.querySelector(`${s} .sr-who .cards`).scrollLeft, S); await p.click(`${S} .sr-who .ra.r`); await p.waitForTimeout(700);
    check('the mouse: the arrow moves the row on', await ev((s) => document.querySelector(`${s} .sr-who .cards`).scrollLeft, S) > at0); await p.setViewportSize({ width: 1440, height: 900 });
  }
  // slow answers: once the row stands it doesn't move
  await slow(900); await p.fill('#sr-q', 'hol'); const top1 = () => ev((s) => { const r = document.querySelector(`${s} .sr-res [data-t]`); return r ? Math.round(r.getBoundingClientRect().top) : 0; }, S);
  await wait((s) => document.querySelector(`${s} .sr-res [data-t]`), S); const y0 = await top1(); check('films first, the people still on their way: said in the line over them', await ev((s) => /Looking for actors/.test(document.querySelector(`${s} .sr-slot`)?.innerText), S));
  await wait((s) => document.querySelector(`${s} [data-act="late"]`), S); await slow(0); await p.waitForTimeout(400); await shot('late'); check('people who come late push nothing down: a button', await top1() === y0 && /Holt[\s\S]*(more|Actor)/.test(await ev((s) => document.querySelector(`${s} [data-act="late"]`).innerText, S)), `${y0} ${await top1()}`);
  await press(`${S} [data-act="late"]`); await p.waitForTimeout(300); check('… which shows them', (await faces()).length > 0 && /Actors and directors|Top result/.test(await heads()), await heads());
  await ui('push', 'account'); await p.waitForTimeout(300); await ui('back'); await p.waitForTimeout(500); await type(''); await ev((s) => document.querySelector(`${s} .sr-pop .cards`).scrollTo({ left: 200, behavior: 'instant' }), S); await ev(async () => (await import('/tv/js/state.js')).emit('nba')); await p.waitForTimeout(200); check('the popular row stays where he moved it', await ev((s) => document.querySelector(`${s} .sr-pop .cards`).scrollLeft, S) === 200);
  { // TMDB fails when the films have stood there a while: they don't move
    const url = /search\/person/; await p.route(url, (r) => setTimeout(() => r.fulfill({ status: 500, body: '{}' }), 2500)); await p.fill('#sr-q', 'hollow');
    await wait((s) => document.querySelector(`${s} .sr-res [data-t]`), S); await shot('looking'); const y = await top1(); await wait((s) => document.querySelector(`${s} [data-act="askppl"]`), S);
    check('a late failure moves nothing', await top1() === y, `${y} ${await top1()}`); await p.unroute(url); await type('');
  }
  await type('glacier'); if (app === 'desktop') { await ev((s) => [...document.querySelectorAll(`${s} [data-t]`)].at(-1).focus(), S); const id = await ev(() => document.activeElement.dataset.id); await ev(async () => (await import('/tv/js/state.js')).emit('nba')); check('two films of one name: the keyboard stays on the same one', await ev(() => document.activeElement.dataset.id) === id, id); }
  await type('heat'); await shot('last'); check('a film by that very name: the top result, before the ended game', /^Top result \| Games \| Actors/.test(await heads()) && await ev((s) => /^Heat/.test(document.querySelector(`${s} .sr-top b`).textContent), S), await heads());
  await type('lamb'); await shot('surname'); check('a known surname that is a film too: the film, then them', /^Top result \| Actors/.test(await heads()) && /^Petra Lamb/.test((await faces())[0]), `${await heads()} ${await faces()}`);
  await type('qx', 1200); check('two letters: no "Nothing found", nothing was looked up yet', /few more letters/.test(await ev((s) => document.querySelector(`${s} .sr-res`).innerText, S)));
  await press(`${S} .sr-x`); check('the cross empties the field', await ev(() => document.querySelector('#sr-q').value === '' && document.activeElement.id === 'sr-q'));
  await type('ida lindqvits'); await shot('misspelt'); check('misspelt: Did you mean', /^Did you mean/.test(await heads()) && /^Ida Lindqvist/.test((await faces())[0]), `${await heads()} ${await faces()}`);
  check("misspelt: the one it may be is a large card", (await p.locator(".sr-row.sr-top").count()) === 1);
  { // corrected while TMDB is slow, then fails: never an empty page, and no "Did you mean" over the very name he typed
    const url = /search\/person/; await p.route(url, (r) => setTimeout(() => r.fulfill({ status: 500, body: '{}' }), 1500));
    await p.fill('#sr-q', 'ida lindqvist'); let blank = 0; for (let i = 0; i < 10; i++) { await p.waitForTimeout(100); blank += await ev((s) => !document.querySelector(`${s} .sr-res`).innerText.trim(), S); }
    check('corrected while it asks: never an empty page', !blank, blank);
    await wait((s) => /Ida Lindqvist/.test(document.querySelector(`${s} .sr-res`).innerText) || document.querySelector(`${s} [data-act="askppl"]`), S); check('… and no "Did you mean" over the right name', !/Did you mean/.test(await heads()), await heads());
    await p.unroute(url); await type('');
  }
  await type('zzzz'); await shot('nobody'); check('nobody and nothing: said', /Nothing found/.test(await heads()));
  await p.route('**/search/person**', (r) => r.fulfill({ status: 500, body: '' })); await type('line'); await shot('failed-films'); await p.unroute('**/search/person**');
  check('films found and TMDB fails: a line, with Try again', await ev((s) => !!document.querySelector(`${s} .sr-slot [data-act="askppl"]`) && document.querySelectorAll(`${s} .sr-row`).length > 2, S));
  if (app === 'desktop') { const url = /search\/person/; await p.route(url, (r) => setTimeout(() => r.fulfill({ status: 500, body: '{}' }), 700)); await p.focus(`${S} [data-act="askppl"]`); await p.keyboard.press('Enter'); await p.waitForTimeout(300); const mid = await ev(() => document.activeElement.className); await p.waitForTimeout(1500);
    check('Try again from the keyboard: the focus stays there', mid === 'sr-slot' && await ev(() => document.activeElement.dataset.act) === 'askppl', mid); await p.unroute(url); }
  await press(`${S} .sr-slot [data-act="askppl"]`); await p.waitForTimeout(1800); check('Try again: the line says that nobody has the name', await ev((s) => /No actors or directors by that name/.test(document.querySelector(`${s} .sr-slot`)?.innerText), S));
  await type('broken'); await shot('failed'); check('TMDB fails: said', await ev((s) => /TMDB didn’t answer/.test(document.querySelector(`${s} .sr-res`).innerText) && !!document.querySelector('[data-act="askppl"]'), S));
  if (app === 'desktop') {
    const rows = () => ev(() => [...document.querySelectorAll('.pal-res > *')].map((x) => [...(x.querySelector('.col') || x).childNodes].map((y) => y.textContent).join(' ')));
    await ui('go', 'home'); await p.keyboard.press('Control+k'); await p.waitForTimeout(200); await p.keyboard.type('ida', { delay: 40 }); await p.waitForTimeout(1500); await shot('box');
    let r = await rows(); check('Ctrl K: the person first', /^actors and directors$/i.test(r[0]) && /^Ida Lindqvist/.test(r[1]), r.join(' / '));
    await p.keyboard.press('Enter'); check('Enter opens their page', await wait((s) => document.querySelector(`${s} h1`)?.textContent === 'Ida Lindqvist', N));
    check('… and keeps them under Recent in Search', await ev(async () => { const { store, scoped } = await import('/tv/js/state.js'); return (store || window.store)?.get(scoped('searchOpened'), [])[0]?.name; }) === 'Ida Lindqvist');
    await p.keyboard.press('Control+k'); await p.waitForTimeout(200); await p.keyboard.type('lamb', { delay: 40 }); await p.waitForTimeout(1800); r = await rows(); check('Ctrl K, a surname that is a film too: the film first', /^top result$/i.test(r[0]) && /^Lamb/.test(r[1]) && r.some((x) => /^Petra Lamb/.test(x)), r.join(' / ')); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.keyboard.press('Control+k'); await p.waitForTimeout(200); await p.fill('#pal-q', ''); await p.keyboard.type('the', { delay: 40 }); await p.keyboard.press('ArrowUp'); const was = await ev(() => document.querySelector('.pal-r.sel b').textContent); await p.waitForTimeout(1500);
    check('answers that come later leave his choice on its row', (await ev(() => document.querySelector('.pal-r.sel b').textContent)).slice(-9) === was.slice(-9), was);
    await p.fill('#pal-q', 'lin'); await p.waitForTimeout(1500); await shot('box-many'); r = await rows(); check('films first, then three people', r.filter((x) => /Actor|Director/.test(x) && !/^actors/i.test(x)).length === 3, r.join(' / '));
    await p.fill('#pal-q', 'broken'); await p.waitForTimeout(1200); await shot('box-failed'); r = await rows(); check('TMDB fails: said, with Try again', /TMDB didn’t answer/.test(r.join())); await p.click('.pal-r:has-text("TMDB didn’t")'); await p.waitForTimeout(100); check('Try again keeps the box open and the typing in it', await ev(() => document.activeElement.id === 'pal-q'));
    await p.route('**/addon/cinemeta/catalog/**', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue().catch(() => {}); }); await p.fill('#pal-q', 'lin'); await p.waitForTimeout(1100); const top = await ev(() => document.querySelector('.pal-r.sel b').textContent); await p.waitForTimeout(1800);
    check('films that come after the people: still on the same row', (await rows()).length > 6 && await ev(() => document.querySelector('.pal-r.sel b').textContent) === top, top); await p.unroute('**/addon/cinemeta/catalog/**');
    await p.keyboard.press('Enter'); await p.waitForTimeout(500); await p.keyboard.press('Control+k'); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(300); check('Enter on a recent search searches it', await ev(() => document.querySelector('#pal-q')?.value) === 'lin');
    await slow(1500); await p.fill('#pal-q', 'ida'); await p.waitForTimeout(3500); await slow(0);
    await p.keyboard.press('Escape');
  }
  await ev(async () => (await import('/tv/js/tmdb.js')).clearKey()); await ui('go', 'search'); await type('ida holt'); await shot('nokey');
  check('no TMDB key: what it takes', await ev((s) => /free key from TMDB/.test(document.querySelector(`${s} .sr-res`).innerText), S), await heads());
  await type('ida'); await shot('nokey-films'); check('films found, none by that name: a quiet line about the key', await ev((s) => /free TMDB key/.test(document.querySelector(`${s} .sr-slot`)?.innerText), S)); await type('line'); check('… not over a search that films answer', await ev((s) => !document.querySelector(`${s} .sr-slot`), S)); await type('ida holt');
  await ev(async () => (await import('/tv/js/tmdb.js')).setKey('test-tmdb-token')); await p.waitForTimeout(1500); check('a key added: they are looked up by themselves', /^Ida Holt/.test((await faces())[0]), (await faces()).join());
  check('no errors on the page', !errs.length, errs.join(' | '));
}
(async () => {
  const { chromium } = require(process.env.PW || 'playwright');
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  for (const app of only === 'rules' ? ['desktop'] : Object.keys(APPS)) if (!only || only === app || only === 'rules') await run(b, app);
  await b.close();
  console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
