// PW=<playwright> node tests/desktop/break-mode.js <outdir>: Break mode on Windows (design/ui-v1/break-mode/SPEC.md),
// played through in a browser: a made-up broadcast is drawn as mpv's picture (the score bar stays, the game moves, then
// ads), and ESPN's plays come from the fake server. Start tests/tv/serve.sh first. Real mpv: app-windows.js, on CI.
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const fs = require('fs');
const out = process.argv[2] || '/tmp/break-mode', H = 'http://127.0.0.1:8899', G = '401909850';
fs.mkdirSync(out, { recursive: true });
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(70)} ${ok ? '' : JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'], ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}) });
  const ctx = await b.newContext({ viewport: { width: +(process.env.SIZE || '1600x900').split('x')[0], height: +(process.env.SIZE || '1600x900').split('x')[1] }, deviceScaleFactor: +process.env.DPR || 1 });
  const p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 300)));
  const art = path.join(__dirname, '../../design/ui-v1/home-final/art');
  await p.route(/a\.espncdn\.com.*\/(mem|gs)\.png/i, (r) => { const n = `${/(mem|gs)\.png/i.exec(r.request().url())[1].toLowerCase()}.png`, f = [path.join(art, n), path.join(process.env.FACES || art, n)].find((x) => fs.existsSync(x)); return f ? r.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : r.continue(); });
  const faces = process.env.FACES;   // (a folder of player photos by number, where ESPN can't be reached)
  if (faces) await p.route(/headshots|combiner/, (r) => { const f = path.join(faces, `${/(\d+)\.png/.exec(r.request().url())?.[1]}.png`); return fs.existsSync(f) ? r.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : r.fallback(); });
  await p.addInitScript({ path: path.join(__dirname, 'stub.js') });
  await p.addInitScript((H) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
    // the picture: a court with players running, the camera panning, and the score bar on top; or an ad
    window.__air = 'game'; window.__looks = 0;
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const x = c.getContext('2d');
    const paint = () => {
      const t = performance.now() / 1000;
      if (window.__air === 'ad') {
        const g = x.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, '#0d4f8b'); g.addColorStop(1, '#f2a541'); x.fillStyle = g; x.fillRect(0, 0, 1280, 720);
        x.fillStyle = '#fff'; x.font = '800 92px Arial'; x.fillText('NEW TRUCK EVENT', 180 + 60 * Math.sin(t), 340); x.font = '500 44px Arial'; x.fillText('This weekend only', 420, 430);
        return;
      }
      const pan = 420 * Math.sin(t / 3.1);
      x.fillStyle = '#2a2233'; x.fillRect(0, 0, 1280, 250);
      for (let i = 0; i < 900; i++) { x.fillStyle = `hsl(${(i * 47) % 360} 30% ${20 + ((i * 13 + (t * 3 | 0) * (i % 5)) % 35)}%)`; x.fillRect((((i * 53 + pan * 0.8) % 1300) + 1300) % 1300, 10 + (i * 29) % 230, 12, 14); }
      x.fillStyle = '#c58d52'; x.fillRect(0, 250, 1280, 470);
      for (let i = 0; i < 26; i++) { x.fillStyle = i % 2 ? '#bd8549' : '#cb955c'; x.fillRect(0, 250 + i * 18, 1280, 18); }
      x.strokeStyle = '#fff'; x.lineWidth = 6; x.strokeRect(-300 + pan, 300, 1900, 360); x.beginPath(); x.ellipse(640 + pan, 480, 150, 70, 0, 0, 7); x.stroke(); x.beginPath(); x.moveTo(640 + pan, 300); x.lineTo(640 + pan, 660); x.stroke();
      for (let i = 0; i < 10; i++) {
        const px = 640 + pan * 0.9 + 480 * Math.sin(t * (0.5 + i * 0.07) + i * 1.7), py = 330 + 26 * i + 30 * Math.sin(t * 0.9 + i);
        x.fillStyle = '#7a4a2c'; x.beginPath(); x.arc(px, py - 62, 13, 0, 7); x.fill(); x.fillStyle = i % 2 ? '#12173f' : '#f7f7f4'; x.fillRect(px - 17, py - 48, 34, 60); x.fillStyle = '#7a4a2c'; x.fillRect(px - 14, py + 12, 10, 34); x.fillRect(px + 4, py + 12, 10, 34);
      }
      if (window.__air === 'replay') return;
      x.fillStyle = '#0b1530'; x.fillRect(430, 612, 420, 62); x.strokeStyle = '#d8c08a'; x.lineWidth = 3; x.strokeRect(430, 612, 420, 62); x.fillStyle = '#101010'; x.fillRect(590, 614, 100, 58);
      x.fillStyle = '#fff'; x.font = '700 24px Arial'; x.fillText('MEM', 446, 652); x.fillText('GS', 788, 652); x.font = '700 38px Arial'; x.fillText('77', 520, 656); x.fillText('70', 706, 656);
      x.font = '700 26px Arial'; x.fillText(`7:${String(59 - (Math.floor(t) % 60)).padStart(2, '0')}`, 613, 642); x.font = '700 16px Arial'; x.fillText('3RD', 623, 664);
    };
    window.tuner.faces = { ready: async () => false, look: async () => null, frame: async () => { window.__looks++; if (window.__air === 'none') return null; paint(); return new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85))).arrayBuffer()); } };
    // for the screenshots: the picture where mpv's window would be
    const rect = window.tuner.host.rect;
    window.tuner.host.rect = (id, r) => { window.__rect = r; rect(id, r); };
    setInterval(() => {
      const f = document.getElementById("floats"), r = window.__rect, up = window.__tunerTest?.state().player;
      if (!f) return;
      if (!c.isConnected) f.parentNode.insertBefore(c, f);
      paint();
      const k = r?.w ? r : { x: 0, y: 0, w: 0, h: 0 };
      c.style.cssText = `position:fixed;left:${k.x}px;top:${k.y}px;width:${k.w}px;height:${k.h}px;object-fit:contain;pointer-events:none;z-index:${(+getComputedStyle(f).zIndex || 1) - 1};display:${up ? 'block' : 'none'}`;
    }, 100);
  }, H);
  const ev = (f, a) => p.evaluate(f, a);
  const until = async (f, ms = 15000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => null); if (v) return v; await p.waitForTimeout(100); } return v; };
  const st = () => ev(() => { const s = window.__tunerTest.state().player; return s && { brk: s.brk, docked: s.layout.docked, mini: s.layout.mini, ui: s.ui, game: s.game, note: [...document.querySelectorAll('.pv-break, .pv-breakway, .pv-breaktag')].map((x) => x.innerText).join(' ').replace(/\s+/g, ' ') || '', back: !!document.querySelector('[data-act="breakback"]'), gain: window.__stub.log.filter((x) => x[2] === 'volume-gain').at(-1)?.[3] ?? 0, volume: window.__stub.log.filter((x) => x[2] === 'volume').length }; });
  const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
  const air = (a) => ev((x) => { window.__air = x; }, a);
  const onBreak = (ms = 14000) => until(async () => { const s = await st(); return s.brk.on && s.docked && s.gain <= -20 ? s : null; }, ms);
  const isBack = (ms = 3000) => until(async () => { const s = await st(); return !s.brk.on && !s.docked && s.gain === 0 ? s : null; }, ms);
  await fetch(`${H}/_break?on=1`);
  await p.goto('http://127.0.0.1:8777/desktop.html');
  await ev(() => { localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })); localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 })); });
  await p.click('[data-act="noacct"]'); await p.click('[data-act="hubtv"]'); await p.waitForTimeout(800);
  await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo'); await p.click('#siGo');
  await until(() => ev(() => window.__tunerTest?.state().acc));
  await until(() => ev(async (id) => { window.GM = await import('/tv/js/games.js'); window.PL = await import('/tv/js/player.js'); window.ST = await import('/tv/js/state.js'); window.CA = await import('/tv/js/catalog.js'); return !!GM.gameById(id) && !!CA.catalog.live; }, G));
  await ev((id) => { GM.reveal?.(GM.gameById(id)); PL.playGame(GM.gameById(id)); }, G);
  await until(async () => (await st())?.game);
  await p.waitForTimeout(3000);
  check('off by default: no look is taken at the picture', await ev(() => window.__looks) === 0, await ev(() => window.__looks));
  // turned on from the player's Options, as he would
  await p.keyboard.press('o'); await p.waitForTimeout(400); await shot('options');
  await p.locator('.menu .lr .col').filter({ hasText: /^\s*Break mode/ }).first().click(); await p.waitForTimeout(400); await shot('choices'); if (process.env.DBG) console.log(await ev(() => { const c = [...document.querySelectorAll('canvas')].map((c) => [c.style.cssText, c.parentNode.tagName]); return JSON.stringify([c, window.__rect, document.elementsFromPoint(800, 300).map((e) => [e.id, e.className, getComputedStyle(e).backgroundColor, getComputedStyle(e).zIndex])]); }));
  await p.locator('.menu .lr .col').filter({ hasText: /^\s*Quiet/ }).first().click(); await p.waitForTimeout(400); await shot('turned-on');
  await until(async () => (await st()).brk.known, 45000);
  check('the score bar is learned within a minute', (await st()).brk.known, await st());
  check('and nothing has changed meanwhile', !(await st()).brk.on && !(await st()).docked && (await st()).gain === 0, await st());
  await air('replay'); await p.waitForTimeout(6000);
  check('a short replay without the bar is no break', !(await st()).brk.on, await st());
  await air('game'); await p.waitForTimeout(1500);
  // the ads: ESPN says timeout
  await fetch(`${H}/_break?on=1&stop=1`);
  await ev(() => GM.refreshSummary?.(window.GM.watch.gameId));
  await air('ad');
  let s = await onBreak(35000);
  check('the ads: quiet, and the game beside the stats', s, await st());
  await p.mouse.move(2, 2); await until(async () => !(await st()).ui, 6000); await p.waitForTimeout(500); await shot('break');
  s = await st();
  check('it says what this is and how to go back', /full picture and sound.*both come back when the game does.*sound turned down for the ads/i.test(s.note), s);
  check('his own volume isn\'t touched', s.volume === 0, s.volume);
  await p.mouse.move(500, 300); await p.waitForTimeout(500); await shot('break-controls');
  check('with the controls up there is a button back to the game', (await st()).back, await st());
  await p.click('[data-act="gall"]'); await p.waitForTimeout(400); await shot('break-all');
  check('the full box score is a click away, and the top players a click back', await ev(() => !!document.querySelector('.pv-dock [data-gtab="plays"]') && !document.querySelector('.bk')));
  await p.click('[data-act="gall"]'); check('and back', await ev(() => !!document.querySelector('.bk')));
  if (process.env.ODD) {   // (the panel's odd games, drawn from the same game with parts changed)
    const odd = { overtime: 'g.score = ["128", "131"]; g.clock = "OT 2:09";', notable: 'g.box = null; g.plays = []; g.teamStats = [];', nophoto: 'for (const k of ["away", "home"]) g.box[k].faces = {};', names: 'g.away.name = "Trail Blazers"; g.home.name = "Timberwolves"; g.score = ["118", "121"]; g.box.away.rows[0][0] = "S. Gilgeous-Alexander"; g.box.away.rows[0][1 + g.box.away.cols.indexOf("PF")] = "5"; g.box.home.faces = {};', hidden: 'g.hidden = true;' };
    for (const [n, code] of Object.entries(odd)) {
      await ev(async ([c]) => { const m = await import('/desktop/player.js'), g = structuredClone(m.testGame()); new Function('g', c)(g); document.querySelector('.pv-dock').innerHTML = m.panelHtml(g); }, [code]).catch((e) => check(`odd: ${n}`, false, e.message.slice(0, 200)));
      await shot(`odd-${n}`);
      check(`odd game "${n}": nothing sticks out of the panel`, await ev(() => { const d = document.querySelector('.pv-dock'); return d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight + 1; }), await ev(() => { const d = document.querySelector('.pv-dock'); return [d.scrollWidth, d.clientWidth, d.scrollHeight, d.clientHeight]; }));
    }
  }
  if (process.env.LOOK) { console.log(errs, bad); process.exit(0); }   // (only the pictures)
  await air('game');
  check('the game is back: full size, full sound, within 2 seconds', await isBack(2000), await st());
  await p.waitForTimeout(400); await shot('back');
  // G brings it back by hand, and it stays back
  await air('ad'); check('the ads again', await onBreak(), await st());
  await p.keyboard.press('g');
  check('G: the game back at once', await isBack(1500), await st());
  await shot('by-hand');
  await p.waitForTimeout(6000);
  check('and it stays back for the rest of this break', !(await st()).brk.on, await st());
  await p.keyboard.press('g');
  check('G again: the ads quiet once more', await onBreak(3000), await st());
  await p.keyboard.press('g'); await isBack();
  await air('game'); await p.waitForTimeout(2500); await air('ad');
  check('the next break is found again', await onBreak(), await st());
  // his own panel stays when he had it open; pause; the mini player; another channel; closing
  await air('game'); await isBack(); await p.keyboard.press('g'); await until(async () => (await st()).docked);
  await air('ad'); await onBreak(); await air('game');
  await until(async () => !(await st()).brk.on); await p.waitForTimeout(500);
  check('a panel he opened himself stays after the break', (await st()).docked && (await st()).gain === 0, await st());
  await p.keyboard.press('g'); await p.waitForTimeout(500);
  await p.keyboard.press(' '); await p.waitForTimeout(400); const n0 = await ev(() => window.__looks); await p.waitForTimeout(2500);
  check('paused: no looks', await ev(() => window.__looks) - n0 <= 1, await ev(() => window.__looks) - n0);
  await p.keyboard.press(' '); await p.waitForTimeout(1500);
  await air('ad'); check('and a break after the pause', await onBreak(), await st());
  await ev(async () => { (await import('/tv/js/state.js')).saveSettings({ breakMode: 'silent' }); (await import('/desktop/breaks.js')).level(); });
  check('Silent chosen in the ads: silent at once', await until(async () => (await st()).gain === -96, 2500), await st());
  await p.keyboard.press('p'); await until(async () => (await st()).mini); await p.waitForTimeout(400);
  await ev(async () => (await import('/desktop/player.js')).toggleMini()); s = await until(async () => { const x = await st(); return !x.mini && x.docked && x.brk.on ? x : null; }, 4000);
  check('back from the mini player in the ads: the stats are there', !!s && await ev(() => document.body.classList.contains('brk')), await st());
  await ev(async () => (await import('/tv/js/state.js')).saveSettings({ breakMode: 'quiet' }));
  await p.keyboard.press('PageDown'); await p.waitForTimeout(1200);
  s = await st();
  check('another channel in the ads: the sound and size are back', !s.brk.on && s.gain === 0 && !s.docked, s);
  await ev(() => window.TUNER_NATIVE.player.stop()); await p.waitForTimeout(1500);
  // the setting in Account
  await ev(async () => (await import('/desktop/ui.js')).go('account')); await p.waitForTimeout(800);
  await p.getByText('NBA', { exact: true }).last().click(); await p.waitForTimeout(700); await shot('account');
  check('Account > NBA has it', await ev(() => /Break mode/.test(document.body.innerText)));
  check('no page errors', !errs.length, errs);
  await fetch(`${H}/_break?on=0`);
  console.log(bad ? `${bad} failed` : 'all passed');
  await b.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
