// Fills vendor/faces for "Who is that?" (design/ui-v1/who/SPEC.md; not in the repo, shipped with the Windows app):
// - the two models, OpenCV's YuNet (finds faces, MIT) and SFace (tells them apart, Apache 2.0), each checked against its
//   published SHA-256
// - faces.js: app/tv/js/who/engine.js and onnxruntime-web in one file for the helper process, and onnxruntime's wasm
// Runs after `npm install`. `node scripts/fetch-faces.js --must` fails when a model can't be had (CI's builds);
// `--models <dir>` puts only the models there (the TV build).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const at = process.argv.indexOf('--models');
const DEST = at > 0 ? path.resolve(process.argv[at + 1]) : path.join(root, 'vendor', 'faces');
const FILES = [
  { name: 'yunet.onnx', sha: '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4', url: 'https://huggingface.co/opencv/face_detection_yunet/resolve/main/face_detection_yunet_2023mar.onnx' },
  { name: 'sface.onnx', sha: '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79', url: 'https://huggingface.co/opencv/face_recognition_sface/resolve/main/face_recognition_sface_2021dec.onnx' },
];
const shaOf = (b) => crypto.createHash('sha256').update(b).digest('hex');

async function helper() {
  const dist = path.join(root, 'node_modules/onnxruntime-web/dist');
  if (!fs.existsSync(dist)) { console.warn('[faces] onnxruntime-web is not installed (npm install), skipped'); return; }
  for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) fs.copyFileSync(path.join(dist, f), path.join(DEST, f));
  await require('esbuild').build({
    stdin: { contents: "export * as ort from './node_modules/onnxruntime-web/dist/ort.node.min.js'; export { engine } from './app/tv/js/who/engine.js';", resolveDir: root, loader: 'js' },
    bundle: true, platform: 'node', format: 'cjs', target: 'node22', outfile: path.join(DEST, 'faces.js'), logLevel: 'error',
  });
}
async function main() {
  fs.mkdirSync(DEST, { recursive: true });
  if (at < 0) await helper();
  for (const f of FILES) {
    const to = path.join(DEST, f.name);
    if (fs.existsSync(to) && shaOf(fs.readFileSync(to)) === f.sha) continue;
    const r = await fetch(f.url);
    if (!r.ok) throw new Error(`${f.name}: ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer());
    if (shaOf(b) !== f.sha) throw new Error(`${f.name} is not the file that was checked`);
    fs.writeFileSync(to, b);
    console.log(`[faces] ${f.name} ready`);
  }
}
main().catch((e) => { console.warn(`[faces] ${e.message}. "Who is that?" shows only the cast without it.`); if (process.argv.includes('--must')) process.exit(1); });
