// Pictures of the TV's cast row and person page for a design review (tests/people-shots.js has the other two apps).
// Run: node tests/tv/drive.js <out> people-shots
const HC = require('./home-common.js');
const T = require('../mock-tmdb.js');
module.exports = async (ctx) => {
  const { p, shot, key } = ctx, H = 'http://127.0.0.1:8899';
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, a, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return; await p.waitForTimeout(150); } };
  const open = async (slug) => { const x = T.bySlug(slug); await ev(async (x) => { await (await import('/tv/js/shelves.js')).openItem({ kind: x.type, id: x.imdb, imdb: x.imdb, tmdb: x.tmdb, name: x.name, year: x.year, genres: x.genres, poster: '' }); }, x); await wait(() => document.querySelectorAll('[data-screen="detail"] .pp img').length > 3); await p.waitForTimeout(1500); };
  const down = async (sel, n = 8) => { for (let i = 0; i < n && !(await ev((s) => !!document.activeElement.closest(s), sel)); i++) await key('ArrowDown', 1, 350); };
  const person = async (x) => { await ev(async (x) => { (await import('/tv/js/screens/person.js')).openPerson(x); }, x); await p.waitForTimeout(300); await wait(() => document.querySelector('[data-screen="person"] .pn-st, [data-screen="person"] .pc')); await p.waitForTimeout(700); };
  await HC(ctx, {});
  await ev(async (l) => { const s = await import('/tv/js/state.js'); for (const x of l) s.markWatched({ kind: 'movie', id: x.imdb, name: x.name, _title: x.name, year: x.year }); }, ['heat', 'niceguys', 'rams'].map((s) => T.bySlug(s)));
  await open('heat'); await shot('film-top'); await down('.track[data-who]'); await key('ArrowRight', 2, 300); await shot('film-cast');
  await key('ArrowRight', 4, 200); await shot('film-cast-long-name'); await key('ArrowDown', 1, 500); await shot('film-more'); await key('ArrowUp', 1, 400); await key('ArrowLeft', 3, 200);
  await fetch(`${H}/_tmdb/slow?ms=1800`); await key('Enter', 1, 500); await shot('person-loading'); await fetch(`${H}/_tmdb/reset`);
  await wait(() => document.querySelectorAll('[data-screen="person"] .pc').length > 5); await p.waitForTimeout(1500); await shot('person-top');
  await key('ArrowUp', 1, 300); await shot('person-bio-focus'); await key('Enter', 1, 500); await shot('person-bio-open'); await key('Escape', 1, 400);
  await key('ArrowDown', 1, 300); await key('ArrowRight', 3, 250); await shot('person-right');
  await ev(() => document.activeElement.dispatchEvent(new CustomEvent('tvhold', { bubbles: true }))); await p.waitForTimeout(1200); await shot('person-menu'); await key('Escape', 1, 400);
  await key('ArrowDown', 1, 500); await shot('person-row2'); await key('ArrowDown', 1, 500); await key('ArrowRight', 1, 300); await shot('person-row3');
  await open('severance'); await shot('series-top'); await down('.track[data-who]'); await shot('series-cast');
  await person({ name: 'Ava Lind' }); await shot('director-top');
  await person({ tmdb: 5101, name: 'Rurik Dane' }); await shot('died');
  await person({ tmdb: 5009, name: 'Victor Holt' }); await key('ArrowDown', 1, 400); await key('PageDown', 2, 300); await shot('long-career'); await ev(() => document.activeElement.dispatchEvent(new CustomEvent('tvhold', { bubbles: true }))); await p.waitForTimeout(1200); await shot('long-career-menu'); await ev(() => [...document.querySelectorAll('.ctxmenu .fx')].find((x) => /top rated first/.test(x.textContent)).click()); await p.waitForTimeout(500); await key('ArrowRight', 3, 200); await shot('long-career-top-rated');
  await person({ name: 'Ava Nobody' }); await shot('nothing-found');
  await p.route('**/tmdb/3/**', (r) => r.abort()); await person({ name: 'Tenzin Norgay' }); await p.waitForTimeout(800); await shot('person-half'); await person({ tmdb: 5012, name: 'Ida Vance' }); await shot('person-error');
};
