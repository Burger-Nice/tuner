// Actors and directors on the TV (app/tv/js/people.js, screens/person.js; design/ui-v1/people/SPEC.md), with the remote:
// a film's people, a person's page, a film from it, and Back all the way with the focus where it was. Then a series,
// no TMDB key, and TMDB not answering. Run: node tests/tv/drive.js <out> people
const HC = require('./home-common.js');
const T = require('../mock-tmdb.js');
module.exports = async (ctx) => {
  const { p, shot, key } = ctx, { check } = HC;
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, a, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };
  const open = (slug) => { const x = T.bySlug(slug); return ev(async (x) => { await (await import('/tv/js/shelves.js')).openItem({ kind: x.type, id: x.imdb, imdb: x.imdb, tmdb: x.tmdb, name: x.name, year: x.year, genres: x.genres, poster: '' }); }, x); };
  const who = () => ev(() => [...document.querySelectorAll('[data-screen="detail"] .pp')].map((x) => `${x.querySelector('b').textContent}/${x.querySelector('small').textContent}`));
  const rows = () => ev(() => [...document.querySelectorAll('[data-screen="person"] .rowtitle')].map((x) => x.firstChild.textContent));
  const on = () => ev(() => { const a = document.activeElement; return a.querySelector?.('b, .cap')?.textContent || a.textContent; });
  const inView = () => ev(() => { const a = document.activeElement.getBoundingClientRect(); return a.top >= 27 && a.bottom <= 516 && a.left >= 20 && a.right <= 940; });
  const down = async (sel, n = 6) => { for (let i = 0; i < n && !(await ev((s) => !!document.activeElement.closest(s), sel)); i++) await key('ArrowDown', 1, 350); return ev((s) => !!document.activeElement.closest(s), sel); };
  await HC(ctx, {});
  await open('departed');
  check('a film\'s people come with photos and roles', await wait(() => document.querySelectorAll('[data-screen="detail"] .pp img').length > 3), (await who()).join(', '));
  const l = await who();
  check('the director first, then the cast in its order', /\/Director$/.test(l[0]) && /\/Agnes$/.test(l[1]) && l.length === 9, l.slice(0, 3).join(', '));
  await shot('film');
  check('▼ reaches them', await down('.track[data-who]')); check('… on the screen', await inView());
  await key('ArrowRight', 1, 300); const actor = await on(); await shot('film-focus');
  await key('ArrowRight', 7, 200); check('the last one stays on the screen', await inView(), await on());
  for (let i = 0; i < 8 && await on() !== actor; i++) await key('ArrowLeft', 1, 200);
  await key('ArrowDown', 1, 500);
  check('▼ again: More like this slides up into view', await ev(() => !!document.activeElement.closest('.track[data-more]')) && await inView(), await on());
  await shot('film-more');
  await key('ArrowUp', 1, 400); check('▲ goes back to the same person', await on() === actor, await on());
  await key('ArrowUp', 3, 300); check('▲ to the buttons: the page is back at its top', await ev(() => !document.querySelector('[data-screen="detail"] .d-page').style.transform));
  await down('.track[data-who]'); await key('Enter', 1, 200);
  check('OK opens the person at once with the name', await ev((n) => document.querySelector('[data-screen="person"] [data-ttl]')?.textContent === n, actor), actor);
  check('their films come', await wait(() => document.querySelectorAll('[data-screen="person"] .pc').length > 5), (await rows()).join(', '));
  await p.waitForTimeout(400);
  check('the first poster has the focus', await ev(() => !!document.activeElement.closest('[data-screen="person"] .track')) && await inView(), await on());
  const head = await ev(() => document.querySelector('[data-screen="person"] .pn-h').innerText.replace(/\s+/g, ' '));
  check('who they are: the job, born, where from, the biography', /Actor/.test(head) && /Born 11 November 1974 \(age 5\d\)/.test(head) && /Bergen, Norway/.test(head) && /harbour town/.test(head) && !/Wikipedia/.test(head), head.slice(0, 160));
  await shot('person');
  const bare = [];   // (every card of the row is written out over it: the title and the part, where cut)
  for (let i = 0; i < 12; i++) {
    bare.push(await ev(() => { const c = document.activeElement, n = document.querySelector('.rowtitle[data-n="0"] .pn-now').textContent; return { n, cap: c.querySelector('.cap').textContent, as: c.querySelector('.cm').textContent }; }));
    await key('ArrowRight', 1, 150);
  }
  check('Known for: the rating on every card, beside it only what one had to cut', bare.every((x) => /★ \d/.test(x.as) && (!x.n || x.cap.startsWith(x.n.split(' · ')[0]) || x.as.startsWith(x.n))) && bare.some((x) => !x.n), JSON.stringify(bare.map((x) => x.n).slice(0, 5)));
  await key('ArrowLeft', 11, 120);
  await key('ArrowUp', 1, 300); await key('Enter', 1, 500);
  check('OK on the biography opens all of it', await ev(() => /left it/.test(document.querySelector('.sheet.about')?.innerText || ''))); await shot('bio');
  await key('Escape', 1, 400);
  await key('ArrowDown', 2, 400); check('▼ to the second row, on the screen', await ev(() => document.activeElement.closest('[data-n]')?.dataset.n === '1') && await inView(), (await rows())[1]); await shot('person-row2');
  await key('ArrowRight', 3, 250); const film = await on();
  await ev(() => document.activeElement.dispatchEvent(new CustomEvent('tvhold', { bubbles: true })));
  check('holding OK on a film: Play now, Save, Details', await wait(() => /Play now[^]*Save[^]*Details/.test(document.querySelector('.ctxmenu')?.innerText || ''), 0, 4000)); await key('Escape', 1, 400);
  check('Back closes the menu, still on that film', !(await ev(() => !!document.querySelector('.ctxmenu'))) && await on() === film);
  await key('Enter', 1, 1500);
  check('OK opens that film', await wait((n) => document.querySelector('[data-screen="detail"]:not([hidden]) [data-ttl]')?.textContent === n, film), film);
  await wait(() => document.querySelectorAll('[data-screen="detail"] .pp').length > 3); await down('.track[data-who]'); const second = await on();
  await key('Enter', 1, 2000); check('a second person from there', await ev((n) => document.querySelector('[data-screen="person"] [data-ttl]')?.textContent === n, second), second);
  await key('Escape', 1, 1200); check('Back: the film, on that person', await on() === second, await on());
  await key('Escape', 1, 1200); check('Back: the first person, on that film', await ev((n) => document.querySelector('[data-screen="person"]:not([hidden]) [data-ttl]')?.textContent === n, actor) && await on() === film, await on());
  await key('Escape', 1, 1500); check('Back: the first film, on the first person', await ev(() => document.querySelector('[data-screen="detail"]:not([hidden]) [data-ttl]')?.textContent === 'The Departed') && await on() === actor, await on());
  // a series: under the episodes
  await key('Escape', 1, 800); await open('severance');
  check('a series has them too', await wait(() => document.querySelectorAll('[data-screen="detail"] .pp img').length > 3), (await who())[0]);
  check('… its creator first', /\/Creator$/.test((await who())[0])); await p.waitForTimeout(1500); await shot('series');
  const reached = await down('.track[data-who]', 8); check('▼ past the episodes starts at the creator', reached && await on() === (await who())[0].split('/')[0], await on());
  check('▼ past the episodes reaches them, on the screen', await down('.track[data-who]', 8) && await inView(), await on()); await shot('series-focus');
  await key('ArrowUp', 1, 400); check('▲ goes back to the episodes', await ev(() => !!document.activeElement.closest('.track[data-eps]')) && await inView());
  // someone no source has a page for, a person by name only, and by the IMDb id
  const person = async (x) => { await ev(async (x) => { (await import('/tv/js/screens/person.js')).openPerson(x); }, x); await p.waitForTimeout(300); await wait(() => !document.querySelector('[data-screen="person"] .spin, [data-screen="person"] .a-spin') && document.querySelector('[data-screen="person"] .pn-st, [data-screen="person"] .pc')); await p.waitForTimeout(500); };
  await person({ name: 'Ava Lind' }); check('by the name alone: a director, what they directed first', (await rows()).includes('Directed') && await ev(() => /Director/.test(document.querySelector('[data-screen="person"] .pn-h').innerText)), (await rows()).join(', ')); await shot('director');
  // a long career: P- to an earlier decade, P+ back; where he is in it; what he has watched
  await ev(async (x) => (await import('/tv/js/state.js')).markWatched({ kind: 'movie', id: x.imdb, name: x.name, _title: x.name, year: x.year }), T.bySlug('heat'));
  await person({ tmdb: 5009, name: 'Victor Holt' }); await key('ArrowDown', 1, 400);
  const yr = () => ev(() => parseInt(document.activeElement.querySelector('.cm').textContent.split('\n').pop(), 10));
  const y0 = await yr(); await key('PageDown', 1, 300); const y1 = await yr(); await key('PageDown', 1, 300); const y2 = await yr();
  check('P- goes to the decade before', Math.floor(y0 / 10) - Math.floor(y1 / 10) === 1 && Math.floor(y1 / 10) - Math.floor(y2 / 10) === 1 && await inView(), `${y0} ${y1} ${y2}`);
  check('… and the row says where he is, and the keys', await ev(() => /\d+ of \d+/.test(document.querySelector('.rowtitle.on small').textContent) && /P−/.test(document.querySelector('.rowtitle.on').innerText)));
  await key('PageUp', 1, 300); check('P+ goes back', await yr() === y1, await yr());
  check('… and the keys say which decade', await ev(() => /^P\+\s*\d{3}0s\s*P−\s*\d{3}0s$/.test(document.querySelector('.rowtitle.on .pn-keys').innerText.trim())), await ev(() => document.querySelector('.rowtitle.on .pn-keys').innerText));
  await key('ArrowUp', 1, 300); const pill = await ev(() => document.activeElement.dataset.act); await key('Enter', 1, 400); await key('ArrowDown', 1, 200); await key('Enter', 1, 600);
  const tops = await ev(() => [...document.activeElement.closest('.track').children].slice(0, 12).map((x) => +(/★ ([\d.]+)/.exec(x.querySelector('.cm').textContent) || [])[1]));
  check('Up to Sort, Top rated: from the first card', pill === 'sort' && tops.every((v, i) => v && (!i || v <= tops[i - 1])) && await ev(() => /^1 of/.test(document.querySelector('.rowtitle.on small').textContent) && /Top rated/.test(document.querySelector('.rowtitle.on .pillbtn').textContent)), tops.join()); await shot('top-rated');
  await key('ArrowDown', 1, 300); await key('ArrowUp', 1, 300); check('Up from the row below: the films, not the button', await ev(() => !!document.activeElement.closest('.track[data-r="movies"]')));
  check('a film he has watched has a check', await ev(() => [...document.querySelectorAll('[data-screen="person"] .pn-seen')].some((x) => x.closest('.pc').querySelector('.cap').textContent === 'Heat')));
  await person({ imdb: 'nm995003' }); check('by the IMDb id alone', await ev(() => document.querySelector('[data-screen="person"] [data-ttl]').textContent === 'Theo Holt'));
  await person({ name: 'Ava Nobody' }); check('never somebody else with a name like it, and a way back', await ev(() => document.activeElement.dataset.act === 'back') && await ev(() => /No movies or series found for Ava\sNobody/.test(document.querySelector('[data-screen="person"]').innerText)));
  await key('Escape', 1, 900); check('Back works from an empty page', await ev(() => document.querySelector('[data-screen="person"] [data-ttl]').textContent === 'Theo Holt'));
  // TMDB doesn't answer
  await p.route('**/tmdb/3/**', (r) => r.abort());
  await person({ tmdb: 5012, name: 'Ida Vance' }); await p.waitForTimeout(500);
  const txt = await ev(() => document.querySelector('[data-screen="person"]').innerText); await shot('no-answer');
  check('TMDB not answering is said, with Try again', /didn't answer/.test(txt) && await ev(() => document.activeElement.dataset.act === 'again'), txt.replace(/\s+/g, ' ').slice(0, 120));
  await p.unroute('**/tmdb/3/**'); await key('Enter', 1, 1500); check('Try again shows the page', await wait(() => document.querySelectorAll('[data-screen="person"] .pc').length > 3) && await ev(() => !!document.activeElement.closest('.pc')));
  // no key: the names from the title's details, the films from Cinemeta
  await HC(ctx, { key: false });
  await ev(async () => { await (await import('/tv/js/shelves.js')).openItem({ kind: 'movie', id: 'tt9000010', imdb: 'tt9000010', name: 'Tenzing', year: 2026, genres: [], poster: '' }); });
  check('no key: the names, with initials', await wait(() => document.querySelectorAll('[data-screen="detail"] .pp').length === 3), (await who()).join(', ')); await shot('no-key-film');
  await down('.track[data-who]'); await key('ArrowRight', 2, 250); await key('Enter', 1, 2500); await shot('no-key-person');
  check('… and the films under that name, and what a key adds', await ev(() => [...document.querySelectorAll('[data-screen="person"] .pc .cap')].map((x) => x.textContent).join() === 'Tenzing' && /TMDB key/.test(document.querySelector('[data-screen="person"]').innerText)));
};
