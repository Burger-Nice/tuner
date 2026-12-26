// "Who is that?" on Windows, the main process's side (design/ui-v1/who/SPEC.md): the helper process that finds and
// compares faces (faces-helper.js), started when it's first needed and ended after two quiet minutes (it holds about
// 300 MB), and the paused picture, taken from mpv through a temp file that is deleted at once. Nothing is kept or sent.
const { app, utilityProcess } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIR = () => (app.isPackaged ? path.join(process.resourcesPath, 'faces') : path.join(__dirname, 'vendor', 'faces'));
const ready = () => ['faces.js', 'yunet.onnx', 'sface.onnx', 'ort-wasm-simd-threaded.wasm'].every((f) => fs.existsSync(path.join(DIR(), f)));

let proc = null, n = 0, quiet = 0, failed = 0;
const waiting = new Map();
function stop() {
  clearTimeout(quiet);
  const p = proc;
  proc = null;
  for (const [, f] of waiting) f(null);
  waiting.clear();
  try { p?.kill(); } catch { /* gone */ }
}
function helper() {
  if (proc) return proc;
  const p = proc = utilityProcess.fork(path.join(__dirname, 'faces-helper.js'), [DIR()], { serviceName: 'Rapt faces', stdio: 'ignore' });
  p.on('message', (m) => { const f = waiting.get(m.id); waiting.delete(m.id); if (m.error) failed++; else failed = 0; f?.(m.error ? null : m.faces); });
  p.on('exit', (code) => { if (proc !== p) return; if (code) failed++; stop(); });
  return p;
}
// pic: { data: RGBA bytes, width, height } -> [{ x, y, w, h, score, vec }] in the picture's pixels, or null
function look(pic) {
  if (!ready() || failed >= 3 || !pic?.data || !(pic.width > 0) || !(pic.height > 0) || pic.data.byteLength !== pic.width * pic.height * 4) return Promise.resolve(null);
  clearTimeout(quiet);
  quiet = setTimeout(stop, 120e3);
  return new Promise((res) => {
    const id = ++n;
    const t = setTimeout(() => { if (waiting.delete(id)) res(null); }, 30000);
    waiting.set(id, (v) => { clearTimeout(t); res(v); });
    try { helper().postMessage({ id, data: pic.data, width: pic.width, height: pic.height }); } catch { failed++; waiting.delete(id); clearTimeout(t); res(null); }
  });
}
// the picture on screen without the controls, as a JPEG's bytes
async function frame(mpv) {
  const f = path.join(os.tmpdir(), `rapt-${process.pid}-${++n}.jpg`);
  try {
    const r = await mpv.command(['screenshot-to-file', f, 'video']);
    return r?.error === 'success' ? await fs.promises.readFile(f) : null;
  } catch { return null; } finally { fs.promises.unlink(f).catch(() => {}); }
}
module.exports = { ready, look, frame, stop };
