// More like this on the TV (app/tv/js/morelike.js): what Rapt found alike, reached with the remote, opening the right film,
// and the row not changing under the focus. Run: node tests/tv/drive.js <out> alike
const HC = require('./home-common.js');
module.exports = async (ctx) => {
  const { p, shot, key } = ctx, { check } = HC;
  const ev = (f, a) => p.evaluate(f, a);
  await HC(ctx, {});
  await ev(async () => { await (await import('/tv/js/alike.js')).load(8000); });
  const row = () => ev(() => [...document.querySelectorAll('[data-screen="detail"] .track[data-more] .wc b')].map((x) => x.textContent));
  await ev(async () => { await (await import('/tv/js/shelves.js')).openItem({ kind: 'movie', id: 'tt0829482', imdb: 'tt0829482', name: 'Superbad', year: 2007, genres: ['Comedy'], poster: '' }); });
  for (let i = 0; i < 60 && (await row()).length < 9; i++) await p.waitForTimeout(250);   // (nothing else shows first)
  const near = await ev(async () => (await (await import('/tv/js/alike.js')).like('movie', 'tt0829482')).map((x) => x.name));
  const l = await row();
  check('the row is what Rapt found alike', l.length >= 9 && l.filter((n) => near.includes(n)).length >= l.length * 0.7, l.slice(0, 6).join(', '));
  check('never the film itself', !l.includes('Superbad'));
  await shot('more');
  for (let i = 0; i < 6 && !(await ev(() => !!document.activeElement.closest('.track[data-more]'))); i++) await key('ArrowDown', 1, 300);
  await key('ArrowRight', 2, 300);
  const on = await ev(() => document.activeElement.querySelector('b')?.textContent);
  check('the remote reaches it', on === l[2], on);
  await shot('focused');
  await key('Enter', 1, 2500);
  check('OK opens that film', await ev((n) => document.querySelector('[data-screen="detail"] [data-ttl]')?.textContent === n, on), on);
  await key('Escape', 1, 1500);
  check('Back: the first film, focus on the card it was on', await ev((n) => document.querySelector('[data-screen="detail"] [data-ttl]')?.textContent === 'Superbad' && document.activeElement.querySelector('b')?.textContent === n, on), await ev(() => document.activeElement.textContent));
};
