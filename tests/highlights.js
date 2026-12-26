// PW=<playwright> node tests/highlights.js tv|desktop|phone <outdir>: a finished game's highlights (app/tv/js/highlights.js).
// Start tests/tv/serve.sh first: the list comes from the real Worker code (tests/mock-accounts.js) unless this test answers
// for it. YouTube itself is never reached: the test takes the link where the app hands it over.
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const fs = require('fs');
const which = process.argv[2] || 'tv', out = process.argv[3] || '/tmp/highlights', H = 'http://127.0.0.1:8899';
fs.mkdirSync(out, { recursive: true });
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(74)} ${ok ? '' : JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'], ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}) });
  const ctx = await b.newContext(which === 'phone' ? { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : which === 'tv' ? { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 } : { viewport: { width: 1456, height: 780 } });
  const p = await ctx.newPage(), errs = [], opened = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const cors = { 'access-control-allow-origin': '*' };
  // the Worker's answer: null = the real one's (no key there, so an empty list)
  let list = null, down = false, slowBy = 0;
  await p.route(/\/v1\/highlights/, async (r) => { if (slowBy) await new Promise((ok) => { setTimeout(ok, slowBy); }); return (down ? r.abort() : list ? r.fulfill({ json: { list }, headers: cors }) : r.continue()); });
  await p.route(/youtube\.com/, (r) => { opened.push(r.request().url()); return r.fulfill({ status: 204 }); });   // (the iPhone's link; 204: the page stays, as in the app)
  // (the fake scoreboard's dates are fixed: this game's is last night, each time it is asked, or the shield counts it as seen)
  await p.route(/scoreboard/, async (r) => {
    const x = await r.fetch().catch(() => null); if (!x) return r.abort();
    const d = await x.json().catch(() => null); if (!d) return r.fulfill({ response: x });
    for (const e of d.events || []) if (e.id === '401909848') { e.date = new Date(Date.now() - 12 * 3600e3).toISOString(); for (const c of e.competitions || []) c.date = e.date; }
    return r.fulfill({ response: x, json: d });
  });
  await p.exposeFunction('__opened', (u) => { opened.push(u); });
  // the TV's native side: YouTube's own app (has 'app'), only another one that takes the link ('other'), or neither ('')
  let has = 'app';
  if (which === 'tv') {
    await p.exposeFunction('__launch', (u) => { const ok = has === 'app' ? true : has === 'other' && !u.startsWith('intent:'); if (ok) opened.push(u); return { ok }; });
    await p.addInitScript(() => {
      const info = { tv: true, version: 'test', code: 1, openApp: true }, no = async () => ({});
      window.TUNER_NATIVE = { platform: 'android', ready: Promise.resolve(info), info: () => info, version: async () => 'test', updates: { status: () => ({ state: 'current' }), check() {}, install() {}, onStatus() {} },
        player: { play: no, stop: no, command: no, onEvent() {} }, reports: no, onBack() {}, onResume() {}, exit() {}, lastCause: no, lastPlay: no, openApp: (o) => window.__launch(o.uri) };
    });
  }
  if (which === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
  await p.addInitScript(([H, w]) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta`, acctHost: 'http://127.0.0.1:8790' })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
    if (w === 'desktop') window.tuner.openExternal = (u) => { window.__opened(u); return Promise.resolve(true); };
  }, [H, which]);
  const ev = (f, a) => p.evaluate(f, a);
  const until = async (f, ms = 15000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => null); if (v) return v; await p.waitForTimeout(150); } return v; };
  const shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${which}-${n}.png` }); };
  await p.goto(`http://127.0.0.1:8777/${which}.html`);
  if (which === 'tv') await require('./tv/signin.js')({ p, key: async (k, n = 1) => { for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(150); } } });
  else { await p.evaluate(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 }))); await p.click('[data-act="noacct"]'); await p.click('[data-act="hubtv"]'); await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo'); await p.click('#siGo'); }
  await until(() => ev(() => window.__tunerTest?.state().acc));
  // Bulls at Bucks, final; its date is moved to last night so the list is asked (YouTube's data is kept 30 days)
  const G = '401909848', LIVE = '401909850';
  await until(() => ev(async (id) => { window.GM = await import('/tv/js/games.js'); window.HL = await import('/tv/js/highlights.js'); return !!GM.gameById(id); }, G));
  const tip = await ev((id) => { const g = GM.gameById(id); g.date = Date.now() - 12 * 3600e3; GM.holdGame(g); return g.date; }, G);
  const vid = (id, h, o = {}) => ({ id: id.padEnd(11, '_'), away: 'CHI', home: 'MIL', at: tip + h * 3600e3, seconds: 1000, longer: false, ...o });
  const pick = (l) => ev(([id, l]) => { const v = HL.pickVideos(l, GM.gameById(id)); return [v.cut?.id || '', v.longer?.id || '']; }, [G, l]);
  check('the game\'s own video, not one from before its end or the next meeting\'s', (await pick([vid('early', 1), vid('right', 3), vid('later', 48), vid('other', 3, { away: 'MIA' })])).join() === 'right______,', await pick([vid('early', 1), vid('right', 3)]));
  check('named the other way round (a neutral floor) still counts', (await pick([vid('swap', 3, { away: 'MIL', home: 'CHI' })]))[0] === 'swap_______');
  check('an id that isn\'t one is never opened', (await pick([vid('x', 3, { id: 'x"/../evil' })])).join() === ',');
  check('a final has highlights; a live game doesn\'t', (await ev(([a, b]) => [HL.hasHighlights(GM.gameById(a)), HL.hasHighlights(GM.gameById(b))], [G, LIVE])).join() === 'true,false');
  const url = await ev((id) => HL.searchUrl({ ...GM.gameById(id), date: Date.parse('2026-12-24T01:00Z') }), G);
  check('the search names the game and its American date', decodeURIComponent(url).endsWith('NBA Bulls at Bucks full game highlights December 23, 2026'), url);

  const goGame = async (id) => { await ev(([id, w]) => (w === 'tv' ? import('/tv/js/router.js') : import(`/${w}/ui.js`)).then((r) => r.push('game', { id })), [id, which]); await p.waitForTimeout(700); };
  const btn = which === 'tv' ? '[data-screen="game"] [data-act="highlights"]' : '[data-gact="highlights"]';
  const press = (sel) => ev((s) => [...document.querySelectorAll(s)].filter((x) => x.offsetParent).pop().click(), sel);
  await goGame(LIVE);
  check('a live game\'s page has no Highlights', !(await p.locator(btn).filter({ visible: true }).count()));
  await goGame(G);
  check('a final\'s page has it', await p.locator(btn).filter({ visible: true }).count() === 1);
  await shot('game');
  const last = async () => { await until(async () => opened.length, 9000); await p.waitForTimeout(300); return opened.splice(0); };
  const openOn = async () => { await ev(async () => (await import('/tv/js/highlights.js')).forget()); return press(btn); };   // (each press looks it up afresh)
  // (on the TV the link is an intent for YouTube's own app)
  const link = (u) => (which === 'tv' ? `intent://${u.slice(8)}#Intent;scheme=https;package=com.google.android.youtube.tv;end` : u);
  await openOn();
  let o = await last();
  check('the Worker knows nothing: YouTube\'s search', o.length === 1 && /results\?search_query=NBA%20Bulls%20at%20Bucks/.test(o[0]), o);
  down = true; await openOn(); o = await last();
  check('the Worker is down: the search too', o.length === 1 && /results\?/.test(o[0]), o);
  down = false; list = [vid('cut', 3)]; await openOn(); o = await last();
  check('one video: it opens at once', o.join() === link('https://www.youtube.com/watch?v=cut________'), o);
  await openOn(); await p.waitForTimeout(150); await press(btn); await p.waitForTimeout(500); o = opened.splice(0);
  check('a double press opens it once', o.length === 1, o); await p.waitForTimeout(500);
  if (which === 'tv') {
    has = 'other'; await openOn(); o = await last();
    check('no YouTube app: whatever takes the link', o.join() === 'https://www.youtube.com/watch?v=cut________', o);
    has = ''; await openOn(); await p.waitForTimeout(500);
    check('nothing takes it: it says so', !opened.length && await ev(() => /YouTube isn’t on this TV/.test(document.body.textContent)));
    has = 'app'; await p.waitForTimeout(3500);
  }
  // a slow answer: a second press on the button doesn't cancel it, going on to something else does
  slowBy = 1500; list = [vid('cut', 3)]; await ev(async () => { const m = await import('/tv/js/highlights.js'); m.forget(); });
  const twice = async (k) => { await ev((s) => [...document.querySelectorAll(s)].filter((x) => x.offsetParent).pop()?.focus(), btn); await openOn(); await p.waitForTimeout(400); await p.keyboard.press(k); await p.waitForTimeout(2200); return opened.splice(0).length; };
  if (which !== 'phone') { check('a slow answer: OK again, and it still opens', await twice('Enter') === 1); await ev(async () => { const m = await import('/tv/js/highlights.js'); m.forget(); }); check('a slow answer: he moved on, nothing opens', await twice('ArrowLeft') === 0); }
  await ev(async () => { const m = await import('/tv/js/highlights.js'); m.forget(); });
  slowBy = 0;
  list = [vid('cut', 3), vid('long', 4, { longer: true, seconds: 1860 })];
  await openOn(); await p.waitForTimeout(700);
  const rows = () => ev(() => [...document.querySelectorAll('.ctxmenu .lr, .lr')].filter((x) => x.offsetParent && /ighlights ·|Extended ·/.test(x.textContent)).map((x) => x.textContent.trim()));
  let r = await rows();
  check('two cuts: he picks, with their lengths', r.length === 2 && /17 min/.test(r[0]) && /31 min/.test(r[1]), r);
  await shot('two-cuts');
  await ev(() => [...document.querySelectorAll('.lr')].filter((x) => x.offsetParent && /Extended/.test(x.textContent)).pop().click());
  o = await last(); check('the longer one opens', o.join() === link('https://www.youtube.com/watch?v=long_______'), o);
  await p.waitForTimeout(600);
  // the shield: the button is there, the lengths (a long one means overtime) are not, and the score stays hidden
  await ev((id) => { GM.setShield('all'); const s = JSON.parse(localStorage.getItem('tuner.nbaSeen')); s.upTo = Date.now() - 48 * 3600e3; s.ids = []; localStorage.setItem('tuner.nbaSeen', JSON.stringify(s)); });
  await p.reload();
  await until(() => ev(async (id) => { window.GM = await import('/tv/js/games.js'); window.HL = await import('/tv/js/highlights.js'); return window.__tunerTest?.state().acc && !!GM.gameById(id); }, G));
  await ev((id) => { const g = GM.gameById(id); g.date = Date.now() - 12 * 3600e3; GM.holdGame(g); }, G);
  await goGame(G);
  check('hidden: the score isn\'t shown, Highlights is', await ev((id) => GM.show(GM.gameById(id)).hidden, G) && await p.locator(btn).filter({ visible: true }).count() === 1);
  await shot('hidden');
  const two = list; list = []; await openOn(); await p.waitForTimeout(900);
  check('hidden and no video known: it asks before a search that may show the score', !opened.length && await ev(() => [...document.querySelectorAll('[data-act="yes"]')].some((x) => x.offsetParent && /Search YouTube/.test(x.textContent))), opened);
  await shot('hidden-ask');
  check('hidden, no video yet: the page\'s note has it, with the time', await ev((id) => { const n = HL.highlightsNote(GM.gameById(id)); return n?.line === 'Highlights not up yet' && /^\d\d:\d\d$/.test(n.at); }, G));
  await ev(() => [...document.querySelectorAll('[data-act="no"]')].filter((x) => x.offsetParent).pop().click()); await p.waitForTimeout(500);
  check('Not now: nothing opens', !opened.length);
  list = two;
  await openOn(); await p.waitForTimeout(700);
  r = await rows();
  check('hidden: no lengths', r.length === 2 && !r.some((x) => /min/.test(x)), r);
  await shot('hidden-two-cuts');
  // he opens it: the score stays hidden, and Reveal is offered beside it (it asks); a lookup that fails can be tried again
  const seen = () => ev(() => [...document.querySelectorAll('[data-act="reveal"], [data-gact="reveal"]')].some((x) => x.offsetParent));
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  check('hidden: not opened yet', await ev((id) => !HL.highlightsOpened(GM.gameById(id)), G));
  list = [vid('cut', 3)]; await openOn(); await p.waitForTimeout(900);
  check('hidden, the first time: YouTube may show scores, said once', !opened.length && await ev(() => [...document.querySelectorAll('[data-act="yes"]')].filter((x) => x.offsetParent).pop()?.textContent === 'Open YouTube'));
  await ev(() => [...document.querySelectorAll('[data-act="yes"]')].filter((x) => x.offsetParent).pop().click()); await last();
  await openOn(); o = await last();
  check('hidden, its own video: it opens, and Rapt knows he has', o.join() === link('https://www.youtube.com/watch?v=cut________') && await ev((id) => HL.highlightsOpened(GM.gameById(id)), G) && await seen(), o);
  down = true; await openOn(); await p.waitForTimeout(900);
  const asks = (re) => ev((s) => [...document.querySelectorAll('[data-act="yes"], [data-act="alt"]')].filter((x) => x.offsetParent).map((x) => x.textContent).join() === s, re);
  check('hidden and the lookup failed: Search YouTube or Try again', !opened.length && await asks(which === 'tv' ? 'Try again,Search YouTube' : 'Search YouTube,Try again'));
  await shot('hidden-failed');
  down = false; await ev(() => [...document.querySelectorAll('[data-act="yes"]')].filter((x) => x.offsetParent).pop().click()); o = await last();
  check('Try again: it opens', o.join() === link('https://www.youtube.com/watch?v=cut________'), o);
  check('hidden: still hidden after', await ev((id) => GM.show(GM.gameById(id)).hidden, G));
  // the NBA tab: your team's last game leads with it too, and the card's menu has it
  await ev(() => { const s = JSON.parse(localStorage.getItem('tuner.settings') || '{}'); s.nbaTeam = 'MIL'; s.shield = 'off'; localStorage.setItem('tuner.settings', JSON.stringify(s)); });
  await p.reload(); await until(() => ev(() => window.__tunerTest?.state().acc)); await p.waitForTimeout(1500);
  await ev((w) => (w === 'tv' ? window.__tunerTest.go('nba') : import(`/${w}/ui.js`).then((r) => r.go('nba'))), which);
  const hero = which === 'tv' ? '.hero-plate [data-act="highlights"]' : '[data-hero="highlights"]';
  await until(async () => await p.locator(hero).filter({ visible: true }).count(), 8000);
  check('the NBA tab\'s big card has it', await p.locator(hero).filter({ visible: true }).count() === 1);
  await shot('nba');
  list = [vid('cut', 3)]; await press(hero);
  check('and it opens', (await last()).length === 1);
  // a provider that keeps no recordings: Highlights is the main button, and nothing offers a replay that can't be there
  await p.route(/get_live_streams/, async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace(/"tv_archive":1/g, '"tv_archive":0') }); });
  await ev(() => { indexedDB.databases?.().then((l) => l.forEach((d) => indexedDB.deleteDatabase(d.name))); });
  await p.reload(); await until(() => ev(() => window.__tunerTest?.state().acc)); await p.waitForTimeout(1500);
  await ev((w) => (w === 'tv' ? window.__tunerTest.go('nba') : import(`/${w}/ui.js`).then((r) => r.go('nba'))), which);
  const lead = which === 'tv' ? '.hero-plate .btn' : '.nb-hero .pill';
  await until(async () => /Highlights on YouTube/.test(await ev((s) => [...document.querySelectorAll(s)].find((x) => x.offsetParent)?.textContent, lead)), 8000);
  const heroText = await ev((s) => { const b = [...document.querySelectorAll(s)].find((x) => x.offsetParent); return [b?.textContent, b?.parentElement.textContent]; }, lead);
  check('no recordings: Highlights leads, no channel to pick', /Highlights on YouTube/.test(heroText[0]) && !/Pick the channel|Watch from tip-off/.test(heroText[1]), heroText);
  await shot('no-recordings');
  // the main button doesn't promise a video that isn't there: it checks again, and is Highlights once the video is up
  const label = () => ev((x) => [...document.querySelectorAll(x)].filter((n) => n.offsetParent).pop()?.textContent.trim(), btn);
  await ev(() => { localStorage.setItem('tuner.nbaSeen', JSON.stringify({ upTo: Date.now() - 48 * 3600e3, ids: [] })); });
  await p.reload(); await until(() => ev(async (id) => { window.GM = await import('/tv/js/games.js'); window.HL = await import('/tv/js/highlights.js'); return window.__tunerTest?.state().acc && !!GM.gameById(id); }, G));
  await ev((id) => { GM.setShield('all'); const g = GM.gameById(id); g.date = Date.now() - 12 * 3600e3; GM.holdGame(g); }, G); list = []; await ev(() => HL.forget()); await goGame(G);
  check('no video: the main button is Check again', await until(async () => await label() === 'Check again', 9000), await label());
  await press(btn); await p.waitForTimeout(250); check('it says that it is checking', await label() === 'Checking…', await label());
  await p.waitForTimeout(900); check('still none: no question, nothing opens', !opened.length && await label() === 'Check again', await label());
  await press('[data-act="hlsearch"], [data-gact="hlsearch"]'); await p.waitForTimeout(200); await ev(() => [...document.querySelectorAll('[data-act="yes"]')].filter((x) => x.offsetParent).pop()?.click()); await p.waitForTimeout(300);
  check('Search YouTube asks first, and a second quick press is no answer', !opened.length && await ev(() => [...document.querySelectorAll('[data-act="yes"]')].some((x) => x.offsetParent)));
  await p.waitForTimeout(300); await ev(() => [...document.querySelectorAll('[data-act="no"]')].filter((x) => x.offsetParent).pop().click()); await p.waitForTimeout(500);
  list = [vid('cut', 3)]; await press(btn); await p.waitForTimeout(1100);
  check('it is up now: the button is Highlights again, and nothing opened by itself', !opened.length && await label() === 'Highlights on YouTube', await label());
  check('no page errors', !errs.length, errs);
  await b.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
