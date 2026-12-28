// The helper process of faces.js: the face engine (app/tv/js/who/engine.js, bundled with onnxruntime by
// scripts/fetch-faces.js) away from the app's own processes, so a big picture never makes the player stutter.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const dir = process.argv[2];
const at = (f) => path.join(dir, f);

let made = null;
function engine() {
  return made ||= (async () => {
    const { ort, engine: make } = require(at('faces.js'));
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = { mjs: pathToFileURL(at('ort-wasm-simd-threaded.mjs')).href, wasm: pathToFileURL(at('ort-wasm-simd-threaded.wasm')).href };
    return make(ort, new Uint8Array(fs.readFileSync(at('yunet.onnx'))), new Uint8Array(fs.readFileSync(at('sface.onnx'))));
  })();
}
let last = Promise.resolve();   // one picture at a time
process.parentPort.on('message', ({ data: m }) => {
  last = last.then(async () => {
    try {
      const faces = await (await engine()).look({ data: new Uint8Array(m.data.buffer || m.data, m.data.byteOffset || 0, m.data.byteLength), width: m.width, height: m.height });
      process.parentPort.postMessage({ id: m.id, faces: faces.map(({ x, y, w, h, score, vec }) => ({ x, y, w, h, score, vec })) });
    } catch (e) { process.parentPort.postMessage({ id: m.id, error: String(e?.message || e).slice(0, 200) }); }
  });
});
