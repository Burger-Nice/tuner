// Puts the two face models of "Who is that?" into vendor/faces (design/ui-v1/who/SPEC.md): OpenCV's YuNet (finds faces,
// MIT) and SFace (tells them apart, Apache 2.0), each checked against its published SHA-256. They are not in the repo.
// Runs after `npm install`; `node scripts/fetch-faces.js --must` fails when one can't be had (CI's builds).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEST = path.join(__dirname, '..', 'vendor', 'faces');
const FILES = [
  { name: 'yunet.onnx', sha: '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4', url: 'https://huggingface.co/opencv/face_detection_yunet/resolve/main/face_detection_yunet_2023mar.onnx' },
  { name: 'sface.onnx', sha: '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79', url: 'https://huggingface.co/opencv/face_recognition_sface/resolve/main/face_recognition_sface_2021dec.onnx' },
];
const shaOf = (b) => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  fs.mkdirSync(DEST, { recursive: true });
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
