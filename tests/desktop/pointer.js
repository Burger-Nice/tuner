// The player and the mouse, over time (the owner, 24 Dec: the mouse stops working on the player, a key brings it back for
// a moment). The app as it is started for real, with real OS input: the pointer rests until the controls hide, moves (the
// controls must come back in the overlay) and clicks Full screen, over and over. It is not a Playwright test on purpose:
// Playwright starts Electron with --disable-backgrounding-occluded-windows and others, which hides what Windows does to a
// window that another one covers (the overlay covers the whole main window).
//   start tests/mock-provider.js (MEDIA_DIR=tests/media), then: node_modules/electron/dist/electron.exe tests/desktop/pointer.js
const fs = require('fs'), os = require('os'), path = require('path');
process.env.AIRGLOW_TEST = '1';
process.env.AIRGLOW_USERDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'rapt-pointer-'));
const { app, screen } = require('electron');
require('../../main.js');
const H = 'http://127.0.0.1:8899', ROUNDS = 4;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, bad = 0;
const check = (name, ok, d = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(58)} ${d}`); return ok; };
const finish = () => { console.log(`${n} checks, ${bad} failed`); app.exit(bad ? 1 : 0); };
setTimeout(() => { check('the test finished in time', false); finish(); }, 240000);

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

  try {
    // in, signed in to the fake provider, a channel playing
    await wait("window.__desktopReady && document.querySelector('[data-act=\"noacct\"]')", 30000);
    win.setBounds({ x: 0, y: 0, width: 1000, height: 680 }); win.show(); win.focus();
    await ev(`for (const [k, v] of Object.entries({ nbaBase: '${H}/espn', nbaWebBase: '${H}/espnweb', nbaContentBase: '${H}/espncontent', cinemetaBase: '${H}/addon/cinemeta', stremioApi: '${H}/stremio-api', ratingsUrl: '${H}/ratings.json', tmdbBase: '${H}/tmdb/3', tmdbImg: '${H}/tmdb-img' })) localStorage.setItem('tuner.' + k, JSON.stringify(v)); setTimeout(() => location.reload(), 50);`);
    await sleep(1500);
    await wait("document.querySelector('[data-act=\"noacct\"]')"); await ev("document.querySelector('[data-act=\"noacct\"]').click()");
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
    let hit = 0;
    for (let i = 0; i < 10; i++) {
      await nudge();
      const m = () => [...A.hosts.values()][0]?.mpv.state.mute, was = m();
      await press(await centre('[data-act="mute"]')); await sleep(400);
      if (m() !== was) hit++;
    }
    check('ten clicks on Mute, the controls redrawn under each', hit === 10, `${hit} of 10`);
  } catch (e) { check('the test ran', false, e.stack || e.message); }
  finish();
});
