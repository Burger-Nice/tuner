// The Trailer button in a title page's fullest rows on the TV (design/ui-v1/trailers/SPEC.md): a series with a Version and a
// Subtitles pill, and the wait before a film plays. Everything ends inside x 912, and nothing is cut.
// Run: tests/tv/serve.sh, then node tests/tv/drive.js <outdir> trailer-row
const C = require('./addons-common.js');
// what the pills and the button say in his fullest rows, put in the real row
const FULL = [['Resume S3 · E4', '4K', ' Dolby Vision Blu-ray', ''], ['Resume S10 · E12', '4K', ' Dolby Vision web', ''], ['Resume S10 · E12', '4K', ' Dolby Vision Blu-ray', ''], ['Resume S10 · E12', '1080p', ' HDR10 Blu-ray', '5'], ['Watch again from S1 · E1', '4K', ' Dolby Vision Blu-ray', '5']];
module.exports = async ({ p, shot, key }) => {
  const { check } = C, ev = (f, a) => p.evaluate(f, a);
  await p.route(/ytimg\.com|youtube\.com/, (r) => r.fulfill({ status: 204 }));
  await C({ p, key }, { addons: true });
  const row = () => ev(() => [...document.querySelector('[data-screen="detail"] .d-col .btn').parentElement.children].map((x) => ({ t: x.innerText.trim(), r: Math.round(x.getBoundingClientRect().right), cut: x.scrollWidth > x.clientWidth + 1 })));
  const good = (l, n) => l.length === n && l.every((x) => x.r <= 912 && !x.cut) && l.some((x) => x.t === 'Trailer');
  await ev(() => window.__tunerTest.go('series')); await p.waitForTimeout(2500);
  await ev(async () => { const a = await import('/tv/js/actions.js'), c = await import('/tv/js/catalog.js'); a.openDetail(c.catalog.series.titles.find((x) => x.name === 'The Bear')); }); await p.waitForTimeout(7000);
  let l = await row(); check('a series with both pills', good(l, 5), JSON.stringify(l)); await shot('series-both-pills');
  await ev(async () => { (await import('/tv/js/state.js')).recordProgress({ kind: 'episode', id: 'tt9000020:3:4' }, 700, 1300, true); }); await p.waitForTimeout(500);
  l = await row(); check('and Resume S3 · E4', good(l, 5) && /^Resume/.test(l[0].t), JSON.stringify(l)); await shot('series-resume');
  for (const f of FULL) {
    await ev(async ([play, res, kd, season]) => {
      const r = document.querySelector('[data-screen="detail"] .d-col .btn').parentElement, put = (n, x) => { n.childNodes[n.childNodes.length - 1].data = x; };
      put(r.children[0], play); r.querySelector('[data-act="version"] span').innerHTML = `${res}<span class="ad-kd">${kd}</span><span class="ad-src"> · Northlight</span>`;
      if (season) r.querySelector('[data-act="trailer"]').innerHTML = `${r.querySelector('[data-act="trailer"] svg').outerHTML}<span><i class="d-sn">Season </i><i class="d-s">S</i>${season} trailer</span>`;
      (await import('/tv/js/screens/detail.js')).fitRow(r);
    }, f);
    l = await row(); check(`${f.join(' ')}`, l.every((x) => x.r <= 912 && !x.cut), JSON.stringify(l.map((x) => `${x.t}@${x.r}`)));
  }
  await shot('series-fullest');
  await key('Escape', 1, 500);
  await ev(async () => { (await (await import('/tv/js/addons.js')).meta('movie', 'tt9000002')).trailers = [{ ytId: 'northern___', title: 'x' }]; (await import('/tv/js/shelves.js')).openItem({ kind: 'movie', id: 'tt9000002', imdb: 'tt9000002', name: 'Northern Lights', src: 'cinemeta' }); });
  await p.waitForTimeout(700); await key('Enter', 1, 600);
  l = await row(); check('the wait before a film plays', good(l, 4) && /^Playing in/.test(l[0].t), JSON.stringify(l)); await shot('waiting');
  await key('ArrowRight', 2, 150); await key('Enter', 1, 400); l = await row();
  check('Trailer stops that wait', !/^Playing in/.test(l[0].t) && await ev(() => document.activeElement.dataset.act) === 'trailer', JSON.stringify(l[0])); await p.waitForTimeout(4500);
  check('and the film doesn\'t start', await ev(() => window.__tunerTest.state().screen) === 'detail');
};
