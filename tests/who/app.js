// PW=<playwright> node tests/who/app.js desktop <outdir>: "Who is that?" in the app (tests/tv/serve.sh first). Wikidata,
// Commons and TVmaze are played by this file, and so is the face engine: a photo's or a face's colour stands for the
// person, so what is tested is the app's part (what is asked, the names, where they stand, the sheet, what is kept).
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const fs = require('fs');
const which = process.argv[2] || 'desktop', out = process.argv[3] || '/tmp/who', H = 'http://127.0.0.1:8899';
fs.mkdirSync(out, { recursive: true });
// people: one axis each in the 128 numbers, so nobody is like anybody else
const CAST = [['Q1', 'Ada Holm', 'Captain Reyes', 0], ['Q2', 'Bo Lind', 'The Doctor', 1], ['Q3', 'Cleo Marsh', 'Ines', 2], ['Q4', 'Dov Aster', '', null]];
const bind = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v).map(([k, v]) => [k, { value: v }]));
const wikidata = { results: { bindings: CAST.map(([q, name, role, n], i) => bind({ p: `http://www.wikidata.org/entity/${q}`, name, role, nm: `nm000000${i + 1}`, ord: String(i + 1), img: n == null ? '' : `http://commons.wikimedia.org/wiki/Special:FilePath/P${n}.jpg` })) } };
const TV = { cast: [{ person: { id: 1, name: 'Ada Holm', image: { original: 'https://static.tvmaze.com/P0.jpg' } }, character: { name: 'Carmen', image: null } }], guests: [{ person: { id: 2, name: 'Bo Lind', image: { original: 'https://static.tvmaze.com/P1.jpg' } }, character: { name: 'A surprise', image: null } }] };

