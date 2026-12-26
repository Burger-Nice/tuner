// Links that only start a download at the debrid service (design/ui-v1/copies/RANKING.md 2.2), on the three apps in
// Chromium: Harbour Lights (a 4K download, a 1080p that turns out to be the clip, a 1080p that plays) opens on the one
// that plays; Salt Road (nothing but a download) says Download, plays the clip, waits in the Downloading list, and plays
// once the service has it. Run: tests/tv/serve.sh, node scripts/build-web.js phone and serve www/ on 8779, then
// node tests/downloads.js <outdir> [desktop|phone|tv]   (PW=<a playwright with browsers>; not two apps at once)
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs');
const path = require('path');
const out = path.resolve(process.argv[2] || '.tmp/downloads-shots');
const only = process.argv[3] || '';
const H = 'http://127.0.0.1:8899';
fs.mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(66)} ${String(detail).replace(/\s+/g, ' ').slice(0, 260)}`); };
const APPS = {
  desktop: { url: 'http://127.0.0.1:8777/desktop.html', view: { viewport: { width: 1440, height: 900 } }, ready: () => window.__desktopReady, page: '.pg-detail' },
  phone: { url: process.env.PHONE_URL || 'http://127.0.0.1:8779/index.html', view: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ready: () => window.__tunerTest, page: '[data-screen="detail"]' },
  tv: { url: 'http://127.0.0.1:8777/tv.html', view: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 }, ready: () => window.__tunerTest, page: '[data-screen="detail"]' },
};
async function run(b, app) {
  const A = APPS[app];
  console.log(`--- ${app}`);
  await fetch(`${H}/_stremio/reset`);
  const p = await (await b.newContext(A.view)).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (app === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
  await p.addInitScript((H) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api`, stremioLink: `${H}/stremio-link`, ratingsUrl: `${H}/ratings.json`, tmdbBase: `${H}/tmdb/3`, tmdbImg: `${H}/tmdb-img` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
  }, H);
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, ms = 12000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };
  const shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${app}-${n}.png` }); };
  const text = (sel) => ev((s) => document.querySelector(s)?.innerText || '', sel);
  await p.goto(A.url);
  await wait(A.ready);
  await signIn(p, app, { ev, wait });
  await ev(async (H) => {
    const acc = JSON.parse(localStorage.getItem('tuner.accounts') || '[]')[0], pre = `tuner.a:${acc.id}:`;
    const r = await fetch(`${H}/stremio-api/api/addonCollectionGet`, { method: 'POST', body: JSON.stringify({ authKey: 'AK-test-1' }) }).then((x) => x.json());
    const ok = r.result.addons.filter((x) => /\/addon\/(cinemeta|northlight)/.test(x.transportUrl));
    localStorage.setItem(pre + 'addons', JSON.stringify(ok.map((x, i) => ({ key: `ad${i}`, url: x.transportUrl, manifest: x.manifest, at: Date.now(), on: true, catalogs: {}, from: 'link', kind: {}, health: {} }))));
  }, H);
  await p.reload(); await wait(A.ready); await p.waitForTimeout(2500);
  const open = async (id, name) => {
    await ev(async ({ app, id, name }) => {
      const it = { kind: 'movie', id, imdb: id, name, year: 2027, poster: '', genres: [] };
      if (app === 'tv') await (await import('/tv/js/shelves.js')).openItem(it); else await (await import(`/${app}/detail.js`)).openTitle(it);
    }, { app, id, name });
    await wait((s) => new RegExp('Play|Download|Resume|Check').test(document.querySelector(`${s} [data-act="play"]`)?.innerText || ''), 9000, A.page);
    await p.waitForTimeout(1500);
  };
  const button = () => text(`${A.page} [data-act="play"]`);
  const press = () => ev((s) => document.querySelector(`${s} [data-act="play"]`).click(), A.page);
  const back = async () => { if (app === 'desktop') await ev(async () => (await import('/desktop/player.js')).closePlayer()); else if (app === 'phone') await ev(async () => (await import('/phone/player.js')).closePlayer()); await p.waitForTimeout(400); };
  const msg = () => ev(() => document.querySelector('.pv-msg')?.innerText || '');

  // ---- both kinds of link ----
  await open('tt9000015', 'Harbour Lights');
  check('both: the button plays (never Download)', /^\s*Play/.test(await button()), await button());
  await shot('both');
  if (app === 'tv') {
    await ev(() => document.querySelector('[data-screen="detail"] [data-act="version"]').click()); await p.waitForTimeout(600);
    const rows = await ev(() => [...document.querySelectorAll('.menu.ad-copies .lr, .menu.ad-copies .ad-grp2')].map((r) => r.innerText.replace(/\s+/g, ' ')));
    const at = rows.findIndex((r) => /downloads to your debrid service/i.test(r));
    check('Copies: the downloads in their own section, last', at === 3 && /4K/.test(rows[at + 1]) && /downloads first/.test(rows[at + 1]), rows.join(' | '));
    check('Copies: Best is one that plays', /1080p.*Best/i.test(rows[1]), rows[1]);
    await shot('both-copies');
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    await press(); await p.waitForTimeout(600);
    const v = await ev(() => window.__lastVod?.[0]);
    check('Play hands over a 1080p, the download marked among the next copies', v && !v.download && /1080p/.test(v.label) && v.copies.some((c) => c.notReady && /downloads first/.test(c.facts)) && !v.copies[0].notReady, JSON.stringify(v?.copies));
  } else {
    await press();
    check('the clip that didn\'t say so: noticed, and the copy that plays starts', await wait(() => /episode\.mp4/.test((window.__stub ? [...window.__stub.inst.values()][0]?.url : document.querySelector('#ph-player video, video')?.src) || ''), 15000));
    await p.waitForTimeout(2500);
    const urls = await ev(() => (window.__stub ? window.__stub.log.filter((x) => x[0] === 'load').map((x) => x[2].split('/').pop()) : []));
    if (app === 'desktop') check('the 4K download was never opened', urls.join() === 'short.mp4,episode.mp4', urls.join());
    check('no card left over the picture', !(await msg()), await msg());
    await shot('both-playing');
    await back();
    const pr = await ev(async () => { const { S } = await import('/tv/js/state.js'); return Object.values(S.progress).map((x) => [x.item.id, Math.round(x.d)]); });
    check('progress only from the real copy', pr.length === 1 && pr[0][1] > 1000, JSON.stringify(pr));
    check('nothing waits in Downloading', await ev(async () => (await import('/tv/js/downloads.js')).waitingFor().length === 0));
  }
  // ---- only a download ----
  await open('tt9000016', 'Salt Road');
  check('only a download: the button says Download', /Download/.test(await button()), await button());
  check('and what it does', /debrid service first, then plays/.test(await text(A.page)));
  await shot('only');
  if (app === 'tv') {
    await press(); await p.waitForTimeout(600);
    check('the player is told it is a download', await ev(() => window.__lastVod?.[0]?.download === true));
    await ev(async () => { const D = await import('/tv/js/downloads.js'), key = window.__lastVod[0].copyKey; D.add({ id: 'tt9000016', kind: 'movie', imdb: 'tt9000016', name: 'Salt Road', poster: 'http://127.0.0.1:8899/img/p3.jpg', year: 2027, ep: null, key, named: true, source: 'Northlight' }); D.add({ id: 'tt9000020:1:3', kind: 'series', imdb: 'tt9000020', name: 'The Bear', poster: 'http://127.0.0.1:8899/img/p1.jpg', year: 2022, ep: { season: '1', ep: 3, name: 'Whiteout' }, key: 'y', named: false, source: 'Northlight' }); });
  } else {
    await press();
    check('the clip: a card says it is downloading', await wait(() => /Downloading to your debrid service/.test(document.querySelector('.pv-msg')?.innerText || ''), 10000), await msg());
    await shot('only-card');
    await back();
    check('it waits in Downloading, with no progress saved', await ev(async () => { const D = await import('/tv/js/downloads.js'), { S } = await import('/tv/js/state.js'); return D.waitingFor().length === 1 && !Object.values(S.progress).some((x) => x.item.id === 'tt9000016'); }));
  }
  await p.waitForTimeout(300);
  check('the button checks on it now', /Check the download/.test(await button()), await button());
  const list = async (n) => {
    if (app === 'tv') await ev(() => window.__tunerTest.go('saved')); else await ev(async (app) => { const u = await import(`/${app}/ui.js`); u.go(app === 'phone' ? 'lib' : 'saved', { seg: app === 'phone' ? 'saved' : 'downloading' }); }, app);
    await p.waitForTimeout(1500);
    if (app === 'tv') { await ev(() => document.querySelector('[data-tab-s="downloading"]').click()); await p.waitForTimeout(1200); }
    await shot(n);
    return ev(() => [...document.querySelectorAll('[data-dl],[data-di]')].map((x) => x.innerText.replace(/\s+/g, ' ')).join(' | '));
  };
  const l1 = await list('list');
  check('the Downloading list has it, still downloading', /Salt Road.*Still downloading/.test(l1), l1);
  await fetch(`${H}/_addons/ready`);
  await ev(async () => { const A = await import('/tv/js/addons.js'); A.forgetStreams('movie', 'tt9000016'); const n = Date.now; Date.now = () => n() + 16 * 60e3; });   // (16 minutes later)
  const l2 = await list('list-ready');
  check('later: Ready to play', /Salt Road.*Ready to play/.test(l2), l2);
  await open('tt9000016', 'Salt Road');
  check('and its button plays', /^\s*Play/.test(await button()), await button());
  if (app !== 'tv') {
    await press(); await p.waitForTimeout(4000);
    check('it plays', !(await msg()) && await ev(() => /episode\.mp4/.test((window.__stub ? [...window.__stub.inst.values()][0]?.url : document.querySelector('video')?.src) || '')), await msg());
    await back();
    check('and leaves the list', await ev(async () => (await import('/tv/js/downloads.js')).waitingFor().length === 0));
  }
  check('no page errors', !errs.length, errs.join(' | '));
  await p.context().close();
}
async function signIn(p, app, { ev, wait }) {
  if (app === 'tv') { await require('./tv/signin.js')({ p, key: async (k, n = 1, w = 120) => { for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(w); } } }); await p.waitForTimeout(1500); return; }
  await wait(() => document.querySelector('[data-act="noacct"]') || document.querySelector('#siServer'));
  await ev(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 })));   // (a fan of the Grizzlies: someone new has no team until they pick one)
  await ev(() => ['noacct', 'hubtv'].forEach((a) => document.querySelector(`[data-act="${a}"]`)?.click()));
  await wait(() => document.querySelector('#siServer'));
  await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo');
  await ev(() => document.querySelector('#siGo').click());
  await wait(() => window.__tunerTest.state().acc, 15000);
  await wait(() => document.querySelector('[data-act="done"]'), 8000);
  await ev(() => document.querySelector('[data-act="done"]')?.click());
}
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security', '--autoplay-policy=no-user-gesture-required'] });
  for (const a of only ? [only] : Object.keys(APPS)) await run(b, a).catch((e) => check(`${a}: the script ran`, false, e.message));
  await b.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
