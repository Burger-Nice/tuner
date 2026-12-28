// The faults found in the bug hunt of 25 Dec 2026 (NEXT.md), each played through as it went wrong, so none comes back.
// Run: tests/tv/serve.sh first (phone: also the built app on 8779, node scripts/build-web.js phone), then
// node tests/hunt-fixes.js desktop|phone|tv <outdir>
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const MODE = process.argv[2] || 'desktop', out = path.resolve(process.argv[3] || '.tmp/hunt-fixes');
const H = 'http://127.0.0.1:8899';
const URLS = { desktop: process.env.DESKTOP_URL || 'http://127.0.0.1:8777/desktop.html', phone: process.env.PHONE_URL || 'http://127.0.0.1:8779/index.html', tv: 'http://127.0.0.1:8777/tv.html' };
require('fs').mkdirSync(out, { recursive: true });
let bad = 0;
const check = (name, ok, d = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(74)} ${ok ? '' : (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 300)}`); };

// ---------- the TV's native player, as TunerPlayerPlugin.play keeps a list by its key ----------
const TV_NATIVE = () => {
  let list = null, session = 0;
  const evs = [];
  window.__plays = [];
  window.__emit = (e) => evs.forEach((f) => f({ session, ...e }));
  const none = async () => ({});
  window.TUNER_NATIVE = { platform: 'android', ready: Promise.resolve({}), info: () => ({}), version: async () => '0', updates: { status: () => ({ state: 'idle' }), onStatus() {}, check() {} }, sfx: { load: none, play: none },
    player: {
      play: async (o) => {
        if (o.entries) list = { key: o.key, entries: o.entries }; else if (list?.key !== o.key) throw new Error('Send the list again.');
        const e = list.entries[o.index];
        window.__plays.push(Array.isArray(e) ? { id: String(e[0]) } : { id: e.id, startAt: e.startAt });
        return { ok: true, session: ++session };
      },
      stop: none, command: none, onEvent: (f) => evs.push(f),
    },
    onBack() {}, onResume() {}, exit() {}, reports: async () => {}, lastCause: async () => null, lastPlay: none, diag: {}, phone: { onEvent() {}, start: none, stop: none }, secret: { get: async () => null, set: none, clear: none } };
};

(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext(MODE === 'phone' ? { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36' } : { viewport: MODE === 'tv' ? { width: 960, height: 540 } : { width: 1456, height: 860 } });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), sleep = (ms) => p.waitForTimeout(ms);
  const until = async (f, a, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await sleep(100); } return false; };
  const key = async (k, wait = 300) => { await p.keyboard.press(k); await sleep(wait); };
  if (MODE === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop', 'stub.js') });
  if (MODE === 'tv') await p.addInitScript(TV_NATIVE);
  await p.addInitScript((H) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api`, ratingsUrl: `${H}/ratings.json`, tmdbBase: `${H}/tmdb/3`, tmdbImg: `${H}/tmdb-img` })) if (!localStorage.getItem(`tuner.${k}`)) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
  }, H);
  await p.goto(URLS[MODE]);
  if (MODE === 'tv') { await require('./tv/signin.js')({ p, key: async (k, n = 1, w = 150) => { for (let i = 0; i < n; i++) await key(k, w); } }); await sleep(2500); } else {
    await p.evaluate(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 }))); await p.click('[data-act="noacct"]'); await p.click('[data-act="hubtv"]'); await p.waitForSelector('#siServer');
    await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo'); await p.click('#siGo');
    await p.waitForSelector('[data-act="done"]', { timeout: 15000 }); await p.click('[data-act="done"]'); await sleep(1200);
  }
  await ev(async () => {
    const C = await import('/tv/js/catalog.js');
    window.__ch = (await C.ensure('live')).items.filter((c) => !c._sep);
    window.__evs = []; window.TUNER_NATIVE.player.onEvent((e) => window.__evs.push(e));
  });
  await { desktop, phone, tv }[MODE]({ p, ev, sleep, until, key });
  check('no page errors', !errs.length, errs.slice(0, 3));
  await p.screenshot({ path: `${out}/${MODE}.png` });
  await b.close();
  console.log(bad ? `${bad} failed` : `hunt-fixes ${MODE}: ok`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

// ---------- both players: the list a channel is played from, a group picked in the player, the title page ----------
async function lists({ ev, sleep }, playing) {
  const play = (i) => ev(async (i) => { const l = window.__ch.slice(0, 30); await (await import('/tv/js/player.js')).playLive(l[i], l, 'All channels'); return String(l[i].id); }, i);
  await play(1); await sleep(700);
  await ev(async () => { window.TUNER_NATIVE.player.command(['ring', JSON.stringify({ name: 'Another group', entries: window.__ch.slice(10, 20).map((c) => [c.id, c.name, c.num, '', c.sources[0].url]) })]); });
  await sleep(300);
  await ev(() => window.TUNER_NATIVE.player.stop()); await sleep(500);
  const want = await play(1); await sleep(700);
  check('after a group picked in the player, a channel of the first list is itself', (await playing()) === want, { want, got: await playing() });
  await ev(() => window.TUNER_NATIVE.player.stop()); await sleep(500);
}
// (a series of the provider, its first episode part-way)
const openSeries = (ev) => ev(async () => {
  const C = await import('/tv/js/catalog.js'), st = await import('/tv/js/state.js');
  const c = await C.ensure('series'), t = c.titles[0], d = await st.S.src.seriesInfo({ id: t.versions[0].id, name: t.name, poster: '' });
  const e = d.seasons[0].eps[0];
  st.recordProgress(e, 600, 2400, true);
  window.__was = window.__was || window.TUNER_NATIVE.player.play; window.__plays = [];
  window.TUNER_NATIVE.player.play = (o) => { window.__plays.push(o); return window.__was(o); };
  window.__tunerTest.push('detail', { title: t });
  return `episode:${e.id}`;
});
const started = (ev) => ev(() => { const e = window.__plays.at(-1)?.entries?.[0]; return e ? { id: e.id, startAt: e.startAt } : null; });

// ---------- Windows ----------
async function desktop(x) {
  const { p, ev, sleep, until, key } = x;
  const mpvs = () => ev(() => [...window.__stub.inst.entries()].map(([id, s]) => ({ id, url: s.url.split('/').pop().split('.')[0], mute: s.mute })));
  const player = () => ev(() => window.__tunerTest.state().player);
  const mv = () => ev(() => window.__tunerTest.mv.testState());
  const stop = async () => { await ev(() => { window.__tunerTest.mv.close({ keepAudio: false }); return window.TUNER_NATIVE.player.stop(); }); await sleep(400); };
  await lists(x, async () => (await mpvs())[0]?.url || '');

  // Multiview: mpv takes half a second to start
  await ev(() => { const m = window.tuner.mpv, c = m.create; m.create = async (id, o) => { await new Promise((r) => setTimeout(r, 500)); return c(id, o); }; });
  await ev(async () => { await window.__tunerTest.mv.open(); window.__tunerTest.mv.addChannel(window.__ch[0]); window.__tunerTest.mv.addChannel(window.__ch[1]); });
  await sleep(1800);
  let l = await mpvs();
  check('two channels added quickly are two tiles, one with sound', l.length === 2 && l.filter((s) => !s.mute).length === 1 && (await mv()).slots.filter((s) => s.kind === 'ch').length === 2, l);
  await ev(() => window.__tunerTest.mv.addChannel(window.__ch[0])); await sleep(900);
  check('a channel that is in already isn\'t opened twice', (await mpvs()).length === 2, await mpvs());
  await stop();
  check('leaving stops them all', !(await mpvs()).length, await mpvs());
  await ev(async () => { await window.__tunerTest.mv.open(); window.__tunerTest.mv.addChannel(window.__ch[0]); }); await sleep(150);
  await ev(() => window.__tunerTest.mv.close({ keepAudio: false })); await sleep(1200);
  check('leaving while a tile starts leaves nothing playing', !(await mpvs()).length, await mpvs());
  await ev(async () => { await window.__tunerTest.mv.open(); await window.__tunerTest.mv.addChannel(window.__ch[0]); window.__stub.action({ kind: 'tune', id: window.__ch[2].id }); }); await sleep(1500);
  l = await mpvs();
  check('Watch from a reminder: the player alone, Multiview closed', !(await mv()) && l.length === 1 && l[0].url === await ev(() => String(window.__ch[2].id)), l);
  await stop();
  await ev(async () => {
    const { S } = await import('/tv/js/state.js'), o = S.src.login.bind(S.src);
    window.__login = o; S.src.login = async () => { const d = await o(); Object.assign(d.user_info, { max_connections: '1', active_cons: '0' }); return d; };
    await (await import('/desktop/streams.js')).streams(true);
    await window.__tunerTest.mv.open(); await window.__tunerTest.mv.addChannel(window.__ch[0]); await window.__tunerTest.mv.addChannel(window.__ch[1]);
  });
  await sleep(300);
  check('a provider with one stream: one tile, never two', (await mpvs()).length === 1 && await ev(() => !document.querySelector('.mv-head [data-act="add"]')), await mpvs());
  await stop();
  await ev(async () => { const { S } = await import('/tv/js/state.js'); S.src.login = window.__login; await (await import('/desktop/streams.js')).streams(true); });

  // mpv stops by itself
  const live = (i) => ev(async (i) => { (await import('/tv/js/player.js')).playLive(window.__ch[i], window.__ch, 'All channels'); }, i);
  await live(0); await sleep(1300);
  await ev(() => { window.__stub.log.length = 0; const id = [...window.__stub.inst.keys()][0]; window.__stub.inst.delete(id); window.__stub.event(id, { type: 'exit', code: 1, error: '' }); }); await sleep(300);
  check('mpv stopped: said, and its window is taken away', !!(await player()).err && await ev(() => window.__stub.log.some((e) => e[0] === 'quit')), await player());
  await ev(() => document.querySelector('[data-act="retry"]').click()); await sleep(1300);
  check('Try again starts a new one', (await player()).playing && (await mpvs()).length === 1, await player());

  // a page opened from inside the player
  await key('Control+k'); await p.fill('#pal-q', 'Saved'); await sleep(400); await key('Enter', 700);
  check('a page picked in the palette shows: the channel goes to the mini player', await ev(() => window.__tunerTest.state().screen === 'saved' && document.getElementById('dk-player').hidden && window.__stub.log.filter((e) => e === 'mini-open').length === 1), await ev(() => window.__tunerTest.state().screen));
  await ev(() => window.__tunerTest.mv.open()); await sleep(500);
  check('Multiview stops the mini player', !(await mpvs()).length, await mpvs());
  await stop();

  // episodes: Stay here, and the list
  const show = () => ev(async (u) => { window.__evs = []; await window.TUNER_NATIVE.player.play({ mode: 'vod', index: 0, entries: [1, 2, 3].map((n) => ({ id: `episode:${n}`, url: `${u}/${n}.mp4`, title: 'Show', sub: `S1 · E${n}`, startAt: 0 })) }); }, `${H}/addon-media/k`);
  const at = (t) => ev((t) => { [...window.__stub.inst.values()][0].t = t; }, t);
  await show(); await sleep(1300);
  await at(1290); await until(() => document.querySelector('[data-act="upstay"]'));
  await ev(() => document.querySelector('[data-act="upstay"]').click()); await at(400); await sleep(500);
  await key('Enter', 500);
  check('after Stay here, Enter doesn\'t go to the next episode', /\/1\.mp4/.test((await player()).url), await player());
  const pick = async (i) => { await ev(() => window.__tunerTest.player.key('p-eps', {})); await sleep(300); await ev((i) => [...document.querySelectorAll('.lr[data-act]')].filter((e) => /S1 · E/.test(e.textContent))[i].click(), i); await sleep(900); };
  await pick(1); await pick(0);
  const t = await ev(() => [...window.__stub.inst.values()][0].t);
  check('an episode left and picked again goes on from its place', /\/1\.mp4/.test((await player()).url) && t > 390 && t < 420, { t, url: (await player()).url });
  await stop();

  // Start over, and a title page left while the add-ons are asked
  const id = await openSeries(ev); await until(() => document.querySelectorAll('.pg-detail .ep').length > 1); await sleep(500);
  await ev(() => document.querySelector('.pg-detail .act [data-act="more"]').click()); await sleep(400);
  await ev(() => [...document.querySelectorAll('button')].find((e) => /^Start over/.test(e.textContent.trim())).click()); await sleep(900);
  let s = await started(ev);
  check('Start over on a series starts over', s?.id === id && !s.startAt, s);
  await stop();

  // Back returns to where each page was
  const where = () => ev(() => document.querySelector('.pg-home').scrollTop);
  await ev(() => window.__tunerTest.go('home')); await until(() => { const h = document.querySelector('.pg-home'); return h.scrollHeight > h.clientHeight + 200; }); await sleep(800);
  await ev(() => { document.querySelector('.pg-home').scrollTop = 180; });
  const y = await where();
  await ev(() => window.__tunerTest.go('account')); await sleep(300);
  await ev(() => window.__tunerTest.push('team', { abbr: 'LAL' })); await sleep(300);
  await ev(() => window.__tunerTest.back()); await ev(() => window.__tunerTest.back()); await sleep(500);
  check('Back returns to the place in the list', y > 0 && Math.abs(await where() - y) < 5, { y, now: await where() });
}

// ---------- iPhone ----------
async function phone(x) {
  const { ev, sleep, until } = x;
  await lists(x, () => ev(() => (/\/(\d+)\.m3u8/.exec(window.__phonePlayer.state()?.url || '') || [])[1] || ''));
  const close = async () => { await ev(() => window.__phonePlayer.close()); await sleep(500); };
  const id = await openSeries(ev); await until(() => document.querySelector('[data-screen="detail"] .ep')); await sleep(500);
  await ev(() => document.querySelector('[data-screen="detail"] [data-act="more"]').click()); await sleep(400);
  await ev(() => [...document.querySelectorAll('#ph-sheets .lr')].find((e) => /Start over/.test(e.textContent)).click()); await sleep(900);
  const s = await started(ev);
  check('Start over on a series starts over', s?.id === id && !s.startAt, s);
  await close();

  // the programme that was on has ended
  await ev(async (L) => { await window.TUNER_NATIVE.player.play({ mode: 'live', index: 0, entries: [['990001', 'One', 1, '', L]] }); }, `${H}/live/demo/demo/1000.m3u8`); await sleep(300);
  await ev(() => { window.TUNER_NATIVE.player.command(['meta', JSON.stringify({ 990001: { now: 'Old programme', start: Date.now() - 7200e3, end: Date.now() + 1500 } })]); window.__evs = []; });
  const real = await ev(() => { const o = Date.now; window.__now = o; Date.now = () => o() + 90e3; return true; });   // (a minute and a half later)
  check('when the programme ends, what is on now is asked for again', real && await until(() => window.__evs.some((e) => e.type === 'need-meta' && e.ids.includes('990001')), null, 4000));
  await ev(() => { Date.now = window.__now; });
  await close();

  // Next episode, and no answer
  await ev(async (H) => { window.__evs = []; await window.TUNER_NATIVE.player.play({ mode: 'vod', index: 0, entries: [{ id: 'episode:tt9:1:1', url: `${H}/addon-media/k/bear-film.mp4`, title: 'Show', sub: 'S1 E1', mime: 'video/mp4', filename: 'a.mp4' }] }); }, H);
  await until(() => window.__phonePlayer.state()?.playing); await ev(() => window.__phonePlayer.act('next')); await sleep(300);
  await ev(() => { const o = window.__now; Date.now = () => o() + 40e3; });
  check('Next episode without an answer says so', await until(() => /No answer from your add-ons/.test(document.querySelector('.pv-tag')?.textContent || ''), null, 4000), await ev(() => document.querySelector('.pv-tag')?.textContent));
  await ev(() => { Date.now = window.__now; });
  await close();

  // Subtitles off belongs to that film
  const srt = '1\n00:00:00,000 --> 00:20:00,000\nHELLO LINE\n';
  const film = async (id, f) => {
    await ev(async ([H, id]) => { await window.TUNER_NATIVE.player.play({ mode: 'vod', index: 0, subs: { mode: 'always', langs: ['en'], shown: ['en'] }, entries: [{ id: `movie:${id}`, url: `${H}/addon-media/k/bear-film.mp4`, title: id, mime: 'video/mp4', filename: 'a.mp4' }] }); }, [H, id]);
    await until(() => window.__phonePlayer.state()?.playing);
    await ev(([f, srt]) => window.TUNER_NATIVE.player.command(['subs', JSON.stringify({ title: f, files: [{ id: f, lang: 'English', text: srt }], pick: { source: 'opensubtitles', id: f } })]), [f, srt]);
    return until(() => /HELLO/.test(window.__phonePlayer.state()?.subs || ''), null, 4000);
  };
  await film('tt1', 'f1');
  await ev(() => window.__phonePlayer.subs()); await sleep(400);
  await ev(() => [...document.querySelectorAll('#ph-sheets .lr')].find((e) => /Subtitles off/.test(e.textContent)).click()); await sleep(300);
  await close();
  check('subtitles turned off in one film are on in the next', await film('tt2', 'f2'));
  await close();
}

// ---------- the TV ----------
async function tv({ p, ev, sleep, until, key }) {
  const last = () => ev(() => window.__plays.at(-1) || null), exit = async () => { await ev(() => window.__emit({ type: 'exit' })); await sleep(3200); };   // (the same title pressed again within 3 s counts once)
  // Saved in another order, with the same first and last channel
  const got = await ev(async () => {
    const P = await import('/tv/js/player.js'), l = window.__ch.slice(0, 4);
    await P.playLive(l[0], l, 'Favourites'); window.__emit({ type: 'exit' }); await new Promise((r) => setTimeout(r, 300));
    const m = [l[0], l[2], l[1], l[3]]; await P.playLive(m[1], m, 'Favourites');
    return { want: String(l[2].id), got: window.__plays.at(-1).id };
  });
  check('Saved in another order: the channel pressed is the one that plays', got.want === got.got, got);
  await exit();

  // Search's top result: the copy he is part-way through
  const v = await ev(async () => {
    const C = await import('/tv/js/catalog.js'), st = await import('/tv/js/state.js'), c = await C.ensure('movie');
    const t = c.titles.find((x) => x.versions?.length === 1 && /^[A-Z][a-z]{4,}/.test(x.name));
    t.versions.push({ ...t.versions[0], id: `${t.versions[0].id}9`, name: `DE: ${t.name}`, url: `${t.versions[0].url}?de` });
    const other = t.versions.find((x) => x !== C.defaultVersion(t)); st.recordProgress(other, 1800, 6000, true);
    return { name: t.name, id: `movie:${other.id}` };
  });
  await ev(() => window.__tunerTest.go('search', {})); await sleep(1000);
  await p.keyboard.type(v.name.split(' ')[0], { delay: 30 });
  if (await until(() => document.querySelector('[data-res^="p:"]'))) { await sleep(1200); await ev(() => document.querySelector('[data-res^="p:"]').focus()); const n = await ev(() => document.querySelector('[data-res^="p:"]').textContent); await key('Enter', 900); if (n.includes(v.name)) check('Search\'s Play goes on with the copy he is watching', (await last())?.id === v.id && (await last()).startAt > 0, [await last(), v]); else check('Search\'s top result is the film typed', false, n); } else check('Search has a top result', false);
  await exit();

  // marked watched, never played: its page
  await ev(async () => { const A = await import('/tv/js/actions.js'); window.__n = window.__plays.length; await A.resumeItem({ kind: 'movie', id: 'tt9000001', name: 'The Quiet Harbour', _title: 'The Quiet Harbour', year: 2023 }); }); await sleep(600);
  check('a film only marked watched opens its page, not an empty player', await ev(() => window.__plays.length === window.__n && import('/tv/js/router.js').then((r) => r.current() === 'detail' || /couldn't find/.test(document.body.textContent))));

  // one page for two presses, none after leaving
  const st = await ev(async () => {
    const SH = await import('/tv/js/shelves.js'), R = await import('/tv/js/router.js'), C = await import('/tv/js/catalog.js');
    await C.ensure('movie'); R.go('saved');
    const it = { kind: 'movie', id: 'tt0111161', imdb: 'tt0111161', name: 'The Shawshank Redemption', year: 1994 };
    await Promise.all([SH.openItem(it), SH.openItem(it)]); const two = R.nav.stack.length;
    R.go('saved'); const q = SH.openItem({ ...it, id: 'tt0068646', imdb: 'tt0068646' }); R.go('live'); await q;
    return { two, left: R.current() };
  });
  check('a title pressed twice opens once, and not after leaving', st.two === 1 && st.left === 'live', st);

  // removed from Home, then played again
  const home = await ev(async () => {
    const S = await import('/tv/js/state.js'), Hp = await import('/tv/js/homeplan.js'), P = await import('/tv/js/player.js');
    const it = { kind: 'movie', id: '777001', name: 'A Film', url: 'http://127.0.0.1:8899/movie/demo/demo/1.mp4' }, on = () => Hp.startedNow().some((x) => x.item.id === it.id);
    S.recordProgress(it, 600, 6000, true); const a = on(); Hp.removeFromHome(it); const b = on(); await P.playVod(it); return [a, b, on()];
  });
  check('removed from Continue watching, it is back once it is played again', home.join() === 'true,false,true', home);
  await exit();

  // the last episode watched, with a Special first
  await p.route(/action=get_series_info/, async (r) => {
    const a = await r.fetch(), j = await a.json(), s1 = j.episodes['1'] || Object.values(j.episodes)[0];
    j.episodes = { 0: [{ id: '999001', season: 0, episode_num: 1, title: 'Behind the scenes', container_extension: 'mp4', info: {} }], 1: s1.slice(0, 2).map((e) => ({ ...e, season: 1 })) };
    await r.fulfill({ response: a, json: j });
  });
  await ev(async () => { const C = await import('/tv/js/catalog.js'), A = await import('/tv/js/actions.js'); window.__t = (await C.ensure('series')).titles.filter((t) => !t._sep).at(-1); A.openDetail(window.__t); }); await sleep(1800);
  const first = await ev(async () => {
    const S = await import('/tv/js/state.js'), A = await import('/tv/js/actions.js'), eps = (await A.episodesOf({ kind: 'episode', seriesId: window.__t.versions?.[0]?.id || window.__t.id })).filter((e) => +e.season > 0);
    for (const e of eps) { S.markWatched(e); await new Promise((r) => setTimeout(r, 20)); }
    return `episode:${eps[0].id}`;
  });
  await sleep(700); await ev(() => document.querySelector('[data-act="play"]').focus()); await key('Enter', 1200);
  check('Watch again starts at S1 E1, not at a Special', (await last())?.id === first, [await last(), first]);
  await exit();

  // the game's card leaves Home half an hour after the final, though ESPN's game is a new object each time
  const hero = await ev(async () => {
    const G = await import('/tv/js/games.js'), Hp = await import('/tv/js/homeplan.js'), g = G.myGame();
    if (!g) return 'no game';
    const o = Date.now, i = G.nba.today.findIndex((x) => x.id === g.id), post = () => { G.nba.today[i] = { ...g, state: 'post', date: new Date(o() - 2.6 * 3600e3) }; };
    if (i < 0) return 'not today';
    post(); const a = Hp.heroGame()?.id === g.id;
    post(); Date.now = () => o() + 31 * 60e3; const b = Hp.heroGame()?.id === g.id && Hp.heroGame()?.state === 'post'; Date.now = o;
    return { a, b, held: G.heldLive(g) };
  });
  console.log('     (the final on Home:', JSON.stringify(hero), ')');
  if (hero.a && !hero.held) check('the final leaves Home half an hour after it', !hero.b, hero);
}