(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security', '--autoplay-policy=no-user-gesture-required'], ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}) });
  const ctx = await b.newContext(which === 'phone' ? { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage(), errs = [], asked = [];
  let bad = 0, down = false;
  const ok = (n, v, more = '') => { console.log(v ? '  ok ' : 'FAIL ', n, more); if (!v) bad++; };
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const J = (r, o) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  // a photo is a plain JPEG whose red says whose it is (P0 -> 20, P1 -> 60 …)
  const { execFileSync } = require('child_process');
  const jpg = (red, w = 200, h = 260) => execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=c=0x${red.toString(16).padStart(2, '0')}4060:s=${w}x${h}`, '-frames:v', '1', '-f', 'mjpeg', '-']);
  const photos = [0, 1, 2].map((n) => jpg(20 + 40 * n));
  await ctx.route(/wikidata\.org|wikimedia\.org|tvmaze\.com/, (r) => {
    const u = r.request().url(); asked.push(u);
    if (down) return r.abort();
    const ph = /P(\d)\.jpg/.exec(u);
    if (ph && !/api\.php/.test(u)) return r.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: photos[+ph[1]] });
    if (/api\.php/.test(u)) return J(r, { query: { pages: { 1: { title: 'File:P0.jpg', imageinfo: [{ extmetadata: { Artist: { value: '<a href="#">Mia Fotograf</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] } } } });
    if (/sparql/.test(u)) return J(r, wikidata);
    if (/lookup\/shows/.test(u)) return J(r, { id: 7 });
    if (/shows\/7\/cast/.test(u)) return J(r, TV.cast);
    if (/episodebynumber/.test(u)) return J(r, { id: 70 });
    if (/guestcast/.test(u)) return J(r, TV.guests);
    return J(r, []);
  });
  if (which === 'desktop') await p.addInitScript({ path: path.join(__dirname, '../desktop/stub.js') });
  await p.addInitScript(() => {
    window.TUNER_TEST = 1;
    const vec = (n, k = 1) => { const v = new Float32Array(128); v[n] = k; v[100] = Math.sqrt(1 - k * k); return v; };
    window.__look = []; window.__scene = [];
    if (window.tuner) window.tuner.faces = {
      ready: async () => window.__noengine !== true,
      frame: async () => { window.__look.push('frame'); const c = new OffscreenCanvas(1920, 1080); c.getContext('2d').fillRect(0, 0, 1920, 1080); return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer()); },
      look: async (pic) => {
        if (pic.width > 1000) return window.__scene.map(([n, x, y, h, k]) => ({ x, y, w: h * 0.8, h, score: 0.9, vec: vec(n, k) }));
        window.__look.push('photo');
        return [{ x: 40, y: 40, w: 100, h: 130, score: 0.9, vec: vec(Math.round((pic.data[0] - 20) / 40)) }];
      },
    };
  });
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, ms = 8000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(120); } return false; };
  const shot = (n) => p.screenshot({ path: path.join(out, `${which}-${n}.png`) });
  const film = { id: 'tt9000001', kind: 'movie', name: 'The Long Night', _title: 'The Long Night' };
  const episode = { id: 'tt9000020:1:2', kind: 'episode', season: 1, ep: 2, name: 'Hands', seriesName: 'The Bear', imdbSeries: 'tt9000020' };
  const M = `${H}/addon-media/k/nl.mp4`;
  const start = async (it, session) => {
    await ev(async ([x, url]) => {
      const { ctx } = await import(new URL('tv/js/player.js', location.href).href);
      const r = await window.TUNER_NATIVE.player.play({ mode: 'vod', index: 0, entries: [{ id: `${x.kind}:${x.id}`, title: x.seriesName || x.name, sub: x.seriesName ? 'S1 · E2' : '2000', url }] });
      ctx.cur = { kind: 'vod', items: [x], index: 0, session: r.session };
    }, [it, M]);
    await p.waitForTimeout(1200);
    void session;
  };
  await p.goto(`http://127.0.0.1:8777/${which}.html`);
  await wait(() => window.TUNER_NATIVE && window.__tunerTest, 15000);
  const tags = () => ev(() => [...document.querySelectorAll('.who-tag')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText.replace(/\s+/g, ' ').trim(), x: r.left + r.width / 2, y: r.top, maybe: e.classList.contains('maybe') }; }));
  const pause = (on) => ev((x) => window.tuner.mpv.set([...window.__stub.inst.keys()][0], 'pause', x), on);

  if (which === 'desktop') {
    await start(film);
    await ev(() => { const id = [...window.__stub.inst.keys()][0]; for (const [name, value] of [['width', 1920], ['height', 800]]) window.__stub.event(id, { type: 'prop', name, value }); });
    ok('nothing is asked while it plays', !asked.length, asked.join(' '));
    // Ada sure at the left, Bo doubtful at the right, a stranger between them
    await ev(() => { window.__scene = [[0, 300, 300, 220, 0.8], [1, 1300, 320, 200, 0.36], [50, 800, 300, 200, 1]]; });
    await pause(true);
    ok('both get their names', await wait(() => document.querySelectorAll('.who-tag').length === 2), JSON.stringify(await tags()));
    let l = await tags();
    ok('the sure one plainly, with the part', l[0]?.t === 'Ada Holm Captain Reyes' && !l[0].maybe, l[0]?.t);
    ok('the doubtful one says possibly', /^Possibly Bo Lind/.test(l[1]?.t || '') && l[1].maybe, l[1]?.t);
    ok('each by its own face', l[0].x < 500 && l[1].x > 1000, JSON.stringify(l.map((x) => Math.round(x.x))));
    ok('TMDB is never asked', !asked.some((u) => /themoviedb|tmdb\.org/.test(new URL(u).host)));
    ok('only the title\'s id is sent', asked.filter((u) => /sparql/.test(u)).every((u) => decodeURIComponent(u).includes('"tt9000001"') && !/Long.?Night/.test(u)));
    await shot('paused');
    await p.click('[data-act="who"]');
    ok('the sheet: who is in the picture first', await wait(() => /In this picture[\s\S]*Ada Holm[\s\S]*Bo Lind[\s\S]*Cast[\s\S]*Cleo Marsh[\s\S]*Dov Aster/.test(document.querySelector('.sheet .body')?.innerText || '')));
    ok('the photographer is credited', await wait(() => /Photo: Mia Fotograf, CC BY-SA 4\.0/.test(document.querySelector('.sheet .body')?.innerText || '')));
    await shot('sheet');
    await p.keyboard.press('Escape');
    await ev(() => { window.__scene = [[2, 900, 300, 200, 0.7]]; });
    await p.keyboard.press('ArrowRight');
    ok('a seek while paused looks again', await wait(() => /Cleo Marsh/.test(document.querySelector('.who-tag')?.innerText || '') && document.querySelectorAll('.who-tag').length === 1));
    const photosRead = await ev(() => window.__look.filter((x) => x === 'photo').length), n = asked.length;
    ok('each photo was read once', photosRead === 3, String(photosRead));
    await pause(false); await p.waitForTimeout(400);
    ok('Play takes the names away', !(await tags()).length);
    await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(500);
    await p.reload(); await wait(() => window.TUNER_NATIVE && window.__tunerTest, 15000);
    await start(film);
    await ev(() => { const id = [...window.__stub.inst.keys()][0]; for (const [name, value] of [['width', 1920], ['height', 1080]]) window.__stub.event(id, { type: 'prop', name, value }); window.__scene = [[0, 300, 300, 220, 0.8]]; });
    await pause(true);
    ok('after a restart it is known at once', await wait(() => document.querySelectorAll('.who-tag').length === 1) && asked.length === n && !(await ev(() => window.__look.includes('photo'))), `${asked.length - n} more asked`);
    // two faces side by side: the names don't cover each other, and a face low in the picture keeps clear of the buttons
    await ev(() => { window.__scene = [[0, 700, 700, 160, 0.8], [1, 860, 700, 160, 0.8], [2, 780, 100, 160, 0.8]]; });
    await p.keyboard.press('ArrowRight');
    await wait(() => document.querySelectorAll('.who-tag').length === 3);
    const clash = await ev(() => { const r = [...document.querySelectorAll('.who-tag')].map((e) => e.getBoundingClientRect()), b = document.querySelector('.pv-btns').getBoundingClientRect(); const hit = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom; return { each: r.some((a, i) => r.some((c, j) => i < j && hit(a, c))), btn: r.some((a) => hit(a, b)) }; });
    ok('close faces: names apart from each other and the buttons', !clash.each && !clash.btn, JSON.stringify(clash));
    await shot('close');
    await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(500);
    // an episode: TVmaze, and its guests only when asked for
    await start(episode);
    await ev(() => { const id = [...window.__stub.inst.keys()][0]; for (const [name, value] of [['width', 1920], ['height', 1080]]) window.__stub.event(id, { type: 'prop', name, value }); window.__scene = [[1, 900, 300, 200, 0.8]]; });
    await pause(true);
    ok('an episode\'s guest gets a name', await wait(() => /Bo Lind/.test(document.querySelector('.who-tag')?.innerText || '')));
    await ev(() => { window.__scene = [[0, 900, 300, 200, 0.8]]; });
    await p.keyboard.press('ArrowRight'); await wait(() => /Ada Holm/.test(document.querySelector('.who-tag')?.innerText || ''));
    await p.keyboard.press('w');
    ok('the sheet doesn\'t give the guests away', await wait(() => /Show this episode's guests/.test(document.querySelector('.sheet .body')?.innerText || '')) && !(await ev(() => /Bo Lind|surprise/.test(document.querySelector('.sheet .body').innerText))));
    await p.click('[data-act="guests"]');
    ok('they come when asked for', await wait(() => /Bo Lind/.test(document.querySelector('.sheet .body')?.innerText || '')));
    await p.keyboard.press('Escape');
    await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(500);
    // nobody can be asked
    down = true;
    await start({ ...film, id: 'tt9000002' });
    await ev(() => { const id = [...window.__stub.inst.keys()][0]; for (const [name, value] of [['width', 1920], ['height', 1080]]) window.__stub.event(id, { type: 'prop', name, value }); });
    await pause(true); await p.waitForTimeout(800);
    await p.keyboard.press('w');
    ok('offline: it says so', await wait(() => /could not be reached/.test(document.querySelector('.sheet .body')?.innerText || ''), 12000));
    await p.keyboard.press('Escape');
    down = false;
    await p.keyboard.press('w');
    ok('and gets it the next time', await wait(() => /Ada Holm/.test(document.querySelector('.sheet .body')?.innerText || ''), 12000));
    await p.keyboard.press('Escape');
    await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(300);
    // turned off
    await ev(async () => { const s = await import(new URL('tv/js/state.js', location.href).href); s.saveSettings({ whoOnPause: false }); window.__look = []; });
    await start(film); await pause(true); await p.waitForTimeout(1200);
    ok('off: a pause looks at nothing', !(await ev(() => window.__look.length)));
  }
  ok('no errors in the page', !errs.length, errs.join(' | '));
  await b.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
