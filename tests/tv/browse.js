// Finding something to watch on the TV (design/ui-v1/browse/SPEC.md): several genres and genres left out with the
// remote, all or any of them, the live count, the tags in the chip row, Pick for me (the moods, Surprise me), what's
// kept, an old saved filter, and the same without a TMDB key. Run: node tests/tv/drive.js <out> browse
const HC = require('./home-common.js');
module.exports = async (ctx) => {
  const { p, shot, key } = ctx;
  const { check } = HC;
  const ev = (f, a) => p.evaluate(f, a);
  const scr = (k) => `[data-screen="${k}"]`;
  const head = (k = 'movie') => ev((s) => document.querySelector(`${s} [data-head] .lib-head`).textContent.replace(/\s+/g, ' ').trim(), scr(k));
  const names = (k = 'movie') => ev((s) => [...document.querySelectorAll(`${s} .lb-p`)].map((x) => ({ n: x._t?.name, g: x._t?.genres || [], y: x._t?.year, r: x._t?.rating, a: x._t?.anime })), scr(k));
  const chips = (k = 'movie') => ev((s) => [...document.querySelectorAll(`${s} .lib-chips .chip`)].map((c) => c.textContent.trim()), scr(k));
  const press = async (sel, wait = 500) => { await ev((s) => document.querySelector(s)?.focus(), sel); await key('Enter', 1, wait); };
  const foot = () => ev(() => document.querySelector('#overlays [data-act="show"]')?.textContent || '');
  const F = `${scr('movie')} [data-act="filters"]`;
  await HC(ctx, {});
  // an older version's saved shelf: a genre as a shelf, one genre and "imdb" as filters
  await ev(() => { const a = JSON.parse(localStorage.getItem('tuner.accounts'))[0]; localStorage.setItem(`tuner.a:${a.id}:movieShelf`, JSON.stringify({ shelf: 'g:Comedy', order: 'top', f: { imdb: '7' } })); });
  await ev(() => window.__tunerTest.go('movie')); await p.waitForTimeout(2500); await key('ArrowUp', 1, 400);
  check('an old saved shelf becomes a filter', (await chips()).slice(2, 6).join() === 'Top rated,Clear all,Comedy,Rated 7+', (await chips()).join('|'));
  await press(`${scr('movie')} [data-chip="clear"]`, 1800);
  check('Clear all: the plain list, focus on it', /Movies ?[\d,]+\+? films/.test(await head()) && await ev(() => document.activeElement.dataset.chip === 'top'), await head());
  await press(`${scr('movie')} [data-chip="popular"]`, 1500);
  await shot('movies');

  // the sheet, with the remote: Comedy once, Crime once, Drama twice
  await press(F, 1200);
  check('Filters opens on the genres', await ev(() => !!document.activeElement.closest('.bw-gs')));
  const at = () => ev(() => document.activeElement.dataset.g || document.activeElement.dataset.act);
  const goTo = async (g) => { for (let i = 0; i < 40 && (await at()) !== g; i++) { const m = await ev((g) => { const a = [...document.querySelectorAll('.bw-g')], x = a.indexOf(document.activeElement), y = a.findIndex((e) => e.dataset.g === g); return Math.floor(y / 4) > Math.floor(x / 4) ? 'ArrowDown' : Math.floor(y / 4) < Math.floor(x / 4) ? 'ArrowUp' : y > x ? 'ArrowRight' : 'ArrowLeft'; }, g); await key(m, 1, 60); } return (await at()) === g; };
  check('the remote reaches Comedy', await goTo('Comedy')); await key('Enter', 1, 200);
  check('… and focus stays on it after OK', (await at()) === 'Comedy');
  await goTo('Crime'); await key('Enter', 1, 200); await goTo('Drama'); await key('Enter', 2, 150);
  await p.waitForTimeout(900);
  const f1 = await foot();
  check('the button counts the films', /^Show \d+ films?$/.test(f1), f1);
  check('two wanted, one left out', await ev(() => document.querySelectorAll('.bw-g.in').length === 2 && document.querySelector('.bw-g.out')?.dataset.g === 'Drama'));
  await shot('sheet');
  // hold OK: left out at once, and off again
  const holdOk = async (g) => { await goTo(g); await p.keyboard.down('Enter'); await p.waitForTimeout(700); await p.keyboard.up('Enter'); await p.waitForTimeout(300); return ev((g) => document.querySelector(`.bw-g[data-g="${g}"]`).className, g); };
  const h1 = await holdOk('Horror'), h2 = await holdOk('Horror');
  check('hold OK leaves out at once, again: off', / out/.test(h1) && !/ (out|in)/.test(h2) && (await at()) === 'Horror', `${h1} | ${h2}`);
  await press('#overlays [data-act="match"][data-v="1"]', 900);
  const f2 = await foot();
  check('Any of these: more films', parseInt(f2.match(/\d+/)) > parseInt(f1.match(/\d+/)), `${f1} → ${f2}`);
  await press('#overlays [data-act="match"][data-v=""]', 900);
  await key('ArrowDown', 1, 300);
  check('▼ from the genres goes on down the sheet', await ev(() => ['always', 'unseen'].includes(document.activeElement.dataset.k)), await at());
  await key('Escape', 1, 1800);
  const l1 = await names(); await key('ArrowDown', 1, 300); await key('ArrowDown', 1, 900);
  const band = await ev(() => document.querySelector('[data-screen="movie"] .lb-band .cx')?.textContent);
  check('scrolled, the band says it in words', band === 'Movies · Comedy + Crime, no Drama · Popular', band);
  check('… with the rating and the genres he asked for', await ev(() => /Comedy, Crime|Crime, Comedy/.test(document.querySelector('[data-screen="movie"] .lb-band .fm').textContent) && /Rated \d/.test(document.querySelector('[data-screen="movie"] .lb-band .fm').textContent)), await ev(() => document.querySelector('[data-screen="movie"] .lb-band .fm').textContent));
  await shot('scrolled'); await key('ArrowUp', 1, 700);
  check('every film is a crime comedy and none is a drama', l1.length > 3 && l1.every((x) => x.g.includes('Comedy') && x.g.includes('Crime') && !x.g.includes('Drama')), l1.map((x) => x.n).slice(0, 5).join(', '));
  check('the count on the page is the button\'s', (await head()).includes(`${f1.match(/\d+/)[0]} film`), await head());
  const c1 = await chips();
  check('the row shows the tags, the left-out one too', c1.includes('Drama') && c1.includes('Clear all'), c1.slice(0, 9).join(' | '));
  await shot('mixed');
  await press(`${scr('movie')} [data-chip="x:g:Drama"]`, 1500);
  check('a tag takes itself off, focus stays in the row', await ev(() => !document.querySelector('[data-chip="x:g:Drama"]') && document.activeElement.dataset.chip === 'g:Drama' && !!document.activeElement.closest('.lib-chips')), await head());
  await press(`${scr('movie')} [data-chip="top"]`, 1500);
  const top = await names();
  check('Top rated keeps the filter', (await chips()).slice(2, 6).join() === 'Top rated,Clear all,All of,Comedy' && top.length > 1 && top.every((x) => x.g.includes('Crime')) && top[0].r >= top[1].r, await head());

  // nothing matches: any of them
  await press(F, 800); await press('#overlays [data-act="reset"]', 1200);
  check('Clear all in the sheet: never "No films match"', !/^No /.test(await foot()), await foot());
  for (const g of ['Western', 'Music', 'War']) await press(`#overlays .bw-g[data-g="${g}"]`, 150);
  await p.waitForTimeout(900);
  check('no match: the button says so', (await foot()) === 'No films match', await foot());
  await press('#overlays [data-act="show"]', 2000);
  check('nothing there: focus on the way out', (await at()) === 'any', await at());
  await shot('nothing');
  await press(`${scr('movie')} .lb-grid [data-act="any"]`, 1800);
  check('Any of these genres fills the page', (await names()).length > 0 && (await ev(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('movieShelf')))).f.any)), await head());

  // Pick for me
  await press(`${scr('movie')} [data-act="picks"]`, 700);
  check('Pick for me starts on Surprise me', (await at()) === 'surprise');
  await shot('picks');
  await press('#overlays [data-act="laugh"]', 1800);
  const l2 = await names();
  const listed = (k, l) => ev(async ({ k, n }) => { const l = new Set((await (await import('/tv/js/moods.js')).list('movie', k)).map((x) => x.name)); return n.length > 3 && n.every((x) => l.has(x)); }, { k, n: l.map((x) => x.n) });
  check('Easy laughs: only films from its list', await listed('laugh', l2), `${await head()} ${l2.map((x) => x.n).slice(0, 5)}`);
  await shot('laughs');
  check('a mood puts focus on the first poster', await ev(() => document.activeElement.dataset.i === '0'));
  await key('ArrowUp', 1, 500);
  await press(`${scr('movie')} [data-act="picks"]`, 600); await press('#overlays [data-act="date"]', 1800); await key('ArrowUp', 1, 500);
  check('another mood takes its place', (await chips()).includes('Date night') && !(await chips()).includes('Easy laughs') && await listed('date', await names()), (await chips()).slice(0, 9).join('|'));
  await press(`${scr('movie')} [data-act="picks"]`, 600); await press('#overlays [data-act="gem"]', 1800);
  const gm = await names();
  check('Hidden gems: its list, no Dune or Moana', await listed('gem', gm) && !gm.some((x) => /Dune|Moana/.test(x.n)), gm.map((x) => x.n).slice(0, 8).join(', '));
  await shot('gems'); await key('ArrowUp', 1, 500);
  await press(`${scr('movie')} [data-act="picks"]`, 600); await press('#overlays [data-act="laugh"]', 1800); await key('ArrowUp', 1, 500);
  await press(`${scr('movie')} [data-act="picks"]`, 600); await press('#overlays [data-act="surprise"]', 1800);
  const s1 = await ev(() => document.querySelector('.bw-tx b')?.textContent);
  check('Surprise me: a title', !!s1, s1);
  await shot('surprise');
  const got = new Set([s1]);
  for (let i = 0; i < 4; i++) { await press('#overlays [data-act="again"]', 700); got.add(await ev(() => document.querySelector('.bw-tx b')?.textContent)); }
  check('Another one: a different one each time', got.size === 5 && !got.has('Superbad') && !got.has('The Big Lebowski'), [...got].join(', '));
  await press('#overlays [data-act="save"]', 900);
  check('Save saves it', (await ev(() => document.querySelector('#overlays [data-act="save"]').textContent)) === 'Saved');
  await press('#overlays [data-act="open"]', 2500);
  check('Open opens its page', await ev(() => window.__tunerTest.state().screen === 'detail'));
  await key('Escape', 1, 1200);

  // New to me: what he watched goes (Superbad, The Big Lebowski are in his history)
  await press(F, 800); await press('#overlays [data-act="reset"]', 200); await press('#overlays .bw-g[data-g="Comedy"]', 200); await key('Escape', 1, 1800);
  const with1 = (await names()).map((x) => x.n);
  await press(F, 800); await press('#overlays [data-k="unseen"]', 300); await key('Escape', 1, 1800);
  const all = async () => ev(async () => { const out = []; for (const x of document.querySelectorAll('[data-screen="movie"] .lb-p')) out.push(x._t.name); return out; });
  const noSeen = await all();
  check('New to me leaves out what he watched', with1.some((n) => ['Superbad', 'The Big Lebowski', 'In Bruges'].includes(n)) && !noSeen.some((n) => ['Superbad', 'The Big Lebowski'].includes(n)), `${with1.slice(0, 4)} / ${noSeen.slice(0, 4)}`);
  // kept through a restart, and per kind
  await p.reload(); await p.waitForTimeout(4000);
  await ev(() => window.__tunerTest.go('movie')); await p.waitForTimeout(2500);
  check('kept after a restart', (await chips()).join().includes('Comedy,New to me'), (await chips()).join('|'));
  await ev(() => window.__tunerTest.go('series')); await p.waitForTimeout(2500); await key('ArrowUp', 1, 400);
  check('Series has its own', !(await chips('series')).includes('New to me'));
  await press(`${scr('series')} [data-act="filters"]`, 700);
  check('Series: Reality, Talk shows, and TMDB\'s pairs', await ev(() => { const t = [...document.querySelectorAll('.bw-g')].map((x) => x.textContent.trim()); return t.includes('Reality') && t.includes('Talk shows') && t.includes('Sci-Fi & Fantasy') && !t.includes('Fantasy'); }));
  await press('#overlays .bw-g[data-g="Anime"]', 150); await key('Enter', 1, 150); await press('#overlays .bw-g[data-g="Comedy"]', 200);
  await shot('series-sheet');
  await key('Escape', 1, 1800);
  const sr = await names('series');
  check('comedy series without the anime', sr.length > 3 && !sr.some((x) => ['Spy x Family', 'KonoSuba', 'One Punch Man'].includes(x.n)), sr.map((x) => x.n).slice(0, 5).join(', '));

  // No TMDB key: the same choices over Cinemeta's list
  await ev(async () => (await import('/tv/js/tmdb.js')).clearKey());
  await ev(() => window.__tunerTest.go('movie', { shelf: 'popular' })); await p.waitForTimeout(2500); await key('ArrowUp', 1, 400);
  await press(F, 800);
  check('no key: no services', await ev(() => !document.querySelector('#overlays [data-k="svc"]')));
  await press('#overlays .bw-g[data-g="Comedy"]', 200); await key('Escape', 1, 2500);
  const nk = await names();
  check('no key: comedies from Cinemeta', nk.length > 3 && nk.every((x) => x.g.includes('Comedy')) && /so far/.test(await head()), await head());
};
