// PW=<playwright> node tests/players.js desktop|phone <outdir>: the Windows and iPhone players do what the TV's does by
// itself (tests/tv/serve.sh first). Plays are given to the player directly, as player.js gives them, and the answers the
// TV's code would send (another copy, the next episode) come from here. Windows' mpv is tests/desktop/stub.js.
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const fs = require('fs');
const which = process.argv[2] || 'desktop', out = process.argv[3] || '/tmp/players', H = 'http://127.0.0.1:8899';
const M = (n) => `${H}/addon-media/k/${n}.mp4`;
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security', '--autoplay-policy=no-user-gesture-required'], ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}) });
  const ctx = await b.newContext(which === 'phone' ? { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage(), errs = [];
  let bad = 0;
  const ok = (n, v, more = '') => { console.log(v ? '  ok ' : 'FAIL ', n, more); if (!v) bad++; };
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  if (which === 'desktop') {
    await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
    await p.addInitScript(() => { window.__ls = []; const o = window.tuner.mpv.onEvent; window.tuner.mpv.onEvent = (f) => { window.__ls.push(f); return o(f); }; });
  }
  await p.addInitScript(() => { window.TUNER_TEST = 1; });
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, ms = 10000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };
  const st = () => ev((w) => (w === 'phone' ? window.__phonePlayer.state() : window.__tunerTest.state().player), which);
  const until = async (f, ms = 10000) => { const t = Date.now(); let s; while (Date.now() - t < ms) { s = await st(); if (s && f(s)) return s; await p.waitForTimeout(150); } return null; };
  const evs = (type) => ev((t) => window.__evs.filter((e) => e.type === t), type);
  const play = (o) => ev((x) => { window.__evs = []; return window.TUNER_NATIVE.player.play(x); }, o);
  const cmd = (w, a) => ev(([x, y]) => { window.TUNER_NATIVE.player.command([x, JSON.stringify(y)]); }, [w, a]);
  const stop = async () => { await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(400); };
  const drop = () => ev((w) => {
    if (w === 'phone') return void document.querySelector('#ph-player video').dispatchEvent(new Event('error'));
    const id = [...window.__stub.inst.keys()][0]; window.__ls.forEach((f) => f({ id, type: 'end-file', reason: 'error', error: 'mpv could not open the stream.' }));
  }, which);
  const pause = (on) => ev(([w, x]) => { if (w === 'phone') { const v = document.querySelector('#ph-player video'); if (x) v.pause(); else v.play().catch(() => {}); } else window.tuner.mpv.set([...window.__stub.inst.keys()][0], 'pause', x); }, [which, on]);
  const seek = (t) => ev(([w, x]) => { if (w === 'phone') document.querySelector('#ph-player video').currentTime = x; else [...window.__stub.inst.values()][0].t = x; }, [which, t]);
  const dur = () => ev((w) => (w === 'phone' ? document.querySelector('#ph-player video').duration : [...window.__stub.inst.values()][0].d), which);
  const btn = (a) => ev((x) => { const e = [...document.querySelectorAll(`[data-act="${x}"]`)].find((y) => y.offsetParent); e?.click(); return !!e; }, a);
  const shot = (n) => p.screenshot({ path: path.join(out, `${which}-${n}.png`) });
  await p.goto(`http://127.0.0.1:8777/${which}.html`);
  await wait(() => window.TUNER_NATIVE && window.__tunerTest && (window.__phonePlayer || !/phone/.test(location.pathname)), 15000);
  await ev(() => { window.__evs = []; window.TUNER_NATIVE.player.onEvent((e) => window.__evs.push(e)); });

  console.log('live');
const X = which === 'phone' ? 'm3u8' : 'ts';
  const live = { mode: 'live', ring: 'All', index: 0, entries: [['1000', 'One', 1, '', `${H}/live/demo/demo/1000.${X}`], ['1001', 'Two', 2, '', `${H}/live/demo/demo/1001.${X}`]] };
  await play(live);
  ok('plays', await until((s) => s.playing));
  await p.waitForTimeout(1500);
  await pause(true); await p.waitForTimeout(4500); await pause(false); await p.waitForTimeout(1500);
  const lagS = (await evs('lag')).at(-1)?.sec;
  ok('a pause holds the score back', lagS >= 3 && lagS <= 7, `${lagS} s`);
  await drop();
  await p.waitForTimeout(400);
  ok('a drop isn\'t an error', !(await st()).err && !(await st()).playing);
  ok('it comes back by itself', await until((s) => s.playing && !s.err, 8000));
  await pause(true); await p.waitForTimeout(300); await drop(); await p.waitForTimeout(3500);
  ok('dropped while paused: no error, no reconnect', !(await st()).err);
  await stop();

  if (which === 'desktop') {   // (mpv pauses itself at a stream's end: the controls must not stay up as if he had)
    await play(live); await until((s) => s.playing); await p.waitForTimeout(3600);
    await ev(() => { const [id, inst] = [...window.__stub.inst][0]; inst.pause = true; for (const [name, value] of [['pause', true], ['eof-reached', true], ['pause', true]]) window.__ls.forEach((f) => f({ id, type: 'prop', name, value })); });
    await p.waitForTimeout(600);
    ok('a live stream that ends isn\'t a pause', !(await ev(() => !!document.querySelector('.pv-layer.up'))));
    ok('and it is asked for again', await until((s) => s.playing, 6000));
    await stop();
  }

  console.log('a film whose copy fails');
  const film = (o = {}) => ({ id: 'movie:tt1', title: 'Film', url: M('bear-film'), sourceKind: 'addon', source: 'addon', copyKey: 'a', label: 'A', mime: 'video/mp4', filename: 'a.mp4', copies: [{ key: 'b', source: 'addon', label: 'B', mime: 'video/mp4', filename: 'b.mp4', notReady: true }, { key: 'c', source: 'addon', label: 'C', mime: 'video/mp4', filename: 'c.mp4' }], ...o });
  await play({ mode: 'vod', index: 0, entries: [film()], subs: null });
  ok('plays', await until((s) => s.playing && s.t > 2, 12000));
  const at = (await st()).t;
  await drop();
  const again = await until((s) => s.playing && s.t > 0.5, 9000);
  ok('once more from here', again && again.t >= at - 1.5, again && `${at.toFixed(1)} -> ${again.t.toFixed(1)}`);
  await drop(); await p.waitForTimeout(500);
  const need = (await evs('need')).filter((e) => e.what === 'copy').at(-1);
  ok('then the next copy, not the one that only downloads', need?.key === 'c', need?.key);
  ok('the failed one is marked', (await evs('copy-failed')).some((e) => e.key === 'a'));
  await cmd('copy', { key: 'c', entry: { url: M('bear-other'), title: 'Film', mime: 'video/mp4', filename: 'c.mp4', sourceKind: 'addon', source: 'addon' } });
  const sw = await until((s) => s.playing && /other/.test(s.url), 9000);
  ok('it plays from about there', sw && sw.t < at + 6, sw && sw.t.toFixed(1));
  await stop();
  await play({ mode: 'vod', index: 0, entries: [film({ copies: [] })] });
  await until((s) => s.playing && s.t > 1, 12000);
  await drop(); await until((s) => s.playing, 9000); await p.waitForTimeout(500); await drop();
  ok('no other copy: it says so', await until((s) => s.err, 5000));
  await shot('failed');
  await stop();

  console.log('no internet, and Sync');
  await play(live); await until((s) => s.playing);
  await ctx.setOffline(true); await drop(); await p.waitForTimeout(600);
  ok('offline: says so, no error', /offline/i.test(await ev(() => document.body.innerText)) && !(await st()).err);
  await shot('offline');
  await ctx.setOffline(false);
  ok('goes on when the internet is back', await until((s) => s.playing, 9000));
  await cmd('clocks', { seenAt: 5000, list: [{ label: 'Q2 9:00', at: 3000 }, { label: 'Q2 9:20', at: 2000 }], current: 1 });
  await p.waitForTimeout(600); await shot('sync');
  await p.getByText('Q2 9:20').first().click();
  const sy = (await evs('sync'))[0];
  ok('the clock picked goes to the app', sy?.at === 2000 && sy.seenAt === 5000, JSON.stringify(sy));
  await stop();

  console.log('an episode');
  const ep = (n) => ({ id: `episode:tt2:1:${n}`, title: 'Show', sub: `S1 · E${n} · Part ${n}`, url: M('episode'), sourceKind: 'addon', source: 'addon', copyKey: `e${n}`, label: 'A', mime: 'video/mp4', filename: 'e.mp4', copies: [] });
  await play({ mode: 'vod', index: 0, entries: [ep(1)] });
  ok('plays', await until((s) => s.playing, 12000));
  await p.waitForTimeout(500);
  ok('asks for the next one', (await evs('need')).some((e) => e.what === 'next' && e.index === 0));
  await cmd('next-info', { title: 'Show', sub: 'S1 · E2 · Part 2' });
  const D = await dur();
  await cmd('segments', { id: 'episode:tt2:1:1', mode: 'button', level: 'season', intro: [{ start: 2000, end: 20000 }], recap: [], credits: [], preview: [], show: { key: 'tt2', episode: '1:1', choice: null } });
  await seek(4); await p.waitForTimeout(1500);
  await shot('skip');
  ok('Skip intro shows', await btn('skip-seg') || await btn('skip') || await btn('l-skip'));
  await p.waitForTimeout(900);
  ok('and skips', (await st()).t >= 19, (await st()).t.toFixed(1));
  ok('the app hears of it', (await evs('skip')).length === 1);
  await seek(Math.max(0, D - 30)); await p.waitForTimeout(2500);
  await shot('upnext');
  ok('Up next shows', /Part 2/.test(await ev(() => [...document.querySelectorAll('.pv-upnext')].map((x) => x.textContent).join(''))), `length ${Math.round(D)} s`);
  await cmd('queue-next', { entry: ep(2) });
  await seek(D - 1);
  ok('the next one starts by itself', await wait(() => window.__evs.some((e) => e.type === 'track' && e.index === 1), 20000));
  ok('and plays', await until((s) => s.playing && s.t < 20, 9000));
  await stop();

  console.log('subtitles found online');
  const srt = '1\n00:00:01,000 --> 00:01:30,000\nHello from the file\n';
  await play({ mode: 'vod', index: 0, entries: [film({ copies: [] })], subs: { mode: 'always', langs: ['English'], shown: ['English'], sounds: false } });
  await until((s) => s.playing, 12000);
  if (which === 'phone') {
    await cmd('subs', { title: 'movie:tt1', copy: 'a', files: [{ id: 'os1', lang: 'English', text: srt, speed: 1, autoOffset: 0, mine: 0 }], pick: { source: 'opensubtitles', id: 'os1', lang: 'English' } });
    ok('drawn', await until((s) => /Hello from the file/.test(s.subs || ''), 6000));
    await shot('subs');
  } else ok('the file\'s own are on by default', await ev(() => window.__stub.log.some((x) => x[0] === 'set' && x[2] === 'sid')));
  await stop();
  // the file's own go before a download (the owner's rule), and a download he took himself stays
  const online = (pick) => cmd('subs', { title: 'movie:tt1', copy: 'a', files: [{ id: 'os1', lang: 'English', text: srt, speed: 1, autoOffset: 0, mine: 0 }], pick: { source: 'opensubtitles', id: 'os1', lang: 'English', ...pick } });
  const both = { mode: 'always', langs: ['en', 'is'], shown: ['en'], sounds: false };
  for (const [name, tracks, pick, own] of [
    ['none in the file: online', [], { auto: true }, false],
    ['only French in the file: online', [['fr', '']], { auto: true }, false],
    ['a track that doesn\'t say its language', [['', '']], { auto: true }, true],
    ['the file\'s Icelandic, not English online', [['is', '']], { auto: true }, true],
    ['the file\'s "en-US"', [['en-US', '']], { auto: true }, true],
    ['a download he took over the file\'s own stays', [['en', '']], { over: true }, false],
  ]) {
    await ev((l) => { window.__stubSubs = l; if (window.__stub) window.__stub.log.length = 0; }, tracks);
    await play({ mode: 'vod', index: 0, entries: [film({ copies: [] })], subs: both });
    await until((s) => s.playing, 12000);
    if (which === 'phone') await ev((l) => { for (const [lang, label] of l) { const x = document.querySelector('video').addTextTrack('subtitles', label, lang); x.addCue(new VTTCue(0, 90, 'The file\'s own')); } }, tracks);
    await online(pick);
    if (which === 'phone') await until((s) => s.subs, 4000); else await p.waitForTimeout(900);   // (the online file's line starts at 1 s)
    const got = which === 'phone' ? (await st()).subs || '' : await ev(() => JSON.stringify(window.__stub.log.filter((x) => x[2] === 'sid' || JSON.stringify(x).includes('sub-add'))));
    ok(name, which === 'phone' ? (own ? /The file's own/ : /Hello from the file/).test(got) : own ? !/sub-add/.test(got) && /"sid",\d/.test(got) : /sub-add/.test(got), got.slice(0, 160));
    await stop();
  }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(bad ? `${bad} failed` : 'all ok');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
