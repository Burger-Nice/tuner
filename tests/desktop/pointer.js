// The player and the mouse, over time (the owner, 24 Dec: the mouse stops working on the player, a key brings it back for
// a moment). The app as it is started for real, with real OS input: the pointer rests until the controls hide, moves (the
// controls must come back in the overlay) and clicks Full screen, over and over. It is not a Playwright test on purpose:
// Playwright starts Electron with --disable-backgrounding-occluded-windows and others, which hides what Windows does to a
// window that another one covers (the overlay covers the whole main window).
//   start tests/mock-provider.js (MEDIA_DIR=tests/media), then: node_modules/electron/dist/electron.exe tests/desktop/pointer.js
const fs = require('fs'), os = require('os'), path = require('path');
process.env.AIRGLOW_TEST = '1';
process.env.AIRGLOW_USERDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'rapt-pointer-'));
const { app, screen, BrowserWindow } = require('electron');
// --mini [--scale=1.25]: instead, the windows' sizes at a laptop's display scaling: out of full screen into the mini player, the
// mini player dragged about. Bounds read back and set again round up at 125 % and 150 %, so a window can grow at every step.
const MINI = process.argv.includes('--mini'), SCALE = (process.argv.find((a) => a.startsWith('--scale=')) || '').slice(8);
if (SCALE) app.commandLine.appendSwitch('force-device-scale-factor', SCALE);
require('../../main.js');
const H = 'http://127.0.0.1:8899', ROUNDS = 4;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, bad = 0;
const check = (name, ok, d = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(58)} ${d}`); return ok; };
const finish = () => { console.log(`${n} checks, ${bad} failed`); app.exit(bad ? 1 : 0); };
setTimeout(() => { check('the test finished in time', false); finish(); }, 280000);

app.whenReady().then(async () => {
  while (!global.__airglow?.wins.main) await sleep(100);
  const A = global.__airglow, IN = A.W32.test, win = A.wins.main;
  const ev = (js) => win.webContents.executeJavaScript(`(async () => { ${js} })()`, true);
  const wait = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(`return !!(${expr})`).catch(() => false)) return true; await sleep(200); } return false; };
  const ov = (expr) => A.overlays.main.webContents.executeJavaScript(expr);
  const at = (x, y) => { const b = win.getContentBounds(), s = screen.getDisplayMatching(b).scaleFactor; return [(b.x + x) * s, (b.y + y) * s]; };
  const middle = () => { const b = win.getContentBounds(); return [b.width / 2, b.height * 0.4]; };
  const centre = (sel) => ev(`const r = document.querySelector('#floats ${sel}')?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null;`);
  const shown = () => ov("!!document.querySelector('.pv-layer.up')");
  const state = async () => JSON.stringify({
    frames: await ev('let n = 0, on = true; const f = () => { n++; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f); await new Promise((r) => setTimeout(r, 400)); on = false; return n;'),
    vis: await ev('return document.visibilityState'), page: await ev("return !!document.querySelector('#floats .pv-layer.up')"), overlay: await shown(),
    visible: A.overlays.main.isVisible(), inside: A.overlays.main._inside, hits: (A.overlays.main._hits || []).length, ex: IN.exStyle(A.W32.hwndOf(A.overlays.main)).toString(16), focus: win.isFocused(),
  });
  // a real press, the controls redrawn while the button is down (a clock or a bar that ticks), and the release
  const press = async (p) => {
    IN.move(...at(p[0] - 3, p[1])); await sleep(120);
    IN.press(...at(...p)); await sleep(70);
    await ev("document.querySelector('#floats .pv-layer')?.setAttribute('data-tick', String(Math.random()))"); await sleep(90);
    IN.release();
  };
  const rest = async () => { IN.move(...at(...middle())); await sleep(4600); };
  const nudge = async () => { const [x, y] = middle(); for (let i = 1; i <= 8; i++) { IN.move(...at(x + i * 6, y + i * 4)); await sleep(40); } await sleep(500); };

  // what the overlay's page saw and what it sent, printed when something fails
  const spy = () => ov(`if (!window.seen) { window.seen = []; for (const t of ['mousedown', 'mouseup', 'mousemove']) document.addEventListener(t, (e) => { if (t !== 'mousemove' || window.seen.at(-1)?.[0] !== 'mousemove') window.seen.push([t, e.target.closest?.('[data-act]')?.dataset.act || e.target.tagName + '.' + e.target.className, Math.round(e.clientX), Math.round(e.clientY)]); }, true); } 0`);
  const seen = async () => JSON.stringify(await ov('window.seen.splice(0)'));

  const size = (w) => { if (!w || w.isDestroyed()) return 'gone'; const b = w.getBounds(); return `${b.width}x${b.height}`; };
  const still = async (name, w, ms = 2500) => { const a = size(w); await sleep(ms); check(`${name}: keeps its size`, size(w) === a && a !== 'gone', `${a} -> ${size(w)}`); };
  const mpv = () => [...A.hosts.values()][0]?.mpv.state;
  const mutes = async (n, how = press) => { let hit = 0; for (let i = 0; i < n; i++) { await nudge(); const was = mpv().mute; await await spy(); await ov('window.seen.length = 0'); const p = await centre('[data-act="mute"]'); await how(p); await sleep(400); if (mpv().mute !== was) hit++; else console.log('     missed at', p.map(Math.round), await seen(), 'then', await centre('[data-act="mute"]'), 'mpv', mpv().mute, was, 'page', await ev("return document.querySelector('#floats .pv-vol')?.textContent + ' ' + JSON.stringify(window.__tunerTest.state().player)"), await state()); } return hit; };
  async function mini() {
    console.log('scale', screen.getPrimaryDisplay().scaleFactor, 'screen', JSON.stringify(screen.getPrimaryDisplay().workArea));
    const before = size(win);
    IN.key(0x46); await sleep(1500); check('F: full screen', win.isFullScreen());
    IN.key(0x46); await sleep(1500);
    check('out of full screen: the window has its size back', size(win) === before, `${before} -> ${size(win)}`);
    await still('the window after full screen', win);
    IN.key(0x46); await sleep(1500);
    await ev("window.__tunerTest.player.leave()"); await sleep(2500);   // (live: into the mini player, straight from full screen)
    const m = A.wins.mini;
    if (!check('leaving from full screen opens the mini player', !!m && !m.isDestroyed())) return;
    check('the mini player is on top of the window', !!(IN.exStyle(A.W32.hwndOf(m)) & 8 /* WS_EX_TOPMOST */) && m.isAlwaysOnTop(), IN.exStyle(A.W32.hwndOf(m)).toString(16));
    await still('the mini player after full screen', m); await still('the window behind it', win, 500);
    // (a pixel or two is the rounding of one reading, and depends on where the window is; growing is what must not happen)
    const same = (w) => { const [a, b] = want.split('x').map(Number), z = w.getBounds(); return Math.abs(z.width - a) <= 2 && Math.abs(z.height - b) <= 2; };
    const want = size(m), S = screen.getPrimaryDisplay().scaleFactor, b0 = m.getBounds();
    const mv = (x, y) => IN.move(x * S, y * S);
    const drag = async (path, wait) => { const b = m.getContentBounds(), o = A.overlays.mini;
      mv(b.x + b.width / 2, b.y + b.height / 2); await sleep(200); mv(b.x + b.width / 2 + 5, b.y + b.height / 2); await sleep(400);
      const t = await o.webContents.executeJavaScript("if (!window.seen) { window.seen = []; for (const k of ['mousedown', 'mouseup']) document.addEventListener(k, (e) => window.seen.push([k, e.target.className || e.target.tagName, e.clientX, e.clientY]), true); } (() => { const r = document.querySelector('.mini-top .sp').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()");
      const x = b.x + t[0], y = b.y + t[1]; mv(x, y); await sleep(300);
      { const names = { [A.W32.hwndOf(m)]: 'the mini window', [A.W32.hwndOf(o)]: 'its overlay', [A.W32.hwndOf(win)]: 'the main window', ...(A.overlays.main ? { [A.W32.hwndOf(A.overlays.main)]: 'the main overlay' } : {}) }, c = screen.getCursorScreenPoint(), u = IN.under(x * S, y * S);
        console.log('     about to press at', Math.round(x), Math.round(y), 'cursor', JSON.stringify(c), 'over', names[u] || u, 'inside', o._inside, 'visible', o.isVisible(), 'style', IN.exStyle(A.W32.hwndOf(o)).toString(16), 'mini', IN.exStyle(A.W32.hwndOf(m)).toString(16), 'main overlay', A.overlays.main?.isVisible(), 'real', JSON.stringify([A.W32.info(A.W32.hwndOf(m))?.screen, A.W32.info(A.W32.hwndOf(o))?.screen])); } IN.press(x * S, y * S); await sleep(80); for (const [dx, dy] of path) { mv(x + dx, y + dy); await sleep(wait); } };
    await drag(Array.from({ length: 60 }, (_, i) => [-i * 3, -i * 2]), 25); IN.release(); await sleep(500);
    const b1 = m.getBounds();
    console.log('     the overlay saw', JSON.stringify(await A.overlays.mini.webContents.executeJavaScript('window.seen')), 'overlay', JSON.stringify(A.overlays.mini.getBounds()), 'hits', JSON.stringify(A.overlays.mini._hits), 'inside', A.overlays.mini._inside, 'style', IN.exStyle(A.W32.hwndOf(A.overlays.mini)).toString(16));
    check('the mini player was dragged', Math.abs(b1.x - b0.x) > 80, JSON.stringify([b0, b1]));
    check('dragging the mini player: it keeps its size', same(m), `${want} -> ${size(m)}`);
    // (the fault itself, on a window of our own: moved sixty times with the bounds it reads back, as the mini player was)
    { const w = new BrowserWindow({ x: 60, y: 60, width: 480, height: 270, frame: false, thickFrame: true, show: false }); w.setAspectRatio(16 / 9); w.showInactive(); const a = size(w); for (let i = 0; i < 60; i++) { const b = w.getBounds(); w.setBounds({ ...b, x: 60 + i, y: 60 + i }); await sleep(16); } console.log(`     (moved the old way: ${a} -> ${size(w)})`); w.destroy(); }
    // the pointer runs out ahead of the window and is let go at once
    await drag([[60, 0], [-300, -120]], 5); IN.release(); await sleep(400);
    const b2 = m.getBounds(); mv(200, 200); await sleep(200); mv(300, 320); await sleep(1200);
    const b3 = m.getBounds();
    check('let go after a quick drag: it stays where it was left', b2.x === b3.x && b2.y === b3.y && same(m), JSON.stringify([b2, b3]));
    // three times back and into the corner again
    for (let i = 0; i < 3; i++) { await ev("window.__tunerTest.player.fromMini()"); await sleep(1000); await ev("window.__tunerTest.player.toMini()"); await sleep(1300); }
    check('opened again three times: the same size', same(A.wins.mini), `${want} -> ${size(A.wins.mini)}`);
    // and the big player's buttons at this scaling (in full screen: the window is larger than CI's small screen here)
    await ev("window.__tunerTest.player.fromMini()"); await sleep(1200); IN.key(0x46); await sleep(1500);
    let k = 0;   // (Pause: at the left, on CI's small screen at every scaling)
    for (let i = 0; i < 2; i++) { await nudge(); const was = mpv().pause; await press(await centre('[data-act="pause"]')); await sleep(500); if (mpv().pause !== was) k++; }
    check('the player after the mini player: the mouse works', k === 2, `${k} of 2`);
  }

  try {
    // in, signed in to the fake provider, a channel playing
    await wait("window.__desktopReady && document.querySelector('[data-act=\"noacct\"]')", 30000);
    win.setBounds({ x: 0, y: 0, width: 1000, height: 680 }); win.show(); win.focus();
    await ev(`for (const [k, v] of Object.entries({ nbaBase: '${H}/espn', nbaWebBase: '${H}/espnweb', nbaContentBase: '${H}/espncontent', cinemetaBase: '${H}/addon/cinemeta', stremioApi: '${H}/stremio-api', ratingsUrl: '${H}/ratings.json', tmdbBase: '${H}/tmdb/3', tmdbImg: '${H}/tmdb-img' })) localStorage.setItem('tuner.' + k, JSON.stringify(v)); setTimeout(() => location.reload(), 50);`);
    await sleep(1500);
    await wait("document.querySelector('[data-act=\"noacct\"]')"); await ev("localStorage.setItem('tuner.settings', JSON.stringify({ nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 })); document.querySelector('[data-act=\"noacct\"]').click(); document.querySelector('[data-act=\"hubtv\"]').click()");
    await wait("document.querySelector('#siServer')");
    await ev(`for (const [k, v] of [['siServer', '${H}'], ['siUser', 'demo'], ['siPass', 'demo']]) { const i = document.getElementById(k); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } document.getElementById('siGo').click();`);
    await wait("document.querySelector('[data-act=\"done\"]')"); await ev("document.querySelector('[data-act=\"done\"]').click()");
    await sleep(1500);
    await ev("window.__tunerTest.go('live')");
    await wait("document.querySelectorAll('.gd-ch').length > 3"); await ev("document.querySelectorAll('.gd-ch')[1].click()");
    const playing = await wait('window.__tunerTest.state().player?.playing');
    if (!check('a channel plays', playing)) return finish();
    await sleep(1500);
    win.focus();
    console.log('start', await state());
    if (MINI) { await mini(); return finish(); }

    for (let i = 1; i <= ROUNDS; i++) {
      const where = win.isFullScreen() ? 'full screen' : 'window';
      await rest();
      check(`${i} (${where}): the controls hide after a rest`, !(await shown()), await state());
      await nudge();
      check(`${i} (${where}): the mouse brings the controls back`, await shown(), await state());
      const was = win.isFullScreen(), p = await centre('[data-act="full"]');
      await press(p);
      await sleep(1500);
      const ok = win.isFullScreen() !== was;
      check(`${i} (${where}): a click on Full screen works`, ok, await state());
      if (!ok) { IN.key(0x46); await sleep(1500); console.log('     after the F key:', win.isFullScreen() !== was, await state()); }   // (what the owner did)
    }
    // many clicks, each with a redraw under it
    let hit = await mutes(10);
    check('ten clicks on Mute, the controls redrawn under each', hit === 10, `${hit} of 10`);
    // the places the pointer comes back from, and the window's other shapes
    const works = async (name) => { await nudge(); const up = await shown(); const k = await mutes(2); check(`${name}: the mouse still works`, up && k === 2, `controls ${up}, ${k} of 2 clicks ${up && k === 2 ? '' : await state()}`); };
    if (win.isFullScreen()) { win.setFullScreen(false); await sleep(1500); }
    IN.move(...at(400, 15)); await sleep(1500); await works('after the title strip');
    const sc = screen.getPrimaryDisplay(); IN.move((sc.bounds.width - 5) * sc.scaleFactor, (sc.bounds.height - 5) * sc.scaleFactor); await sleep(4000); await works('after leaving the window');
    win.maximize(); await sleep(1500); await works('maximised');
    const other = new BrowserWindow({ x: 100, y: 100, width: 300, height: 200 }); await sleep(800); other.close(); await sleep(800); win.focus(); await works('after another window was in front');
    win.minimize(); await sleep(1000); win.restore(); await sleep(1500); await works('after minimising');
    win.unmaximize(); await sleep(1500);
    // the window dragged by its title strip: the overlay hides meanwhile and comes back
    { const was = win.getBounds(); IN.move(...at(500, 15)); await sleep(250); IN.press(...at(500, 15)); await sleep(80); for (let i = 1; i <= 10; i++) { IN.move((was.x + 500 + i * 6) * sc.scaleFactor, (was.y + 15 + i * 3) * sc.scaleFactor); await sleep(40); } IN.release(); await sleep(1200);
      const b = win.getBounds(); check('(the window was dragged)', b.x !== was.x, `${was.x},${was.y} -> ${b.x},${b.y}`); await works('after dragging the window'); }
    // closed and opened again, a film now: its time and bar change by themselves all the time (counted), and nothing here redraws on purpose
    await ev("window.__tunerTest.player.closePlayer()"); await sleep(1500);
    await ev(`await window.TUNER_NATIVE.player.play({ mode: "vod", index: 0, entries: [{ id: "movie:5000", kind: "movie", title: "A film", url: "${H}/movie/demo/demo/5000.mp4" }] })`); await sleep(1000);
    if (check('a film plays', await wait('window.__tunerTest.state().player?.playing'))) {
      await sleep(1500); await nudge();
      await ov("window.redraws = 0; new MutationObserver(() => window.redraws++).observe(document.getElementById('root'), { childList: true }); 0");
      await sleep(1000); await nudge(); await sleep(2000);
      const per = (await ov('window.redraws')) / 3.9;
      hit = await mutes(15, async (p) => { IN.move(...at(p[0] - 3, p[1])); await sleep(120); IN.press(...at(...p)); await sleep(130); IN.release(); });
      check('fifteen plain clicks during a film', hit === 15, `${hit} of 15, the controls redrawn ${per.toFixed(1)} times a second`);
    }
    // a click the overlay let through goes to the page, never to mpv's window
    { const o = A.overlays.main, was = mpv().pause, [x, y] = middle(); IN.move(...at(x, y)); await sleep(200); o.setIgnoreMouseEvents(true, { forward: true }); await sleep(60); IN.press(...at(x, y)); await sleep(80); IN.release(); await sleep(600);
      check('a click the overlay let through still pauses', mpv().pause !== was, `overlay ${await seen()} pause ${was} -> ${mpv().pause} ${await state()}`); o._inside = null; if (mpv().pause) { IN.key(0x20); await sleep(500); } }
  } catch (e) { check('the test ran', false, e.stack || e.message); }
  finish();
});
