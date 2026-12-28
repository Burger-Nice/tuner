// PW=<playwright> node tests/who/app.js desktop|phone|tv <outdir>: "Who is that?" in the app (tests/tv/serve.sh first). Wikidata,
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
const TV = { cast: [{ person: { id: 1, name: 'Ada Holm', image: { original: 'https://static.tvmaze.com/P0.jpg' } }, character: { name: 'Carmen', image: null } }], guests: [{ person: { id: 2, name: 'Bo Lind', image: { original: 'https://static.tvmaze.com/P1.jpg' } }, character: { name: 'A surprise', image: null } }], often: [{ person: { id: 3, name: 'Cleo Marsh', image: { original: 'https://static.tvmaze.com/P2.jpg' } }, character: { name: 'Ines', image: null } }] };

(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security', '--autoplay-policy=no-user-gesture-required'], ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}) });
  const ctx = await b.newContext(which === 'phone' ? { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : which === 'tv' ? { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 } : { viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage(), errs = [], asked = [];
  let bad = 0, down = false;
  const ok = (n, v, more = '') => { console.log(v ? '  ok ' : 'FAIL ', n, more); if (!v) bad++; };
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const J = (r, o) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  // a photo is a plain JPEG whose red says whose it is (P0 -> 20, P1 -> 60 …)
  const { execFileSync } = require('child_process');
  const jpg = (red, w = 200, h = 260) => execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=c=0x${red.toString(16).padStart(2, '0')}4060:s=${w}x${h}`, '-frames:v', '1', '-f', 'mjpeg', '-']);
  const photos = [0, 1, 2].map((n) => jpg(20 + 40 * n));
  await ctx.route(/wikidata\.org|wikipedia\.org|wikimedia\.org|tvmaze\.com/, (r) => {
    const u = r.request().url(); asked.push(u);
    if (down) return r.abort();
    const ph = /P(\d)\.jpg/.exec(u);
    if (ph && !/api\.php/.test(u)) return r.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: photos[+ph[1]] });
    if (/api\.php/.test(u)) return J(r, { query: { pages: { 1: { title: 'File:P0.jpg', imageinfo: [{ extmetadata: { Artist: { value: '<a href="#">Mia Fotograf</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] } } } });
    if (/sparql/.test(u)) return J(r, wikidata);
    if (/lookup\/shows/.test(u)) return J(r, { id: 7 });
    if (/shows\/7\/cast/.test(u)) return J(r, TV.cast);
    if (/episodebynumber/.test(u)) return J(r, { id: 70 });
    if (/shows\/7\/seasons/.test(u)) return J(r, [{ id: 9, number: 1 }]);
    if (/seasons\/9\/episodes/.test(u)) return J(r, [1, 2, 3].map((n) => ({ number: n, _embedded: { guestcast: n === 2 ? TV.guests : TV.often } })));   // (Cleo is in the others, and not listed in this one)
    if (/guestcast/.test(u)) return J(r, TV.guests);
    return J(r, []);
  });
  if (which === 'phone') await p.addInitScript(() => { window.__castHere = true; });   // (not in the iPhone app yet)
  if (which === 'desktop') await p.addInitScript({ path: path.join(__dirname, '../desktop/stub.js') });
  if (which === 'tv') await p.addInitScript(() => {
    const subs = [], cmds = window.__cmds = [];
    let at = 0; window.__most = 0;
    window.__b64 = (n, k = 1) => { const v = new Float32Array(128); v[n] = k; v[100] = Math.sqrt(1 - k * k); return btoa(String.fromCharCode(...new Uint8Array(v.buffer))); };
    let session = 0;
    window.__native = (e) => subs.forEach((f) => f({ session, ...e }));
    const later = (n, id) => { window.__most = Math.max(window.__most, ++at); setTimeout(() => { at--; window.__native({ type: 'who-photo', id, faces: [{ box: [0.2, 0.2, 0.5, 0.5], h: 130, vec: window.__b64(n) }] }); }, 60); };
    window.TUNER_NATIVE = {
      platform: 'android', ready: Promise.resolve({}), info: () => ({ version: '0', code: 1, tv: true, who: true }), version: async () => '0',
      updates: { status: () => ({ state: 'idle' }), check() {}, install() {}, onStatus() {} },
      player: {
        play: async (o) => { window.__play = o; return { ok: true, session: 5 }; }, stop() { window.__stops = (window.__stops || 0) + 1; window.__native({ type: 'exit', index: 0, t: 5, d: 5400 }); },
        command: ([what, arg]) => { if (what === 'who') { const m = JSON.parse(arg); cmds.push(m); if (m.do === 'photo') later(+/P(\d)/.exec(m.url)[1], m.id); } return Promise.resolve(); },
        onEvent: (f) => { subs.push((e) => { import(new URL('tv/js/player.js', location.href).href).then(({ ctx }) => f({ ...e, session: ctx.cur?.session ?? e.session })); }); return { remove() {} }; },
      },
      onBack() {}, onResume() {}, exit() {},
    };
  });
  await p.addInitScript(() => {
    window.TUNER_TEST = 1;
    const vec = (n, k = 1) => { const v = new Float32Array(128); v[n] = k; v[100] = Math.sqrt(1 - k * k); return v; };
    window.__look = []; window.__scene = [];
    if (window.tuner) window.tuner.faces = {
      ready: async () => window.__noengine !== true,
      frame: async () => { window.__look.push('frame'); const c = new OffscreenCanvas(1920, 1080), g = c.getContext('2d'); g.fillStyle = '#26303c'; g.fillRect(0, 0, 1920, 1080); for (const [, x, y, h] of window.__scene) { const w = h * 0.8, m = x + w / 2; g.fillStyle = '#5b4a6b'; g.beginPath(); g.ellipse(m, y + h * 1.7, w, h * 0.75, 0, 0, 7); g.fill(); g.fillStyle = '#c99b7c'; g.beginPath(); g.ellipse(m, y + h / 2, w / 2, h / 2, 0, 0, 7); g.fill(); g.fillStyle = '#2a1d18'; g.beginPath(); g.ellipse(m, y + h * 0.16, w * 0.52, h * 0.25, 0, 0, 7); g.fill(); } return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer()); },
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
  film.url = M;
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
  await wait((w) => window.TUNER_NATIVE && (window.__tunerTest || w === 'phone'), 15000, which);
  const tags = () => ev(() => [...document.querySelectorAll('.who-tag')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText.replace(/\s+/g, ' ').trim(), x: r.left + r.width / 2, y: r.top, maybe: e.classList.contains('maybe') }; }));
  const pause = (on) => ev((x) => window.tuner.mpv.set([...window.__stub.inst.keys()][0], 'pause', x), on);

  if (which === 'desktop') {
    await start(film);
    await ev(() => { const id = [...window.__stub.inst.keys()][0]; for (const [name, value] of [['width', 1920], ['height', 800]]) window.__stub.event(id, { type: 'prop', name, value }); });
    ok('nothing is asked while it plays', !asked.length, asked.join(' '));
    // Ada sure at the left, Bo doubtful at the right, a stranger between them
    await ev(() => { window.__scene = [[0, 300, 300, 220, 0.8], [1, 1300, 320, 200, 0.4], [50, 800, 300, 200, 1]]; });
    await pause(true);
    ok('both get their names', await wait(() => document.querySelectorAll('.who-tag').length === 2), JSON.stringify(await tags()));
    let l = await tags();
    ok('the sure one by name, and not who they play', l[0]?.t === 'Ada Holm' && !l[0].maybe, l[0]?.t);
    ok('the doubtful one is not named by itself', l[1]?.t === 'Show a guess' && l[1].maybe, l[1]?.t);
    ok('each by its own face', l[0].x < 500 && l[1].x > 1000, JSON.stringify(l.map((x) => Math.round(x.x))));
    ok('TMDB is never asked', !asked.some((u) => /themoviedb|tmdb\.org/.test(new URL(u).host)));
    ok('only the title\'s id is sent', asked.filter((u) => /sparql/.test(u)).every((u) => decodeURIComponent(u).includes('"tt9000001"') && !/Long.?Night/.test(u)));
    await shot('paused');
    await p.click('[data-act="who"]');
    const says = () => ev(() => document.querySelector('.sheet .body')?.innerText || '');
    ok('the sheet: only who is in the picture', await wait(() => /In this picture[\s\S]*Ada Holm[\s\S]*Not sure who this is[\s\S]*Show full cast/.test(document.querySelector('.sheet .body')?.innerText || '')) && !/Bo Lind|Cleo|Dov|Captain|Doctor|Ines/.test(await ev(() => document.querySelector('.sheet').innerHTML)), await says());
    ok('the face it asks about is the picture\'s own', await wait(() => /^data:image/.test(document.querySelector('.who-row.hid .shot')?.src || '')));
    await p.waitForTimeout(400); await shot('sheet-first');
    ok('a face without a name is marked beside the list', (await ev(() => document.querySelectorAll('.who-q').length)) === 1);
    await p.click('.who-try [data-act="t10"]');
    ok('another moment nearby is offered, and the way back', await wait(() => /^Return to 0:0/.test(document.querySelector('[data-act="tback"]')?.innerText || '') && document.querySelectorAll('.who-tag').length === 2), await says());
    await p.waitForTimeout(400); await shot('sheet-moved');
    await p.click('[data-act="tback"]');
    ok('back where it was paused', await wait(() => !document.querySelector('[data-act="tback"]') && document.querySelectorAll('.who-tag').length === 2));
    await p.click('.who-on .who-part');
    ok('Show character: that one\'s only', await wait(() => /Captain Reyes/.test(document.querySelector('.sheet .body').innerText)) && !/Doctor|Ines/.test(await says()));
    ok('and by the name in the picture', (await tags()).some((t) => /Ada Holm Captain Reyes/.test(t.t)), JSON.stringify(await tags()));
    await p.click('.who-row.hid .who-cover');
    ok('Show a guess: possibly', await wait(() => /Possibly Bo Lind/.test(document.querySelector('.who-on').innerText)) && !/Doctor/.test(await says()) && (await tags()).some((t) => t.t === 'Possibly Bo Lind'));
    await p.click('[data-act="fullcast"]');
    ok('the full cast when asked for, without their parts', await wait(() => /Rest of the cast[\s\S]*Cleo Marsh[\s\S]*Dov Aster/.test(document.querySelector('.sheet .body').innerText)) && !/Ines/.test(await says()), await says());
    ok('the photographer is credited', await wait(() => { if (!document.querySelector('.who-cr')) document.querySelector('.sheet [data-act="credits"]')?.click(); return /Mia Fotograf, CC BY-SA 4\.0\s+Photo of Ada Holm/.test(document.querySelector('.sheet .body')?.innerText || ''); }));
    ok('a face\'s photo is cropped to it', await wait(() => /px/.test(document.querySelector('.who-ph img[data-face]')?.style.width || '')));
    ok('the names stay clear of the sheet', (await tags()).every((t) => t.x < p.viewportSize().width - 440));
    await shot('sheet');
    await p.keyboard.press('Escape');
    ok('and are all there without it', await wait(() => document.querySelectorAll('.who-tag').length === 2));
    // the key that opens a menu closes it, whatever opened it, and two are never on top of each other
    const sheets = () => ev(() => document.querySelectorAll('#floats .fl').length), W = async (k) => { await p.keyboard.press(k); await p.waitForTimeout(150); return sheets(); };
    ok('W opens the cast, W again closes it', (await W('w')) === 1 && (await W('w')) === 0 && !(await ev(() => document.body.classList.contains('who-side'))));
    await p.click('[data-act="who"]'); await p.waitForTimeout(150);
    ok('W closes it after a click opened it', (await sheets()) === 1 && (await W('w')) === 0);
    ok('another menu takes its place', (await W('w')) === 1 && (await W('a')) === 1 && !(await ev(() => document.querySelector('.who-x'))) && (await W('o')) === 1 && (await W('o')) === 0);
    await W('w'); await p.keyboard.press('Space');
    ok('playing on closes it', await wait(() => !document.querySelector('#floats .fl') && !document.body.classList.contains('who-side')));
    await p.keyboard.press('Space'); await wait(() => document.querySelectorAll('.who-tag').length === 2);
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
    ok('no name is cut', await ev(() => [...document.querySelectorAll('.who-tag b')].every((b) => b.scrollWidth <= b.clientWidth)));
    await shot('close');
    // four in a row, their names wider than the room between them: no name on anybody else's face
    await ev(() => { window.__scene = [0, 1, 2, 6].map((n, i) => [n, 500 + i * 230, 390 + (i % 2) * 32, 205, 0.8]); });
    await p.keyboard.press('ArrowRight');
    await wait(() => document.querySelectorAll('.who-tag').length >= 3);
    const over = await ev(async () => { const W = await import('/desktop/who.js'); const l = document.querySelector('.pv-stage').getBoundingClientRect(), k = Math.min(l.width / 1920, l.height / 1080), x0 = l.x + (l.width - 1920 * k) / 2, y0 = l.y + (l.height - 1080 * k) / 2; const f = window.__scene.map(([, x, y, h]) => ({ l: x0 + x * k, t: y0 + y * k, r: x0 + (x + h * 0.8) * k, b: y0 + (y + h) * k })); const t = [...document.querySelectorAll('.who-tag')].map((e) => e.getBoundingClientRect()); return { names: W.state().names.length, shown: t.length, hits: t.filter((a) => f.some((c) => a.left < c.r - 1 && c.l < a.right - 1 && a.top < c.b - 1 && c.t < a.bottom - 1)).length }; });
    ok('four in a row: no name on a face', over.shown >= 3 && !over.hits, JSON.stringify(over));
    await shot('four');
    await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(500);
    // an episode: TVmaze, and its guests only when asked for
    await start(episode);
    await ev(() => { const id = [...window.__stub.inst.keys()][0]; for (const [name, value] of [['width', 1920], ['height', 1080]]) window.__stub.event(id, { type: 'prop', name, value }); window.__scene = [[1, 900, 300, 200, 0.8]]; });
    await pause(true);
    ok('an episode\'s guest gets a name', await wait(() => /Bo Lind/.test(document.querySelector('.who-tag')?.innerText || '')));
    await ev(() => { window.__scene = [[0, 900, 300, 200, 0.8]]; });
    await p.keyboard.press('ArrowRight'); await wait(() => /Ada Holm/.test(document.querySelector('.who-tag')?.innerText || ''));
    await p.keyboard.press('w');
    ok('the sheet doesn\'t give the guests away', await wait(() => { document.querySelector('.sheet [data-act="fullcast"]')?.click(); return /Show this episode's guests/.test(document.querySelector('.sheet .body')?.innerText || ''); }) && !(await ev(() => /Bo Lind|surprise/.test(document.querySelector('.sheet .body').innerText))));
    await p.click('[data-act="guests"]');
    ok('they come when asked for', await wait(() => /Bo Lind/.test(document.querySelector('.sheet .body')?.innerText || '')));
    ok('somebody the site lists only in other episodes isn\'t among them', !/Cleo/.test(await ev(() => document.querySelector('.sheet .body').innerText)));
    await p.keyboard.press('Escape');
    await ev(() => { window.__scene = [[2, 900, 300, 200, 0.8]]; });
    await p.keyboard.press('ArrowRight');
    ok('but their face gets its name', await wait(() => /Cleo Marsh/.test(document.querySelector('.who-tag')?.innerText || '')));
    await p.keyboard.press('Escape');
    await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(500);
    // a name opens the person's page
    await start(film);
    await ev(() => { const id = [...window.__stub.inst.keys()][0]; for (const [name, value] of [['width', 1920], ['height', 1080]]) window.__stub.event(id, { type: 'prop', name, value }); window.__scene = [[0, 900, 300, 200, 0.8]]; });
    await pause(true); await wait(() => document.querySelectorAll('.who-tag').length === 1);
    await p.click('.who-tag');
    ok('a name opens the person\'s page', await wait(() => /Ada Holm/.test([...document.querySelectorAll('.pn-h h1')].find((e) => e.offsetParent)?.innerText || '')));
    await shot('person');
    ok('and doesn\'t say who they play', !(await ev(() => /Captain Reyes/.test(document.body.innerText))));
    ok('it offers the way back to the film', await ev(() => /Back to The Long Night/.test([...document.querySelectorAll('.pn-film')].find((e) => e.offsetParent)?.innerText || '')));
    await p.keyboard.press('Escape');
    ok('Back opens the film again', await wait(async () => { const { ctx } = await import(new URL('tv/js/player.js', location.href).href); return ctx.cur?.items?.[0]?.id === 'tt9000001' && window.__stub.inst.size === 1 && !document.querySelector('.pn-film')?.offsetParent; }));
    await ev(() => { const id = [...window.__stub.inst.keys()][0]; for (const [name, value] of [['width', 1920], ['height', 1080]]) window.__stub.event(id, { type: 'prop', name, value }); });
    ok('paused where it was, with the names', await wait(() => /Ada Holm/.test(document.querySelector('.who-tag')?.innerText || '') && [...window.__stub.inst.values()][0].pause));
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
    ok('and gets it the next time', await wait(() => { document.querySelector('.sheet [data-act="fullcast"]')?.click(); return /Ada Holm/.test(document.querySelector('.sheet .body')?.innerText || ''); }, 12000));
    await p.keyboard.press('Escape');
    await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(300);
    // turned off
    await ev(async () => { const s = await import(new URL('tv/js/state.js', location.href).href); s.saveSettings({ whoOnPause: false }); window.__look = []; });
    await start(film); await pause(true); await p.waitForTimeout(1200);
    ok('off: a pause looks at nothing', !(await ev(() => window.__look.length)));
  }
  if (which === 'phone') {
    const text = () => ev(() => document.querySelector('.sheet .body')?.innerText || '');
    await start(film);
    const open = async () => { await ev(async () => { document.querySelector('#ph-player [data-act="options"]')?.click(); }); await p.waitForTimeout(400); await p.locator('.sheet').getByText('Who is in it').first().tap(); };
    await ev(() => document.querySelector('#ph-player video')?.pause()); await p.waitForTimeout(400);
    ok('paused: the cast only once asked for', !(await ev(() => document.querySelector('#ph-player .pv-cast'))));
    await open();
    ok('the cast, from the player\'s options: under the player, all of it', await wait(() => /Ada Holm\s+Character[\s\S]*Dov Aster/.test(document.querySelector('#ph-player .pv-cast')?.innerText || '') && document.querySelector('#ph-player .pv-cast').getBoundingClientRect().bottom <= innerHeight && !document.querySelector('.who-row')), await text());
    ok('the photographer is credited', await wait(() => { if (!document.querySelector('.who-cr')) document.querySelector('.pv-cast [data-act="credits"]')?.click(); return /Mia Fotograf, CC BY-SA 4\.0\s+Photo of Ada Holm/.test(document.querySelector('.pv-cast')?.innerText || ''); }));
    ok('photos show', await wait(() => [...document.querySelectorAll('.pv-cast .ph img')].filter((i) => i.complete && i.naturalWidth).length === 3));
    await shot('sheet');
    ok('paused: the cast under the buttons', await wait(() => document.querySelectorAll('#ph-player .pv-cast .pp').length === 4), String(await ev(() => document.querySelectorAll('#ph-player .pv-cast .pp').length)));
    await shot('paused');
    const was = p.viewportSize();
    await p.setViewportSize({ width: was.height, height: was.width }); await wait(() => !!document.querySelector('#ph-player .pv-act[data-act="cast"]')); await ev(() => document.querySelector('#ph-player .pv-act[data-act="cast"]').click()); await wait(() => !!document.querySelector('.who-row'));
    await p.locator('.who-part').first().tap();
    ok('who they play, when asked', await wait(() => /Captain Reyes/.test(document.querySelector('.sheet').innerText)) && !/Doctor/.test(await text()));
    await shot('part');
    await p.locator('.who-row .who-cover').first().tap();
    ok('a name opens the person\'s page', await wait(() => /Ada Holm/.test([...document.querySelectorAll('.pn-h h1')].find((e) => e.offsetParent)?.innerText || '')) && !(await ev(() => !document.getElementById('ph-player').hidden)));
    await shot('person');
    await ev(() => [...document.querySelectorAll('.pn-film')].find((e) => e.offsetParent)?.click());
    ok('Back plays the film on', await wait(async () => { const { ctx } = await import(new URL('tv/js/player.js', location.href).href); return ctx.cur?.items?.[0]?.id === 'tt9000001' && !document.getElementById('ph-player').hidden; }));
    await p.setViewportSize(was);
    // the round photos: a drawn face far away in a tall photo is found, a plain picture has none
    const found = await ev(async () => {
      const svg = async (x) => { const i = new Image(), c = Object.assign(document.createElement('canvas'), { width: 400, height: 700 }); i.src = draw(x); await i.decode(); c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL(); };   // (a photo has pixels)
      const draw = (x) => `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="700"><rect width="400" height="700" fill="#785a6e"/>${x}</svg>`)}`;
      const face = '<rect x="150" y="190" width="100" height="480" rx="30" fill="#345"/><g transform="translate(200 110) scale(.35)"><path d="M-120 260 Q-110 130 0 130 Q110 130 120 260 Z" fill="hsl(235 25% 30%)"/><rect x="-26" y="70" width="52" height="80" fill="#e8b996"/><ellipse rx="72" ry="92" fill="#e8b996"/><path d="M-78 -10 Q-80 -110 0 -110 Q80 -110 78 -10 Q50 -60 0 -62 Q-50 -60 -78 -10 Z" fill="#2b1d16"/><circle cx="-26" cy="-4" r="7" fill="#222"/><circle cx="26" cy="-4" r="7" fill="#222"/><path d="M-20 44 Q0 56 20 44" stroke="#733" stroke-width="5" fill="none"/></g>';
      const at = (p) => new URL(p, location.href).href, F = await import(at('phone/facefind.js')), W = await import(at('tv/js/who/who.js')), l = [await svg(face), await svg('')], told = [];
      await F.findFaces(l.map((u) => ({ photos: [u] })), (u) => told.push(l.indexOf(u)));
      return { a: W.photoFace(l[0]), b: W.photoFace(l[1]), told };
    });
    ok('a small face in a tall photo is found, and none in a plain one', found.a && Math.abs(found.a[0] + found.a[2] / 2 - 0.5) < 0.05 && Math.abs(found.a[1] + found.a[3] / 2 - 0.16) < 0.05 && !found.b && found.told.join() === '0', JSON.stringify(found));
    ok('nothing looks at the picture', !(await ev(() => window.__look.length)));
    ok('TMDB is never asked', !asked.some((u) => /themoviedb|tmdb\.org/.test(new URL(u).host)));
  }
  if (which === 'tv') {   // (the native side is played here: what it is told, and what it would answer)
    const said = (what) => ev((w) => window.__cmds.filter((c) => c.do === w), what);
    const scene = (look, l) => ev(([k, x]) => window.__native({ type: 'who-faces', look: k, faces: x.map(([n, left, near]) => ({ box: [left, 0.3, 0.1, 0.2], h: 216, vec: window.__b64(n, near) })) }), [look, l]);
    await ev(async (it) => { const { ctx } = await import(new URL('tv/js/player.js', location.href).href); ctx.cur = { kind: 'vod', items: [it], index: 0, session: 5 }; }, film);
    await ev(() => window.__native({ type: 'track', kind: 'vod', index: 0, t: 0, d: 5400 }));
    ok('the player is told to look at pauses', await wait(() => window.__cmds.some((c) => c.do === 'auto' && c.on === true)));
    ok('nothing is asked while it plays', !asked.length, asked.join(' '));
    await scene(31, [[1, 0.7, 0.4], [0, 0.1, 0.8], [50, 0.4, 1]]);
    ok('the names go back to that pause', await wait(() => { const c = window.__cmds.filter((x) => x.do === 'names').pop(); return c?.look === 31 && c.list.length === 2; }), JSON.stringify(await said('names')));
    const l = (await said('names')).pop().list;
    ok('sure and possibly, with the parts, where the faces are', l[0].name === 'Ada Holm' && l[0].sure && l[0].role === 'Captain Reyes' && Math.abs(l[0].box[0] - 0.1) < 1e-6 && l[1].name === 'Bo Lind' && !l[1].sure, JSON.stringify(l));
    ok('the photos one at a time', (await ev(() => window.__most)) === 1 && (await said('photo')).length === 3, JSON.stringify(await ev(() => window.__most)));
    await scene(32, [[2, 0.5, 0.7]]);
    ok('the next pause needs no photo again', await wait(() => window.__cmds.filter((x) => x.do === 'names').pop()?.list[0]?.name === 'Cleo Marsh') && (await said('photo')).length === 3);
    await ev(() => window.__native({ type: 'who-faces', look: 33, trouble: 'refused 1' }));
    await ev(() => window.__native({ type: 'need', what: 'cast' }));
    ok('the cast for the panel', await wait(() => window.__cmds.filter((x) => x.do === 'cast').pop()?.people?.length === 4), JSON.stringify(await said('cast')));
    ok('and the photographers', await wait(() => /Mia Fotograf, CC BY-SA 4\.0/.test(window.__cmds.filter((x) => x.do === 'cast').pop()?.people?.[0]?.by || '')));
    ok('with where it is from', /Wikidata.*Commons/.test((await said('cast')).pop().credit));
    await ev(() => window.__native({ type: 'who-person', key: 'Q1' }));
    ok('someone in the panel: the player closes, then their page', await wait(() => window.__stops === 1 && /Ada Holm/.test(document.querySelector('.s-person, [data-screen="person"], #person')?.innerText || document.body.innerText)));
    await shot('person');
    for (let i = 0; i < 8 && !(await ev(() => window.__play)); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(700); }   // (the first key ends the start-up's picture)
    ok('Back opens the film where it was left, paused', await wait(() => window.__play?.entries?.[0]?.id === 'movie:tt9000001' && window.__play.entries[0].startAt === 5 && window.__play.entries[0].held && window.__play.entries[0].who === 'Q1'), JSON.stringify(await ev(() => window.__play?.entries?.[0] || null)));
    // the photos are read ahead, once, after a minute and a half
    await ev(async (it) => { const { ctx } = await import(new URL('tv/js/player.js', location.href).href); ctx.cur = { kind: 'vod', items: [it], index: 0, session: 6 }; window.__cmds.length = 0; }, episode);
    await ev(() => { for (let t = 0; t <= 60; t += 10) window.__native({ type: 'progress', index: 0, t, d: 1500 }); window.__native({ type: 'progress', index: 0, t: 900, d: 1500 }); });
    await p.waitForTimeout(300);
    ok('a minute in, and a jump ahead: nothing yet', !(await said('photo')).length);
    await ev(() => { for (let t = 910; t <= 930; t += 10) window.__native({ type: 'progress', index: 0, t, d: 1500 }); });
    ok('then the photos, and the engine is let go', await wait(() => window.__cmds.some((c) => c.do === 'photo') && window.__cmds.some((c) => c.do === 'rest')), JSON.stringify(await ev(() => window.__cmds)));
    await ev(() => window.__native({ type: 'need', what: 'cast' }));
    ok('a guest is marked as one', await wait(() => window.__cmds.filter((x) => x.do === 'cast').pop()?.people?.find((x) => x.name === 'Bo Lind')?.guest === true));
    ok('TMDB is never asked', !asked.some((u) => /themoviedb|tmdb\.org/.test(new URL(u).host)));
    await ev(async () => { const s = await import(new URL('tv/js/state.js', location.href).href); s.saveSettings({ whoOnPause: false }); window.__cmds.length = 0; window.__native({ type: 'track', kind: 'vod', index: 0, t: 0, d: 1500 }); window.__native({ type: 'progress', index: 0, t: 400, d: 1500 }); });
    ok('turned off: the player is told', await wait(() => window.__cmds.some((c) => c.do === 'auto' && c.on === false)) && !(await said('photo')).length);
  }
  ok('no errors in the page', !errs.length, errs.join(' | '));
  await b.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
