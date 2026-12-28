// Actors and directors in the TV's Search (app/tv/js/findpeople.js; design/ui-v1/people/SPEC.md "In Search"), with the
// remote. Run: node tests/tv/drive.js <out> search-people
const HC = require('./home-common.js');
module.exports = async (ctx) => {
  const { p, shot, key } = ctx, { check } = HC;
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, a, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };
  const right = () => ev(() => document.querySelector('[data-screen="search"] [data-right]').innerText.replace(/\s+/g, ' '));
  const put = async (s, ms = 2200) => { await ev((s) => { const k = (x) => document.querySelector(`[data-screen="search"] .key[data-key="${x}"]`).click(); k('clr'); for (const c of s.toUpperCase()) k(c); }, s); await p.waitForTimeout(ms); };
  const fits = () => ev(() => { const b = document.querySelector('.s-scope'), r = [...b.children].map((x) => x.getBoundingClientRect().right); return Math.max(...r); });
  await HC(ctx, {});
  await ev(() => window.__tunerTest.go('search')); await p.waitForTimeout(2500); await shot('empty');
  await put('ida h'); await shot('first');
  check('a name nothing else has: the top result', await ev(() => /Ida Holt/.test(document.querySelector('.s-list .rrow')?.innerText || '')), (await right()).slice(0, 160));
  check('what they do and what they are known for', /Ida Holt Actor ?\S+/.test(await right()));
  check('the name is offered over the keyboard', await ev(() => [...document.querySelectorAll('[data-sugg]')].some((x) => x.dataset.sugg === 'Ida Holt')));
  check('all five chips stand inside the screen', await fits() <= 912, await fits());
  await ev(() => document.querySelector('.kb [data-key="F"]').focus()); await key('ArrowRight', 1, 400); if (await ev(() => !!document.activeElement.closest('.s-scope'))) await key('ArrowDown', 1, 300);
  await shot('first-focus'); await key('Enter', 1, 1500);
  check('OK opens their page', await wait(() => document.querySelector('[data-screen="person"]:not([hidden]) [data-ttl]')?.textContent === 'Ida Holt' && document.querySelectorAll('[data-screen="person"] .pc').length > 3)); await shot('person');
  await key('Escape', 1, 1200); check('Back: Search, on them, the text kept', await ev(() => /Ida Holt/.test(document.activeElement.innerText) && /IDA H/.test(document.querySelector('.sfield').innerText)));
  await put('lin'); await shot('mid'); const t = await right();
  check('many with the name: a few, the rest behind All N people', /All \d+ people/.test(t), t.slice(0, 260));
  await ev(() => document.querySelector('.s-more[data-scope="who"]').click()); await p.waitForTimeout(600); await shot('people-chip');
  const n = await ev(() => document.querySelectorAll('.s-list .rrow').length);
  check('the People chip: all of them', n > 5 && await ev(() => document.querySelector('.s-scope .sel')?.textContent.startsWith('People')), n);
  for (let i = 0; i < n + 3; i++) await key('ArrowDown', 1, 80);
  await p.waitForTimeout(400); check('▼ past the last stays on it, on the screen', await ev(() => { const r = document.activeElement.getBoundingClientRect(); return !!document.activeElement.closest('.s-list') && r.bottom <= 513; }));
  await put('n'); await ev(() => document.querySelector('.s-scope [data-scope="who"]').click()); check('the chips fit with full counts too', await ev(() => { document.querySelectorAll('.s-scope small').forEach((x) => (x.textContent = x.parentElement.dataset.scope === 'who' ? '40' : '99+')); return Math.max(...[...document.querySelector('.s-scope').children].map((x) => x.getBoundingClientRect().right)); }) <= 912, await fits());
  await put('zzz'); await shot('nobody'); check('nobody: said', /No actor or director called/.test(await right()));
  await put('broken'); await shot('failed'); check('TMDB fails: said, with Try again', /TMDB didn't answer/.test(await right()) && await ev(() => !!document.querySelector('[data-act="askppl"]')));
  await ev(() => document.querySelector('.s-scope [data-scope="all"]').click());
  await put('heat'); await shot('title'); check('a title by that very name comes first', !/Top result .*Actor/.test(await right()), (await right()).slice(0, 200));
  await ev(async () => (await import('/tv/js/tmdb.js')).clearKey()); await ev(() => document.querySelector('.s-scope [data-scope="who"]').click()); await put('ida holt'); await shot('nokey');
  check('no TMDB key: what it takes', /TMDB key/.test(await right()), (await right()).slice(0, 200));
};
