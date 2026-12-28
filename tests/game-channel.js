// PW=<playwright> node tests/game-channel.js desktop|phone <outdir>: Play on a game opens the channel that has it.
// The provider's list is this test's own: numbered channels that are renamed or made when a game starts, one that still
// has yesterday's game in its name, dead ones. Start tests/tv/serve.sh first. (Windows' mpv is tests/desktop/stub.js,
// made to fail where the link does.) The choice itself is shared with the TV: tests/feedrank-test.js, games.js, player.js.
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const fs = require('fs');
const which = process.argv[2] || 'desktop', out = process.argv[3] || '/tmp/game-channel', H = 'http://127.0.0.1:8899';
fs.mkdirSync(out, { recursive: true });
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(64)} ${ok ? '' : JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security', '--autoplay-policy=no-user-gesture-required'], ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}) });
  const ctx = await b.newContext(which === 'phone' ? { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1456, height: 780 } });
  const p = await ctx.newPage(), errs = [], asked = [], opened = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const cors = { 'access-control-allow-origin': '*' };
  // the provider
  const cats = [['1', 'US | SPORTS'], ['2', 'US | NBA GAMES'], ['3', 'US | NEWS']].map(([category_id, category_name]) => ({ category_id, category_name }));
  const ch = (stream_id, name, category_id) => ({ stream_id, name, category_id, num: stream_id - 2000, stream_type: 'live', stream_icon: '' });
  let list = [ch(2001, 'NBA 01: Memphis Grizzlies @ Los Angeles Lakers 4K', '2'), ch(2002, 'NBA 02', '2'), ch(2010, 'US: Memphis Grizzlies 4K', '1'), ch(2011, 'US: ESPN HD', '1'), ch(2020, 'CNN', '3')];
  const dead = new Set(), clips = new Set();
  let down = false;
  await p.route((u) => u.href.startsWith(`${H}/player_api.php`), (r) => {
    const q = new URL(r.request().url()).searchParams, a = q.get('action'), cat = q.get('category_id');
    if (down) return r.abort();
    if (a === 'get_live_categories') return r.fulfill({ json: cats, headers: cors });
    if (a === 'get_live_streams') { asked.push(cat || 'all'); return r.fulfill({ json: list.filter((x) => !cat || x.category_id === cat), headers: cors }); }
    if (/epg|table/.test(a || '')) return r.fulfill({ json: { epg_listings: [] }, headers: cors });
    return r.continue();
  });
  await p.route(/\/live\/demo\/demo\/\d+\.(ts|m3u8)/, (r) => {
    const id = +/(\d+)\.\w+$/.exec(new URL(r.request().url()).pathname)[1];
    opened.push(id);
    if (down || dead.has(id)) return r.fulfill({ status: 404, body: '', headers: cors });
    return which === 'phone' ? r.continue({ url: `${H}/live/demo/demo/1000.m3u8` }) : r.fulfill({ status: 200, body: clips.has(id) ? 'clip' : 'ok', headers: cors });
  });
  // the Grizzlies at the Warriors, on now
  if (which === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
  await p.addInitScript(([H, w]) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
    if (w !== 'desktop') return;
    const subs = new Set(), mpv = window.tuner.mpv, on = mpv.onEvent, load = mpv.load;
    mpv.onEvent = (f) => { subs.add(f); return on(f); };
    mpv.load = async (id, o) => {
      const res = await fetch(o.url);
      if (!res.ok) { setTimeout(() => subs.forEach((f) => f({ id, type: 'end-file', reason: 'error', error: 'mpv could not open the stream (loading failed).' })), 50); return { ok: true }; }
      if (await res.text() === 'clip') setTimeout(() => subs.forEach((f) => f({ id, type: 'end-file', reason: 'eof' })), 1500);
      return load(id, o);
    };
  }, [H, which]);
  const ev = (f, a) => p.evaluate(f, a);
  const until = async (f, ms = 15000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => null); if (v) return v; await p.waitForTimeout(150); } return v; };
  await p.goto(`http://127.0.0.1:8777/${which}.html`);
  await p.evaluate(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 }))); await p.click('[data-act="noacct"]'); await p.click('[data-act="hubtv"]');
  await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo'); await p.click('#siGo');
  await until(() => ev(() => window.__tunerTest?.state().acc));
  const G = '401909850';
  await until(() => ev(async (id) => { window.GM = await import('/tv/js/games.js'); window.PL = await import('/tv/js/player.js'); window.CA = await import('/tv/js/catalog.js'); return !!GM.gameById(id) && !!CA.catalog.live; }, G));
  const st = () => ev(() => { const c = PL.ctx.cur; return c && { id: +c.items[c.index].id, name: c.items[c.index].name, game: c.game?.id || '', tried: c.game?.tried, linked: GM.watch.gameId }; });
  const playing = () => ev((w) => !!(w === 'phone' ? window.__phonePlayer.state() : window.__tunerTest.state().player)?.playing, which);
  const at = (id, ms) => until(async () => { const s = await st(); return s?.id === id && await playing() ? s : null; }, ms);
  const stop = async () => { await ev(() => window.TUNER_NATIVE.player.stop()); await until(async () => !(await st())); opened.length = 0; asked.length = 0; };
  // a few minutes later: what was asked and found before is old
  const later = () => ev(() => { const d = Date.now; window.__skew = (window.__skew || 0) + 6 * 60e3; const o = window.__now ||= d.bind(Date); Date.now = () => o() + window.__skew; });
  const play = () => ev((id) => { PL.playGame(GM.gameById(id)); }, G);

  // the channel picked for the team last week is a numbered one that has another game in its name now
  await ev(() => GM.setTeamChannel('MEM', '2001'));
  await ev((id) => GM.findFeeds(GM.gameById(id)), G);
  check('before the game\'s channel is there: the team\'s own, not the old pick', await ev((id) => GM.bestChannel(GM.gameById(id))?.id, G) === '2010', await ev((id) => GM.feedsNow(GM.gameById(id)).map((f) => f.ch.name), G));

  // the game starts: one channel is renamed for it, one is made; the renamed one is dead
  list = [list[0], ch(2002, 'NBA 02: Memphis Grizzlies @ Golden State Warriors FHD', '2'), ch(2003, 'NBA 03: Grizzlies @ Warriors HD', '2'), ...list.slice(2)];
  dead.add(2002);
  await later(); asked.length = 0; opened.length = 0;
  await play();
  const a = await at(2003);
  check('Play finds the new channels, passes the dead one and plays', a, await st());
  check('only the game groups were asked for, not the whole list', asked.length && !asked.includes('all'), asked);
  check('the dead one was tried first (better picture), then the other', opened[0] === 2002 && opened.at(-1) === 2003 && !opened.includes(2001) && !opened.includes(2010), opened);
  check('the player has the game on it', a?.linked === G, a);
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/${which}-handed-over.png` });
  await stop();
  await play(); await at(2003);
  check('Play again: straight to the one that works', opened.every((x) => x === 2003), opened);

  // he zaps to another of the game's channels: that one from then on; to any other channel: no game hand-over there
  dead.clear();
  await ev(() => window.TUNER_NATIVE && PL.playerCommand?.('tune', '2010'));
  await until(async () => (await st()).id === 2010);
  check('his own switch to another of the game\'s channels is kept', (await st()).game === G, await st());
  await stop();
  await play(); await until(async () => (await st())?.id);
  check('and the one he left at once isn\'t the first any more', (await st()).id !== 2003, await st());
  await stop();

  if (which === 'desktop') {   // a clip in place of the channel, over and over
    await ev(() => localStorage.removeItem(Object.keys(localStorage).find((k) => /gameFeeds/.test(k))));
    await later(); clips.add(2002);
    await play();
    check('a short clip that keeps ending: the next channel', await at(2003, 20000), await st());
    clips.clear(); await stop();
  }

  // every channel dead: it says so and stops trying; the provider down: it doesn't run through the channels
  await ev(() => localStorage.removeItem(Object.keys(localStorage).find((k) => /gameFeeds/.test(k))));
  [2001, 2002, 2003, 2010].forEach((x) => dead.add(x));
  await later(); opened.length = 0;
  await play();
  await p.waitForTimeout(9000);
  check('all dead: each of the game\'s channels once or twice, then the message', [2002, 2003, 2010].every((x) => opened.includes(x)) && opened.length <= 7 && !opened.includes(2001), opened);
  await p.screenshot({ path: `${out}/${which}-none.png` });
  const n = opened.length; await p.waitForTimeout(2500);
  check('and it has stopped trying', opened.length === n, opened);
  await stop();
  down = true;
  await play(); await p.waitForTimeout(5000);
  check('the provider down: only one channel is tried', new Set(opened).size <= 1, opened);
  check('no page errors', !errs.length, errs);
  console.log(bad ? `${bad} failed` : 'all passed');
  await b.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
