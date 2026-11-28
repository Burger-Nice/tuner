// Try Rapt (design/brand-v7/rapt/BUILD-PLAN.md section 2; app/tv/js/rapt/try.js): opens Account > About > Try Rapt
// with the remote's keys, moves along both shelves, opens Type and the launch, switches the sounds and the launch's
// ticks, plays the launch sound through Web Audio and through a stand-in SoundPool plugin, and checks:
// one focused element on the page, the picture changes after focus rests, text and focus inside the safe area
// (x 48-912, y 27-513), Classic's sounds come back when the page is left, and no console errors.
// Run: tests/tv/serve.sh, then node tests/tv/drive.js <out dir> rapt-try   (exits 1 when a check fails)
const C = require('./addons-common.js');
module.exports = async ({ p, shot, key, log }) => {
  const ev = (f, a) => p.evaluate(f, a);
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  let fails = 0;
  const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) fails++; };
  const wait = (ms) => p.waitForTimeout(ms);

  // the fake add-ons (Cinemeta's catalogs: his Films and Series), signed in to the fake provider
  await C({ p, key }, { addons: true });
  await ev(() => { localStorage.removeItem('tuner.raptSounds'); localStorage.removeItem('tuner.raptTicks'); });   // (the defaults: the new set, ticks +12 dB)

  // Account > About > Try Rapt, by keys: Back to the groups, down to About, right into its rows, down to the last
  const openPage = async (pic, until = () => !!document.querySelector('[data-screen="rapt"]:not([hidden]) .r-shelf[data-shelf="0"] .r-p')) => {
    await ev(() => window.__tunerTest.go('account')); await wait(1200);
    await key('Escape', 1, 250);
    for (let i = 0; i < 12 && !(await ev(() => document.activeElement?.dataset?.g === 'about')); i++) await key('ArrowDown', 1, 200);
    ok(await ev(() => document.activeElement?.dataset?.g === 'about'), 'Account: the About group by keys');
    await key('ArrowRight', 1, 300);
    for (let i = 0; i < 15 && !(await ev(() => document.activeElement?.dataset?.act === 'rapt')); i++) await key('ArrowDown', 1, 200);
    ok(await ev(() => document.activeElement?.dataset?.act === 'rapt'), 'About: the Try Rapt row');
    if (pic) await shot('about-row');
    await key('Enter', 1, 300);
    await p.waitForFunction(until, null, { timeout: 15000 });
    await wait(1500);
  };
  // The first open, with no network for the shelves (the fake Cinemeta's catalogs drop the connection, none kept from
  // before) and the page's stylesheet held back 800 ms: no frame of the page shows unstyled, the Films shelf says it
  // didn't load, and opening the page again tries again
  await fetch(`${C.H}/_addons/fail?what=catalog`);
  await ev(async () => { const { store } = await import('/tv/js/state.js'); for (const k of store.get('adCatIx', [])) await window.Core.cache.set(k, null); store.set('adCatIx', []); });
  await p.reload(); await wait(3500);
  const slowCss = async (r) => { await new Promise((res) => setTimeout(res, 800)); await r.continue(); };
  await p.route('**/tv/rapt/rapt.css', slowCss);
  await ev(() => {
    window.__raptSeen = { shown: 0, unstyled: 0, on: true };
    const tick = () => {
      const r = document.querySelector('[data-screen="rapt"]');
      if (r && !r.hidden && +getComputedStyle(r).opacity > 0) {
        window.__raptSeen.shown++;
        if (getComputedStyle(r.querySelector('.r-menu')).position !== 'absolute') window.__raptSeen.unstyled++;
      }
      if (window.__raptSeen.on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await openPage(true, () => /didn't load|No films came/.test(document.querySelector('[data-screen="rapt"]:not([hidden]) .r-shelf[data-shelf="0"] .r-empty:not([hidden])')?.textContent || ''));
  const seen = await ev(() => { window.__raptSeen.on = false; return window.__raptSeen; });
  ok(seen.shown > 0 && seen.unstyled === 0, `no unstyled frame on the first open (${seen.shown} frames shown, ${seen.unstyled} unstyled)`);
  await shot('no-network');
  const failed = await ev(() => ({ text: document.querySelector('[data-screen="rapt"] .r-shelf[data-shelf="0"] .r-empty').textContent, inPage: document.querySelector('[data-screen="rapt"]').contains(document.activeElement), n: document.querySelectorAll(':focus').length }));
  ok(failed.inPage && failed.n === 1, `with no network: one focused element, on the page ("${failed.text}")`);
  await p.unroute('**/tv/rapt/rapt.css', slowCss);
  await key('Escape', 1, 600);
  await fetch(`${C.H}/_addons/ok`);
  await openPage(false);
  ok(await ev(() => document.querySelectorAll('[data-screen="rapt"] .r-shelf[data-shelf="0"] .r-p').length >= 10), 'opened again with the network back: the Films shelf loaded');
  await log('page open');

  const st = () => ev(() => {
    const root = document.querySelector('[data-screen="rapt"]');
    const a = document.activeElement;
    const bd = root.querySelector('.r-bd.vis img');
    return {
      open: !root.hidden, inPage: root.contains(a), focusN: document.querySelectorAll(':focus').length, poster: a?.classList.contains('r-p'),
      key: a?.dataset?.key || a?.dataset?.a || '', bg: bd?.getAttribute('src') || '', lit: root.dataset.lit || '', title: root.querySelector('.r-block h1')?.textContent || '',
      films: root.querySelectorAll('.r-shelf[data-shelf="0"] .r-p').length, series: root.querySelectorAll('.r-shelf[data-shelf="1"] .r-p').length,
      shelf: [...root.querySelectorAll('.r-shelf')].findIndex((s) => !s.hidden), font: getComputedStyle(root).fontFamily,
      fontOk: document.fonts.check('800 60px "Funnel Display"'), heldPosters: root.querySelectorAll('.r-p img').length,
      read: root.querySelector('.r-read').innerText,
    };
  });
  // nothing he reads and nothing focused outside the safe area (posters clipped by the shelf don't count: not drawn)
  const safe = () => ev(() => {
    const root = document.querySelector('[data-screen="rapt"]'), bad = [];
    const inShelf = (el) => el.closest('.r-clip');
    const check = (el, why) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const sh = inShelf(el);
      if (sh) { const s = sh.getBoundingClientRect(); if (r.right <= s.left || r.left >= s.right) return; }
      // (a hero title's box starts 3 px left of the line, as final.css draws it: its letters' side bearing, so the ink is on 48)
      const lx = el.tagName === 'H1' ? 44.5 : 47.5;
      if (r.left < lx || r.right > 912.5 || r.top < 26.5 || r.bottom > 513.5) bad.push(`${why} ${el.className || el.tagName} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.right)},${Math.round(r.bottom)} "${(el.textContent || '').trim().slice(0, 30)}"`);
    };
    for (const el of root.querySelectorAll('*')) {
      if (el.closest('.rl-launch') || el.closest('[hidden]') || getComputedStyle(el).visibility === 'hidden') continue;
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (own) check(el, 'text');
      else if (el.classList.contains('r-p') || el.classList.contains('r-pill')) check(el, 'item');
    }
    if (root.contains(document.activeElement)) check(document.activeElement, 'focus');
    return bad;
  });

  let s = await st();
  ok(s.open && s.inPage && s.focusN === 1, `one focused element, on the page (${s.key})`);
  ok(s.poster, 'focus starts on a poster');
  ok(s.films >= 10, `Films shelf from the add-ons' Popular (${s.films} posters)`);
  ok(/Funnel Display/.test(s.font) && s.fontOk, 'Funnel Display is the page\'s font and has loaded');
  ok(!!s.bg, 'a picture behind the first film');
  ok(s.heldPosters <= 14, `posters holding a picture: ${s.heldPosters} (only those in view and two either side)`);
  await shot('rest');
  let bad = await safe(); ok(!bad.length, `safe area at rest${bad.length ? ': ' + bad.join(' | ') : ''}`);

  // along the Films shelf: the picture waits for focus to rest (250 ms), then changes
  const lit0 = s.lit, t0 = s.title;
  ok(lit0 === s.key, 'the canvas shows the focused film');
  await key('ArrowRight', 3, 60);
  s = await st();
  ok(s.lit === lit0, 'while focus moves the picture stays');
  await wait(900);
  s = await st();
  ok(s.focusN === 1 && s.poster, 'one focused element after moving right');
  ok(s.lit === s.key && s.lit !== lit0 && s.title !== t0 && !!s.bg, `the picture and the title followed focus once it rested (${t0} -> ${s.title})`);
  await shot('films-right3');
  // held Right: nothing changes while held, then it stops where it was let go
  // (a held key: Playwright sends a repeat for each down() while the key is down, as a remote does every ~50 ms)
  for (let i = 0; i < 14; i++) { await p.keyboard.down('ArrowRight'); await wait(50); }
  const mid = await st();
  await p.keyboard.up('ArrowRight'); await wait(900);
  s = await st();
  ok(mid.lit !== mid.key, "while Right is held the picture doesn't follow");
  ok(s.lit === s.key, `the picture caught up where the key was let go (${s.title})`);
  await shot('films-held');
  bad = await safe(); ok(!bad.length, `safe area along the shelf${bad.length ? ': ' + bad.join(' | ') : ''}`);

  // Right and at once Up to Play, before the rest (250 ms) and the picture are done: focus stays on Play, the block
  // keeps the title it shows, and Play plays that title. Then the same with the rest over and the next picture still
  // loading (pictures held back 700 ms).
  const vodAfter = async (n0) => {
    await p.waitForFunction((n) => (window.__vodCount || 0) > n, n0, { timeout: 15000 }).catch(() => {});
    return ev(() => ({ n: window.__vodCount || 0, title: window.__lastVod?.[0]?.title || '' }));
  };
  const fastUp = async (gap, what) => {
    const was = await st();
    await key('ArrowRight', 1, gap); await key('ArrowUp', 1, 40);
    const at = await st();
    await wait(1400);
    s = await st();
    ok(at.key === 'play' && s.key === 'play' && s.focusN === 1 && s.inPage, `${what}: focus stays on Play (${at.key || 'none'}, then ${s.key || 'none'})`);
    ok(s.title === was.title && s.lit === was.lit && !!s.bg, `${what}: the block and the picture stay on the title they showed (${s.title})`);
    const n0 = await ev(() => window.__vodCount || 0);
    await key('Enter', 1, 200);
    const v = await vodAfter(n0);
    ok(v.n > n0 && v.title === s.title, `${what}: Play plays the title the block shows (${v.title})`);
    await key('ArrowDown', 1, 300); await wait(1500);
    s = await st();
    ok(s.poster && s.focusN === 1 && s.lit === s.key && s.title !== was.title, `${what}: back down on the poster, the picture and the title follow it (${s.title})`);
  };
  await fastUp(40, 'Right then Up at once');
  const slowPics = async (r) => { if (r.request().resourceType() === 'image') await new Promise((res) => setTimeout(res, 700)); await r.continue(); };
  await p.route('**/*', slowPics);
  await fastUp(330, 'Up while the next picture loads');
  await p.unroute('**/*', slowPics);
  await shot('after-fast-up');

  // a held key whose keyup never came (html.rep left set: the remote's keyup went to the player, say): the picture
  // still settles
  const litH = (await st()).lit;
  await ev(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', repeat: true, bubbles: true })));
  await wait(1200);
  s = await st();
  ok(s.poster && s.lit === s.key && s.lit !== litH, `a held key's keyup missed: the picture still settles (${s.title})`);

  // down to Series, along it, and back up
  await key('ArrowDown', 1, 400); await wait(800);
  s = await st();
  ok(s.shelf === 1 && s.poster && s.focusN === 1, `Down: the Series shelf (${s.series} posters)`);
  ok(s.series >= 10, 'Series shelf filled');
  ok(s.lit === s.key, 'the picture is the series');
  const litS = s.lit;
  await key('ArrowRight', 2, 160); await wait(900);
  s = await st();
  ok(s.lit !== litS && s.lit === s.key, 'the picture follows along Series');
  await shot('series-right2');
  bad = await safe(); ok(!bad.length, `safe area on Series${bad.length ? ': ' + bad.join(' | ') : ''}`);
  await key('ArrowUp', 1, 400);
  s = await st(); ok(s.shelf === 0 && s.poster, 'Up: back to Films, the same poster');
  // up to the actions row (a pill fills, the keycap goes), then the test row
  await key('ArrowUp', 1, 300);
  s = await st(); ok(s.key === 'play' && s.focusN === 1, 'Up: the Play pill');
  ok(await ev(() => getComputedStyle(document.querySelector('[data-screen="rapt"] .r-block .r-key')).visibility === 'hidden'), 'the OK keycap hides while a pill has focus');
  await shot('play-pill');
  await key('ArrowUp', 1, 300);
  s = await st(); ok(s.key === 'sounds', 'Up: the test row (Sounds)');

  // the sounds switch: the new set plays here and today's is quiet; then today's
  const level = () => ev(async () => (await import('/tv/js/sfx.js')).sfx.level());
  ok((await level()) === 'off', 'with the new set, today\'s sounds are quiet on the page');
  ok(/new set/.test(s.read), 'readout says the new set');
  await key('Enter', 1, 400);
  s = await st();
  ok(/today/.test(s.read) && (await level()) === 'on' && (await ev(() => localStorage.getItem('tuner.raptSounds'))) === '"v1"', 'Sounds switched to today\'s set (kept on this TV)');
  await shot('sounds-today');
  await key('Enter', 1, 400);
  ok((await level()) === 'off' && /new set/.test((await st()).read), 'and back to the new set');

  // the launch's Ticks switch: +12 dB first, then +16, the original file, +8 and round to +12 (kept on this TV)
  await key('ArrowRight', 2, 250);
  const pillText = () => ev(() => document.activeElement?.textContent || '');
  s = await st(); ok(s.key === 'ticks' && /Ticks · \+12 dB/.test(await pillText()) && /Launch ticks \+12 dB/.test(s.read), `the Ticks pill, +12 dB by default (${await pillText()})`);
  const seenTicks = [];
  for (let i = 0; i < 4; i++) { await key('Enter', 1, 300); seenTicks.push([(await pillText()).replace('Ticks · ', ''), await ev(() => localStorage.getItem('tuner.raptTicks'))]); }
  ok(seenTicks.map((x) => x.join('=')).join(' ') === '+16 dB=16 Original=0 +8 dB=8 +12 dB=12', `Ticks goes round the four and is kept (${seenTicks.map((x) => x.join('=')).join(' ')})`);
  s = await st(); ok(s.key === 'ticks' && s.focusN === 1 && /Launch ticks \+12 dB/.test(s.read), 'focus stays on Ticks, the readout says +12 dB');
  bad = await safe(); ok(!bad.length, `safe area with the Ticks pill${bad.length ? ': ' + bad.join(' | ') : ''}`);
  await shot('ticks');

  // the readout
  s = await st();
  ok(/Fades \d+ · worst \d+ · avg [\d.]+ ms/.test(s.read) && /Pictures held \d+ big/.test(s.read) && /Speech recognition/.test(s.read), `the readout: ${s.read.replace(/\n/g, ' / ')}`);
  ok(/Fades [1-9]/.test(s.read), 'fades were measured');
  const cut = () => ev(() => [...document.querySelectorAll('[data-screen="rapt"] .r-read div')].filter((d) => d.scrollWidth > d.clientWidth + 1).map((d) => d.textContent));
  const gap = await ev(() => { const r = document.querySelector('[data-screen="rapt"] .r-read'), n = document.querySelector('[data-screen="rapt"] .r-shelf:not([hidden]) .r-next'); return Math.round(n.getBoundingClientRect().top - r.getBoundingClientRect().bottom); });
  ok(gap >= 4, `the readout ends above the shelf's "Series" (${gap} px apart)`);
  await shot('readout');

  // Type: the six sizes on a plate; Back closes it and focus comes back
  await key('ArrowRight', 1, 250);
  s = await st(); ok(s.key === 'type', 'the Type pill');
  await key('Enter', 1, 500);
  const sizes = await ev(() => [...document.querySelectorAll('[data-screen="rapt"] .r-dlg .r-ty span')].map((e) => parseFloat(getComputedStyle(e).fontSize)));
  ok(sizes.join() === '60,44,28,20,18,17', `the six sizes: ${sizes.join(', ')}`);
  s = await st(); ok(s.key === 'close' && s.focusN === 1, 'focus is inside the plate');
  await shot('type');
  bad = await safe(); ok(!bad.length, `safe area with Type open${bad.length ? ': ' + bad.join(' | ') : ''}`);
  await key('Escape', 1, 400);
  s = await st(); ok(s.open && s.key === 'type', 'Back closes the plate, focus back on Type');

  // the launch: Reel inside the page
  // its sound here goes through Web Audio (no plugin in a browser), the +12 dB file, played in the animation's first frame
  await key('ArrowLeft', 2, 250);
  s = await st(); ok(s.key === 'launch', 'the Launch pill');
  ok(/Launch sound: not played yet\nLaunch ticks \+12 dB/.test(s.read), 'before a launch the readout says not played yet');
  const wavs = [];
  const onReq = (r) => { if (/reel-settle/.test(r.url())) wavs.push(r.url().split('/').pop()); };
  p.on('request', onReq);
  await key('Enter', 1, 0);
  await wait(100); await shot('launch-reel');   // (shot() waits 450 ms first: about 550 ms in)
  await wait(300); await shot('launch-lockup');   // (about 1300 ms)
  ok(await ev(() => document.querySelector('[data-screen="rapt"]').classList.contains('rl-on')), 'the launch is up');
  await wait(1200);
  ok(await ev(() => !document.querySelector('[data-screen="rapt"]').classList.contains('rl-on')), 'the launch ended and left the page as it was');
  s = await st(); ok(s.focusN === 1 && s.inPage, 'one focused element after the launch');
  p.off('request', onReq);
  ok(!(await cut()).length, `every readout line whole after the launch${(await cut()).length ? ': ' + (await cut()).join(' | ') : ''}`);
  const ln = /Launch sound: Web Audio\nCalled at (\d+) ms · ticks \+12 dB/.exec(s.read);
  ok(!!ln && +ln[1] <= 50, `the readout: the launch sound through Web Audio, called ${ln ? ln[1] : '?'} ms after the animation started, ticks +12 dB`);
  ok(!wavs.length, `the launch's file was loaded before Launch, none fetched after it (${wavs.join(', ') || 'none'})`);
  const pre = await ev(() => performance.getEntriesByType('resource').map((r) => r.name.split('/').pop()).filter((n) => /reel-settle/.test(n)));
  ok(pre.includes('reel-settle-up12.wav') && !pre.some((n) => !/^reel-settle(-up(8|12|16))?\.wav$/.test(n)), `the launch files come from tv/sounds/rapt (${[...new Set(pre)].join(', ')})`);
  await shot('after-launch');

  // Play: OK on a poster asks the add-ons for the best copy and hands it to the player, as Home's Play now does (in a
  // browser there is no native player: the app counts the hand-over in window.__vodCount)
  await key('ArrowDown', 3, 350);
  s = await st(); ok(s.poster, `back on a poster (${s.title})`);
  const before = await ev(() => window.__vodCount || 0);
  await key('Enter', 1, 200);
  await p.waitForFunction((n) => (window.__vodCount || 0) > n, before, { timeout: 15000 }).catch(() => {});
  const vod = await ev(() => ({ n: window.__vodCount || 0, title: window.__lastVod?.[0]?.title || '' }));
  ok(vod.n > before, `OK on a poster started the player's play (${vod.title})`);
  s = await st(); ok(s.open && s.inPage, 'still on the page after Play');

  // Back leaves the page; Classic's sounds are back
  await key('Escape', 1, 600);
  s = await st();
  ok(!s.open && (await ev(() => window.__tunerTest.state().screen)) === 'account', 'Back leaves the page to Account');
  ok((await level()) === 'on', 'today\'s sounds are back outside the page');
  ok(await ev(() => document.querySelector('[data-screen="rapt"]').querySelectorAll('img[src]').length === 0), 'the page let go of every picture');

  // Send a report: the readout's numbers reach the (fake) ingest through the real Sentry SDK and the scrub; no title,
  // no link, no add-on address does
  const INGEST = 'http://127.0.0.1:8791';
  await fetch(`${INGEST}/_reset`).catch(() => {});
  await p.addInitScript(() => { window.TUNER_REPORTS = { app: 'tv', release: '0.0.0-test', env: 'test', test: true, dsn: 'http://k@127.0.0.1:8791/1' }; });
  await p.reload(); await wait(4000);
  await openPage(false);
  const titles = await ev(() => [...document.querySelectorAll('[data-screen="rapt"] .r-p')].length);
  await key('ArrowUp', 2, 300); await key('ArrowRight', 1, 200);
  ok((await st()).key === 'launch', 'a launch first, for the report');
  await key('Enter', 1, 0); await wait(2600);
  await key('ArrowRight', 4, 200);
  ok((await st()).key === 'report', 'the Send a report pill');
  await key('Enter', 1, 300);
  let sent = '';
  for (let i = 0; i < 20 && !/raptFadeMax/.test(sent); i++) { await wait(500); sent = (await fetch(`${INGEST}/_got`).then((r) => r.json()).catch(() => [])).map((x) => x.bytes).join('\n'); }   // (what the app sent; not the browser's own request headers)
  ok(/raptFadeMax/.test(sent) && /raptPosters/.test(sent) && /raptSounds/.test(sent), "the report carries the readout's numbers");
  ok(/"raptLaunchPath":"webaudio"/.test(sent) && /"raptLaunchCallMs":\d+/.test(sent) && /"raptLaunchTicksDb":12/.test(sent), `the report carries the launch sound's path, call time and ticks (${(sent.match(/"raptLaunch(Path|CallMs|TicksDb)":[^,}]*/g) || []).join(' ')})`);
  const leaked = ['127.0.0.1:8899', 'tt90', 'addon/', 'http://127', 'image', '.jpg', 'Breaking Bad', 'Tenzing', 'Glacier'].filter((x) => sent.includes(x));
  ok(!leaked.length, `no title, link or address in the report (${titles} titles on the page)${leaked.length ? ': ' + leaked.join(', ') : ''}`);

  // On the TV the launch sound goes through SoundPool, like the key sounds: a stand-in plugin (window.TUNER_NATIVE with
  // the parts the app calls at start-up) records what's loaded and played. The chosen file is loaded when the page opens,
  // played in the animation's first frame, and Web Audio never fetches it.
  await p.addInitScript(() => {
    const loaded = new Set();
    window.__sp = { loads: [], plays: [] };
    const nope = async () => { throw new Error('not in this test'); };
    window.TUNER_NATIVE = {
      platform: 'test', ready: Promise.resolve({ version: '0', code: 0, tv: true }), info: () => ({ version: '0', code: 0, tv: true }), version: async () => '0',
      updates: { status: () => ({ state: 'idle' }), check: () => {}, install: () => {}, onStatus: () => {} },
      sfx: {
        load: (names) => { window.__sp.loads.push(...names); return new Promise((r) => setTimeout(() => { names.forEach((n) => loaded.add(n)); r({ loaded: [...loaded] }); }, 30)); },
        play: (name, rate, gain) => { window.__sp.plays.push({ name, gain, t: performance.now(), run: !!document.querySelector('[data-screen="rapt"].rl-run') }); },
      },
      player: { play: async () => ({ ok: false }), stop: async () => {}, command: async () => ({}), onEvent: async () => ({ remove() {} }) },
      diag: { check: nope, stop: async () => {} }, phone: { start: nope, stop: async () => {}, onEvent: async () => ({ remove() {} }) },
      openApp: async () => ({ ok: false }), reports: async () => {}, lastCause: async () => null, lastPlay: async () => ({}),
      secret: { get: nope, set: nope, clear: async () => {} }, onBack: () => {}, onResume: () => {}, exit: () => {},
    };
  });
  await p.reload(); await wait(4000);
  await openPage(false);
  const fetched = [];
  const onReq2 = (r) => { if (/reel-settle/.test(r.url())) fetched.push(r.url().split('/').pop()); };
  p.on('request', onReq2);
  ok(await ev(() => window.__sp.loads.includes('rapt/reel-settle-up12')), `SoundPool was asked for the +12 dB launch when the page opened (${(await ev(() => window.__sp.loads.filter((n) => /reel/.test(n)))).join(', ')})`);
  await key('ArrowUp', 2, 300); await key('ArrowRight', 1, 200);
  ok((await st()).key === 'launch', 'the Launch pill (with the stand-in plugin)');
  await key('Enter', 1, 0); await wait(2600);
  const sp = await ev(() => window.__sp.plays.filter((x) => /reel/.test(x.name)));
  s = await st();
  const ln2 = /Launch sound: SoundPool\nCalled at (\d+) ms · ticks \+12 dB/.exec(s.read);
  ok(sp.length === 1 && sp[0].name === 'rapt/reel-settle-up12' && sp[0].gain === 1 && sp[0].run, `SoundPool played the +12 dB launch once, as the animation started (${JSON.stringify(sp.map((x) => x.name))})`);
  ok(!!ln2 && +ln2[1] <= 5, `the readout: SoundPool, called ${ln2 ? ln2[1] : '?'} ms after the animation started`);
  ok(!(await cut()).length, 'every readout line whole after a SoundPool launch');
  ok(!fetched.length, `Web Audio fetched no launch file (${fetched.join(', ') || 'none'})`);
  // the switch: the next choice is loaded into SoundPool at once, and that is what the next launch plays
  await key('ArrowRight', 1, 200); await key('Enter', 1, 300);
  ok(await ev(() => window.__sp.loads.includes('rapt/reel-settle-up16')), 'Ticks +16 dB: loaded into SoundPool when chosen');
  await key('ArrowLeft', 1, 200); await key('Enter', 1, 0); await wait(2600);
  const sp2 = await ev(() => window.__sp.plays.filter((x) => /reel/.test(x.name)).map((x) => x.name));
  ok(sp2.join() === 'rapt/reel-settle-up12,rapt/reel-settle-up16' && /SoundPool\nCalled at \d+ ms · ticks \+16 dB/.test((await st()).read), `the next launch plays +16 dB (${sp2.join(', ')})`);
  p.off('request', onReq2);
  await ev(() => localStorage.removeItem('tuner.raptTicks'));

  const real = errs.filter((e) => !/Failed to load resource/.test(e));
  ok(!real.length, `no console errors${real.length ? ': ' + real.join(' | ') : ''}`);
  if (errs.length > real.length) console.log(`(${errs.length - real.length} missing pictures on the fake servers, not counted)`);
  console.log(fails ? `${fails} check(s) failed` : 'all checks passed');
  if (fails) throw new Error(`${fails} check(s) failed`);
};
