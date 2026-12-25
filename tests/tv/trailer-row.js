// The Trailer button in a title page's fullest rows on the TV (design/ui-v1/trailers/SPEC.md): a series with a Version and a
// Subtitles pill, and the wait before a film plays. Everything ends inside x 912, and nothing is cut.
// Run: tests/tv/serve.sh, then node tests/tv/drive.js <outdir> trailer-row
const C = require('./addons-common.js');
// what the pills and the button say in his fullest rows, put in the real row
const FULL = [['Play S1 · E1', '4K', 'Dolby Vision', 'web', '', 'English', /4K Dolby Vision/], ['Resume S3 · E4', '4K', 'HDR10', 'web', '', 'English', /4K HDR/], ['Resume S3 · E4', '4K', 'Dolby Vision', 'Blu-ray', '', 'none yet', /4K DV/], ['Resume S10 · E12', '4K', 'Dolby Vision', 'Blu-ray', '', 'none yet', /4K/], ['Resume S10 · E12', '1080p', 'HDR10', 'Blu-ray', '5', 'none yet', /1080p/], ['Watch again from S1 · E1', '4K', 'Dolby Vision', 'Blu-ray', '5', 'none yet', /4K/],
  ['Watch again from S1 · E1', '4K', 'Dolby Vision', 'web', 'final', 'English', /4K/], ['Watch again from S1 · E1', '1080p', 'HDR10', 'Blu-ray', 'final', 'none yet', /1080p/]];
module.exports = async ({ p, shot, key }) => {
  const { check } = C, ev = (f, a) => p.evaluate(f, a);
  await p.route(/ytimg\.com|youtube\.com/, (r) => r.fulfill({ status: 204 }));
  await C({ p, key }, { addons: true });
  const row = () => ev(() => [...document.querySelector('[data-screen="detail"] .d-col .btn').parentElement.children].map((x) => ({ t: x.innerText.trim(), r: Math.round(x.getBoundingClientRect().right), cut: x.scrollWidth > x.clientWidth + 1 })));
  const good = (l, n) => l.length === n && l.every((x) => x.r <= 907 && !x.cut) && l.some((x) => x.t === 'Trailer');
  await ev(() => window.__tunerTest.go('series')); await p.waitForTimeout(2500);
  await ev(async () => { const a = await import('/tv/js/actions.js'), c = await import('/tv/js/catalog.js'); a.openDetail(c.catalog.series.titles.find((x) => x.name === 'The Bear')); }); await p.waitForTimeout(7000);
  let l = await row(); check('a series with both pills', good(l, 5), JSON.stringify(l)); await shot('series-both-pills');
  await ev(async () => { (await import('/tv/js/state.js')).recordProgress({ kind: 'episode', id: 'tt9000020:3:4' }, 700, 1300, true); }); await p.waitForTimeout(500);
  l = await row(); check('and Resume S3 · E4', good(l, 5) && /^Resume/.test(l[0].t), JSON.stringify(l)); await shot('series-resume');
  for (const f of FULL) {
    await ev(async ([play, res, rg, kd, season, subs]) => {
      const r = document.querySelector('[data-screen="detail"] .d-col .btn').parentElement, put = (n, x) => { for (const c of n.childNodes) if (c.nodeType === 3) c.data = x; };
      put(r.children[0], ''); r.children[0].querySelector('span')?.remove(); r.children[0].insertAdjacentHTML('beforeend', `<span>${play.replace(/^Watch again( from .*)/, 'Watch again<i class="d-from">$1</i>')}</span>`); r.querySelector('[data-act="version"] span').innerHTML = `${res}<span class="ad-rg"> ${rg}</span><span class="ad-rs"> ${rg === 'Dolby Vision' ? 'DV' : 'HDR'}</span><span class="ad-kd"> ${kd}</span><span class="ad-src"> · Northlight</span>`;
      if (season) r.querySelector('[data-act="trailer"]').innerHTML = `${r.querySelector('[data-act="trailer"] svg').outerHTML}<span>${season === 'final' ? '<i class="d-sn">Final season </i><i class="d-s">Final </i>' : `<i class="d-sn">Season </i><i class="d-s">S</i>${season} `}trailer</span>`;
      r.querySelector('[data-act="subs"] > span').innerHTML = `<span class="st-pre">Subtitles: </span>${subs === 'none yet' ? '<span class="st-no">No subs yet</span><span class="st-pre">none yet</span>' : subs}`;
      (await import('/tv/js/screens/detail.js')).fitRow(r);
    }, f.slice(0, 6));
    l = await row(); check(f.slice(0, 6).join(' '), f[6].test(l[3].t) && l.every((x) => x.r <= 907 && !x.cut), JSON.stringify(l.map((x) => `${x.t}@${x.r}`)));
  }
  await shot('series-fullest');
  await key('Escape', 1, 500);
  await ev(async () => { (await (await import('/tv/js/addons.js')).meta('movie', 'tt9000002')).trailers = [{ ytId: 'northern___', title: 'x' }]; (await import('/tv/js/shelves.js')).openItem({ kind: 'movie', id: 'tt9000002', imdb: 'tt9000002', name: 'Northern Lights', src: 'cinemeta' }); });
  await p.waitForTimeout(700); await key('Enter', 1, 600);
  l = await row(); check('the wait before a film plays', good(l, 4) && /^Playing in/.test(l[0].t), JSON.stringify(l)); await shot('waiting');
  await key('ArrowRight', 2, 150); await key('Enter', 1, 400); l = await row();
  check('Trailer stops that wait', !/^Playing in/.test(l[0].t) && await ev(() => document.activeElement.dataset.act) === 'trailer', JSON.stringify(l[0])); await p.waitForTimeout(4500);
  check('and the film doesn\'t start', await ev(() => window.__tunerTest.state().screen) === 'detail');
  // a film that only downloads: before, and while the debrid service fetches it (Trailer put in: this one has none)
  await key('Escape', 1, 500);
  await ev(async () => { (await (await import('/tv/js/addons.js')).meta('movie', 'tt9000016')).trailers = [{ ytId: 'saltroad___', title: 'x' }]; (await import('/tv/js/shelves.js')).openItem({ kind: 'movie', id: 'tt9000016', imdb: 'tt9000016', name: 'Salt Road', src: 'cinemeta' }); });
  // (Download is said once every add-on has answered: the slow one takes about ten seconds)
  await p.waitForFunction(() => /^Download/.test(document.querySelector('[data-screen="detail"] .d-col .btn')?.textContent.trim() || ''), null, { timeout: 25000 }).catch(() => {});
  await p.waitForTimeout(400); l = await row(); check('a film that only downloads', good(l, 4) && /^Download/.test(l[0].t), JSON.stringify(l)); await shot('download');
  await ev(async () => { const s = document.querySelector('[data-screen="detail"] .d-col .btn'), r = s.parentElement; s.childNodes[s.childNodes.length - 1].data = 'Check the download'; r.querySelector('.ad-wcap').innerHTML = 'Your debrid service is fetching it<span class="ad-wlead"> · it plays when it\'s there</span>'; (await import('/tv/js/screens/detail.js')).fitRow(r); });
  l = await row(); check('and while it is fetched', good(l, 4), JSON.stringify(l)); await shot('downloading');
};
