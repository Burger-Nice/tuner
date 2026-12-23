// The overlay comes up without window.tuner, or dies: is it filled again? Hidden windows only, no provider, a few seconds.
//   node_modules/.bin/electron tests/desktop/bridged.js
const { app, BrowserWindow } = require('electron'), path = require('path'), fs = require('fs'), os = require('os');
const { bridged } = require('../../app/desktop/bridged');
const ROOT = path.join(__dirname, '..', '..');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rapt-bridged-'));
app.setPath('userData', DIR); app.disableHardwareAcceleration(); app.on('window-all-closed', () => {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, bad = 0;
const check = (name, ok, d = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${d}`); };
// the app's own preload, which doesn't run on the first `skip` loads
const preload = (skip) => { const f = path.join(DIR, `p${skip}.js`); fs.writeFileSync(f, `const n = +(localStorage.getItem('n${skip}') || 0); localStorage.setItem('n${skip}', n + 1);\nif (n >= ${skip}) {\n${fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8')}\n}`); return f; };
const LAYERS = { html: '<div class="t"><button>Pause</button></div>', pictures: [{ id: 'p1', x: 0, y: 0, w: 100, h: 60 }], cursor: '' };
const drawn = (w) => w.webContents.executeJavaScript("document.getElementById('root').innerHTML.includes('Pause') && document.getElementById('pics').children.length === 1").catch(() => false);
const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(100); } return false; };
function open(skip, guard) {
  const w = new BrowserWindow({ show: false, webPreferences: { preload: preload(skip), contextIsolation: true, sandbox: true, additionalArguments: ['--airglow-overlay=main'] } });
  w.lost = 0;
  const fill = () => w.webContents.send('layers', LAYERS);
  if (guard) bridged(w, { onReady: fill, onLost: () => w.lost++ }); else w.webContents.once('did-finish-load', fill);
  w.loadFile(path.join(ROOT, 'app', 'desktop', 'overlay.html'), { query: { win: 'main' } }).catch(() => {});
  return w;
}
app.whenReady().then(async () => {
  const a = open(0, true); check('a good load is filled, and loaded once', await until(() => drawn(a)) && a.lost === 0);
  const o = open(1, false); await sleep(1500); check('(without the guard, a load without the bridge stays empty)', !(await drawn(o)));
  const b = open(2, true); check('two loads without the bridge: the third is filled', await until(() => drawn(b)) && b.lost === 2, `lost ${b.lost}`);
  a.webContents.forcefullyCrashRenderer(); await sleep(150); check('a page that died comes back filled', await until(() => drawn(a)));
  const c = open(99, true); await sleep(4000); check('it does not load for ever', c.lost === 5, `lost ${c.lost}`);
  console.log(`${n} checks, ${bad} failed`); app.exit(bad ? 1 : 0);
});
