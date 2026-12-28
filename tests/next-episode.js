// PW=<playwright> node tests/next-episode.js desktop|phone: which episode comes next, from the title page and Home down to
// the player (tests/tv/serve.sh first). The series is The Bear: the fake provider has seasons 1 to 3 (6, 8 and 4 episodes);
// the add-ons know those, a season 4 (2 episodes), a season 5 that isn't out yet and a special.
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const fs = require('fs');
const which = process.argv[2] || 'desktop', H = 'http://127.0.0.1:8899';
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security', '--autoplay-policy=no-user-gesture-required'], ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}) });
  const ctx = await b.newContext({ viewport: which === 'phone' ? { width: 393, height: 852 } : { width: 1600, height: 900 } });
  const p = await ctx.newPage(), errs = [];
  let bad = 0;
  const ok = (n, v, more = '') => { console.log(v ? '  ok ' : 'FAIL ', n, more); if (!v) bad++; };
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  if (which === 'desktop') await p.addInitScript({ path: path.join(__dirname, 'desktop/stub.js') });
  await p.addInitScript((H) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api`, stremioLink: `${H}/stremio-link`, ratingsUrl: `${H}/ratings.json` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
  }, H);
  // (an iPhone plays no MKV: there the add-ons' copies are MP4s)
  if (which === 'phone') await p.route('**/stream/**', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace(/\.mkv/g, '.mp4') }); });
  const ev = (f, a) => p.evaluate(f, a);
  const wait = async (f, ms = 10000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(100); } return false; };
  const ready = () => wait(() => window.__tunerTest && window.TUNER_NATIVE && window.__tunerTest.state().acc, 15000);
  // what plays: the episode's line, from the app's own play (player.js ctx) and the player's link
  const now = () => ev(async () => {
    const { ctx } = await import('/tv/js/player.js'), c = ctx.cur, it = c?.items?.[c.index];
    const s = window.__phonePlayer ? window.__phonePlayer.state() : window.__tunerTest.state().player;
    const line = (x) => (x ? `S${x.season}E${x.ep}` : '');
    return it && s ? { ep: line(it), playing: s.playing, url: s.url, via: it.copy ? 'addon' : 'provider', next: line(c.items[c.index + 1]), queue: c.items.map(line).join(' ') } : null;
  });
  const until = async (f, ms = 9000) => { const t = Date.now(); let s = null; while (Date.now() - t < ms) { s = await now(); if (s && f(s)) return s; await p.waitForTimeout(100); } return Object.assign(s || {}, { late: true }); };
  const stop = async () => { await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(300); };
  const forget = () => ev(async () => { const { S, emit } = await import('/tv/js/state.js'); for (const k of Object.keys(S.progress)) delete S.progress[k]; const id = JSON.parse(localStorage.getItem('tuner.accounts'))[0].id; localStorage.setItem(`tuner.a:${id}:progress`, '{}'); (await import('/tv/js/rows.js')).forTest.clear(); emit('progress'); });
  const said = () => ev(() => [...document.querySelectorAll('.pv-upnext, .pv-say, .toast, #toast')].map((x) => x.textContent).join(' '));
  const seek = (back) => ev((x) => { const v = document.querySelector('#ph-player video'); if (v) v.currentTime = v.duration - x; else { const s = [...window.__stub.inst.values()][0]; s.t = s.d - x; } }, back);
  const end = () => ev(() => { const v = document.querySelector('#ph-player video'); if (v) v.currentTime = v.duration - 0.3; else { const id = [...window.__stub.inst.keys()][0]; window.__stub.end(id); } });
  const pressNext = () => ev((w) => { const e = [...document.querySelectorAll('[data-act="next"]')].find((x) => x.offsetParent) || document.querySelector('[data-act="next"]'); if (e) e.click(); else throw new Error(`no Next button on ${w}`); }, which);
  const show = async () => { await ev(async (w) => { const { ensure } = await import('/tv/js/catalog.js'), c = await ensure('series'); (await import(`/${w}/detail.js`)).openTitle(c.titles.find((x) => x.name === 'The Bear')); }, which); await wait(() => [...document.querySelectorAll('[data-season]')].some((x) => x.offsetParent), 10000); };
  const pick = async (s, e) => { await wait((s) => { const x = [...document.querySelectorAll(`[data-season="${s}"]`)].find((y) => y.offsetParent); x?.click(); return !!x; }, 8000, s); await p.waitForTimeout(250); await ev((i) => document.querySelectorAll('[data-ep]')[i].click(), e - 1); };

  // sign in to the fake provider; then its account with the fake add-ons, or none
  await p.goto(`http://127.0.0.1:8777/${which}.html`);
  await wait(() => document.querySelector('[data-act="noacct"]'));
  await ev(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 })));   // (a fan of the Grizzlies: someone new has no team until they pick one)
  await ev(() => ['noacct', 'hubtv'].forEach((a) => document.querySelector(`[data-act="${a}"]`)?.click()));
  await wait(() => document.querySelector('#siServer'));
  await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo');
  await ev(() => document.querySelector('#siGo').click());
  if (!(await ready())) throw new Error('not signed in');
  const addons = async (names) => {
    await ev(async ([H, names]) => {
      const id = JSON.parse(localStorage.getItem('tuner.accounts'))[0].id, list = [];
      await fetch(`${H}/_stremio/reset`);
      const r = await fetch(`${H}/stremio-api/api/addonCollectionGet`, { method: 'POST', body: JSON.stringify({ authKey: 'AK-test-1' }) }).then((x) => x.json());
      for (const x of r.result.addons) if (names.some((n) => x.transportUrl.includes(`/addon/${n}`))) list.push({ key: `ad${list.length}`, url: x.transportUrl, manifest: x.manifest, at: Date.now(), on: true, catalogs: {}, from: 'typed', kind: {}, health: {} });
      localStorage.setItem(`tuner.a:${id}:addons`, JSON.stringify(list));
    }, [H, names]);
    await p.reload(); await ready(); await p.waitForTimeout(800);
  };

  const T = {
    async 'the provider alone'() {
      await addons([]);
      await show(); await pick(1, 2);
      let s = await until((x) => x.playing);
      ok('the episode pressed is the one that plays', s.ep === 'S1E2', JSON.stringify(s));
      ok('and the one after it is next', s.next === 'S1E3', s.next);
      await stop(); await forget(); await show(); await pick(1, 6);
      s = await until((x) => x.playing && x.next);
      ok('after a season\'s last comes the next season', s.ep === 'S1E6' && s.next === 'S2E1', `${s.ep} -> ${s.next}`);
      await stop(); await forget(); await show(); await pick(3, 4);
      s = await until((x) => x.playing); await p.waitForTimeout(800);
      ok('nothing after the last one', s.ep === 'S3E4' && !(await now()).next, JSON.stringify(s));
      await end(); await p.waitForTimeout(1500);
      ok('and its end says nothing of a next one', !/Getting the next|Next episode|No copy/.test(await said()), await said());
      await stop(); await forget();
    },
    async 'with add-ons'() {
      await addons(['cinemeta', 'northlight']);
      await show(); await wait(() => document.querySelector('[data-season="4"]'));
      await pick(1, 2);
      let s = await until((x) => x.playing && x.next);
      ok('from the title page', s.ep === 'S1E2' && s.next === 'S1E3', JSON.stringify(s));
      await pressNext();
      s = await until((x) => x.ep === 'S1E3' && x.playing && x.next);
      ok('Next episode, and the one after it is found too', s.ep === 'S1E3' && s.next === 'S1E4', JSON.stringify(s));
      await stop(); await forget(); await show(); await pick(3, 4);
      s = await until((x) => x.playing && x.next);
      ok('where the provider stops, the add-ons go on', s.ep === 'S3E4' && s.next === 'S4E1', JSON.stringify(s));
      await stop(); await forget(); await show(); await pick(4, 1);
      s = await until((x) => x.playing && x.next);
      ok('an episode only the add-ons have', s.ep === 'S4E1' && s.next === 'S4E2', JSON.stringify(s));
      await stop(); await forget(); await show(); await pick(4, 2);
      s = await until((x) => x.playing); await p.waitForTimeout(1200);
      ok('the next season isn\'t out: nothing next, no special', s.ep === 'S4E2' && !(await now()).next, JSON.stringify(await now()));
      await stop(); await forget();
      // Continue watching, without the title page: a provider's episode with none after it there
      await ev(async () => { const { S } = await import('/tv/js/state.js'), { ensure } = await import('/tv/js/catalog.js'), t = (await ensure('series')).titles.find((x) => x.name === 'The Bear'); const d = await S.src.seriesInfo({ id: t.id, name: t.name }); await (await import('/tv/js/actions.js')).resumeItem({ ...d.seasons.at(-1).eps.at(-1) }); });
      s = await until((x) => x.playing && x.next);
      ok('the same from Continue watching', s.ep === 'S3E4' && s.via === 'provider' && s.next === 'S4E1', JSON.stringify(s));
      await stop(); await forget();
    },
    async 'watched, and what is next after it'() {
      await addons(['cinemeta', 'northlight']);
      await show(); await pick(1, 2);
      await until((x) => x.playing && x.next);
      await seek(120); await p.waitForTimeout(700);   // (22 min long: at 91 %, which alone would be part-way)
      await pressNext();
      await until((x) => x.ep === 'S1E3' && x.playing);
      await p.waitForTimeout(700); await stop();
      const r = await ev(async () => { const { S, continueRows } = await import('/tv/js/state.js'); return { done: Object.values(S.progress).filter((x) => x.done).map((x) => `S${x.item.season}E${x.item.ep}`), cont: continueRows().map((x) => `S${x.item.season}E${x.item.ep}`) }; });
      ok('the episode left by Next episode is watched', r.done.includes('S1E2') && !r.cont.includes('S1E2'), JSON.stringify(r));
      const f = await ev(async () => { const R = await import('/tv/js/rows.js'); const x = (await R.followed()).find((y) => y.imdb === 'tt9000020'); return x?.next ? `S${x.next.season}E${x.next.episode}` : ''; });
      ok('Home: the one he only just started is next, not the one after', f === 'S1E3', f);
      await show();
      const word = await ev(() => [...document.querySelectorAll('[data-act="play"]')].find((x) => x.offsetParent)?.textContent.trim());
      ok('the title page says the same', /S1 · E3/.test(word || ''), word);
      if (which === 'desktop') {
        await ev(async () => { window.__tunerTest.go('home'); (await import('/desktop/detail.js')).playNow({ kind: 'series', id: 'tt9000020', imdb: 'tt9000020', name: 'The Bear', poster: '' }); });
        const s = await until((x) => x.playing, 12000);
        ok('Home\'s card for the next episode plays it', s.ep === 'S1E3', JSON.stringify(s));
        await stop();
      }
      await forget();
    },
    // the length often comes after the player's last redraw; the pointer keeps moving, so nothing else redraws the bar
    async 'the bar after a switch'() {
      await addons([]);
      const track = () => ev(() => { const r = [...document.querySelectorAll('.pv-track')].find((x) => x.offsetParent)?.getBoundingClientRect(); return r && { x: r.left, y: r.top + r.height / 2, w: r.width }; });
      const at = () => ev(() => { const v = document.querySelector('#ph-player video'); if (v) return v.currentTime / v.duration; const s = [...window.__stub.inst.values()][0]; return s.t / s.d; });
      const near = async (f) => { const x = await at(); return [Math.abs(x - f) < 0.03, x.toFixed(3)]; };
      if (which === 'phone') {
        await show(); await pick(1, 2); await until((x) => x.playing); await p.waitForTimeout(500);
        await ev(() => { const v = document.querySelector('#ph-player video'); Object.defineProperty(v, 'duration', { value: NaN, configurable: true }); v.dispatchEvent(new Event('loadedmetadata')); delete v.duration; });
        await p.waitForTimeout(700);
        const r = await track(); await p.mouse.click(r.x + r.w * 0.5, r.y); await p.waitForTimeout(400);
        ok('a length that comes late still gives a bar that seeks', ...await near(0.5));
        await stop(); await forget(); return;
      }
      await ev(() => { window.__stubLate = 700; });
      await show(); await pick(1, 2); await until((x) => x.playing && x.next); await p.waitForTimeout(1200);
      await p.keyboard.press('f');
      const settle = async () => { for (let i = 0; i < 18; i++) { await p.mouse.move(600 + (i % 5) * 6, 400); await p.waitForTimeout(100); } };
      const press = async (sel) => { const r = await ev((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, sel); await p.mouse.click(r.x, r.y); };
      for (const [name, go, ep] of [['next', () => press('[data-act="next"]'), 'S1E3'], ['previous', async () => { await press('[data-act="eps"]'); await p.waitForTimeout(400); await press('#floats .fl .lr[data-act="0"]'); }, 'S1E2']]) {
        await p.mouse.move(620, 420); await p.waitForTimeout(150);
        await go(); await until((x) => x.ep === ep && x.playing); await settle();
        let r = await track(); await p.mouse.click(r.x + r.w * 0.5, r.y); await p.waitForTimeout(400);
        ok(`${name}: a click on the bar seeks`, ...await near(0.5));
        const t0 = await at(); await press('[data-act="fwd"]'); await p.waitForTimeout(300);
        ok(`${name}: +10 goes on`, (await at() - t0) * 1321 > 9);
        // the controls are drawn again in the middle of a drag
        r = await track(); await p.mouse.move(r.x + r.w * 0.5, r.y); await p.mouse.down(); await p.mouse.move(r.x + r.w * 0.4, r.y);
        await ev(() => { const id = [...window.__stub.inst.keys()][0]; window.__stub.event(id, { type: 'prop', name: 'paused-for-cache', value: true }); window.__stub.event(id, { type: 'prop', name: 'paused-for-cache', value: false }); window.__stub.event(id, { type: 'prop', name: 'volume', value: 70 + Math.round(Math.random() * 20) }); });
        await p.mouse.move(r.x + r.w * 0.25, r.y); await p.mouse.up(); await p.waitForTimeout(400);
        ok(`${name}: a drag lands where it is let go`, ...await near(0.25));
      }
      await ev(() => { window.__stubLate = 0; });
      await stop(); await forget();
    },
    // the controls have hidden themselves: the card shows, at the same place as when they are up, and takes the pointer
    async 'Up next while the controls are hidden'() {
      await addons([]);
      const card = () => ev(() => { const u = document.querySelector('.pv-upnext'); if (!u) return null; const r = u.getBoundingClientRect(), b = u.querySelector('[data-act="upstay"]').getBoundingClientRect(), hid = document.querySelector('.pv-layer:not(.up), .ov.away'), at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { hid: !!hid, seen: getComputedStyle(u).visibility === 'visible' && !!at?.closest('.pv-upnext'), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), x: b.left + b.width / 2, y: b.top + b.height / 2, btns: document.querySelector('.pv-btns')?.getBoundingClientRect().top || 0 }; });
      await show(); await pick(1, 2); await until((x) => x.playing && x.next);
      if (which === 'desktop') { await p.keyboard.press('f'); await p.mouse.move(700, 300); }
      await wait(() => document.querySelector('.pv-layer:not(.up), .ov.away'), 8000);
      await seek(38); await wait(() => document.querySelector('.pv-upnext'), 4000); await p.waitForTimeout(500);
      const a = await card();
      ok('the card shows with the controls hidden', a?.hid && a.seen, JSON.stringify(a));
      if (which === 'desktop') {
        await p.mouse.move(a.x, a.y); await p.waitForTimeout(400);
        const c = await card();
        ok('it stays where it is when they come, clear of the buttons', c && !c.hid && c.top === a.top && c.right === a.right && c.bottom < c.btns, JSON.stringify(c));
        await p.mouse.click(c.x, c.y);
      } else await ev(() => document.querySelector('.pv-upnext [data-act="upstay"]').click());
      await p.waitForTimeout(300);
      ok('Stay here puts it away', !(await card()) && (await now()).ep === 'S1E2');
      if (which === 'desktop') {
        const text = () => ev(() => document.querySelector('.pv-upnext')?.textContent || '');
        const again = async () => { await seek(200); await p.keyboard.press('n'); await until((x) => x.playing && x.next); await p.waitForTimeout(900); await seek(38); await wait(() => /in \d+ s/.test(document.querySelector('.pv-upnext')?.textContent), 4000); };
        await again(); await seek(9); await p.waitForTimeout(500);
        ok('with less than 15 s left it counts to the end', /in [789] s/.test(await text()), await text());
        await again(); const ep = (await now()).ep;
        await p.keyboard.press('Escape'); await p.waitForTimeout(100);
        ok('a key pressed just as it comes does nothing', /in \d+ s/.test(await text()), await text());
        await p.waitForTimeout(800); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        ok('Esc stops the count, and full screen stays', !(await text()) && await ev(() => document.body.classList.contains('fs')), await text());
        await end(); await wait(() => /Close player/.test(document.querySelector('.pv-upnext')?.textContent), 3000);
        ok('at the end the card waits, with no count', /^Next episode(?! in)/.test(await text()) && (await now()).ep === ep, await text());
        await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(400);
        ok('going back into the episode puts it away', !(await text()), await text());
        // a click on the picture pauses, and the count waits
        await again(); await p.mouse.click(700, 300); await p.waitForTimeout(400);
        const t1 = await text(); await p.waitForTimeout(1600); const t2 = await text();
        ok('a click on the picture pauses, and the count waits', /Paused · S/.test(t1) && t1 === t2, `${t1} / ${t2}`);
        await p.mouse.click(700, 300); await p.keyboard.press('e'); await p.waitForTimeout(400);
        const m1 = await text(); await p.waitForTimeout(1600); const m2 = await text();
        ok('and under an open menu', !!m1 && m1 === m2, `${m1} / ${m2}`);
        await p.keyboard.press('Escape'); await p.waitForTimeout(400);
        ok('Esc there closes only the menu', /in \d+ s/.test(await text()), await text());
        await p.keyboard.press('p'); await p.waitForTimeout(900);
        const mini = () => ev(() => document.querySelector('.mini-layer.un .mini-un')?.textContent || '');
        ok('the mini player says it too', /Next episode in \d+ s/.test(await mini()), await mini());
        await ev(() => document.querySelector('[data-mact="stay"]').click()); await p.waitForTimeout(400);
        ok('and stays when asked', !(await mini()));
        await stop(); await forget();
        // the next one's copies are slow to come: the card says so, and it can be called off
        await addons(['cinemeta', 'northlight']);
        await p.route('**/stream/series/tt9000020%3A4%3A2.json', async (r) => { await new Promise((x) => setTimeout(x, 5000)); await r.fulfill({ json: { streams: [] }, headers: { 'access-control-allow-origin': '*' } }).catch(() => {}); });
        await show(); await wait(() => document.querySelector('[data-season="4"]')); await pick(4, 1); await until((x) => x.playing); await p.waitForTimeout(700);
        await p.keyboard.press('n'); await p.waitForTimeout(300);
        ok('a slow next one: the card says it is coming', /^Getting the next episode/.test(await text()), await text());
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        ok('and Esc calls it off', !(await text()) && (await now()).ep === 'S4E1', await text());
        await p.unroute('**/stream/series/tt9000020%3A4%3A2.json');
      }
      await stop(); await forget();
    },
    async 'the list, slow or behind'() {
      await addons(['cinemeta', 'northlight']);
      // an episode the add-ons have nothing for yet: found once they do, without leaving the player
      await p.route('**/stream/series/tt9000020%3A4%3A2.json', (r) => r.fulfill({ json: { streams: [] }, headers: { 'access-control-allow-origin': '*' } }));
      await show(); await wait(() => document.querySelector('[data-season="4"]')); await pick(4, 1);
      let s = await until((x) => x.playing); await p.waitForTimeout(1000);
      ok('no copy of the next one yet', !(await now()).next);
      await p.unroute('**/stream/series/tt9000020%3A4%3A2.json');
      await seek(35);
      s = await until((x) => x.next, 6000);
      ok('asked again near the end, and found', s.next === 'S4E2', JSON.stringify(s));
      await stop(); await forget();
      // episodes the provider and the add-ons name differently: two rows, still one episode
      await p.route('**/meta/series/tt9000020.json', async (r) => { const j = await (await r.fetch()).json(); j.meta.videos.forEach((v) => { v.name = v.title = `Kafli ${v.season}-${v.episode}`; }); await r.fulfill({ json: j, headers: { 'access-control-allow-origin': '*' } }); });
      await ev(async () => { await window.Core.cache.set('ad:meta3:series:tt9000020', null); });
      await p.reload(); await ready(); await p.waitForTimeout(800);
      await show(); await wait(() => document.querySelector('[data-season="4"]')); await pick(1, 1);
      s = await until((x) => x.playing && x.next);
      ok('names that differ: never the same episode again', s.ep === 'S1E1' && s.next === 'S1E2', JSON.stringify(s));
      await stop(); await forget();
    },
  };
  for (const [name, f] of Object.entries(T)) { if (process.env.ONLY && !name.includes(process.env.ONLY)) continue; console.log(name); await f().catch((e) => ok(name, false, e.message.split('\n')[0])); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(bad ? `${bad} failed` : 'all ok');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
