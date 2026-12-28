// Fails a build that carries files the app never uses, so it doesn't grow back unnoticed, and prints its biggest parts.
// Usage: node scripts/check-package.js windows <the unpacked app> | tv <the APK>
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const [, , kind, at] = process.argv;
const MB = (n) => `${(n / 1048576).toFixed(1)} MB`;
let files, wrong;   // files: [path, bytes]
if (kind === 'windows') {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => { const p = path.join(dir, e.name); return e.isDirectory() ? walk(p) : [[path.relative(at, p).split(path.sep).join('/'), fs.statSync(p).size]]; });
  files = walk(at);
  const inApp = require('@electron/asar').listPackage(path.join(at, 'resources/app.asar')).map((f) => f.split(path.sep).join('/'));
  // the libraries the app runs on: koffi (Win32) and electron-updater with what it needs; the rest belongs to the other apps or the build
  const lock = require('../package-lock.json').packages, used = new Set();
  const need = (n) => { if (used.has(n)) return; used.add(n); Object.keys(lock[`node_modules/${n}`]?.dependencies || {}).forEach(need); };
  ['koffi', 'electron-updater'].forEach(need);
  const lib = (f) => /^\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(f)?.[1];
  wrong = [
    ...new Set(inApp.map(lib).filter((n) => n && !used.has(n))),
    ...inApp.filter((f) => /^\/app\/phone/.test(f)),
    ...inApp.filter((f) => /\/koffi\.node$/.test(f) && !f.includes('/win32_x64/')),
    ...files.map(([f]) => f).filter((f) => /^locales\/(?!en-)/.test(f) || /^resources\/mpv\/(doc|installer)\//.test(f)),
  ];
  for (const must of ['locales/en-US.pak', 'resources/mpv/mpv.exe', 'resources/faces/sface.onnx']) if (!files.some(([f]) => f === must)) wrong.push(`missing: ${must}`);
  if (!inApp.some((f) => f.endsWith('/win32_x64/koffi.node'))) wrong.push('missing: koffi for Windows');
} else if (kind === 'tv') {
  files = execFileSync('unzip', ['-v', at], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').map((l) => /^\s*\d+\s+\S+\s+(\d+)\s.*\s(\S+)$/.exec(l)).filter(Boolean).map((m) => [m[2], +m[1]]);
  wrong = files.map(([f]) => f).filter((f) => /^lib\/x86/.test(f));
  for (const abi of ['arm64-v8a', 'armeabi-v7a']) if (!files.some(([f]) => f.startsWith(`lib/${abi}/`))) wrong.push(`missing: lib/${abi}`);
  for (const must of ['assets/faces/yunet.onnx', 'assets/faces/sface.onnx']) if (!files.some(([f]) => f === must)) wrong.push(`missing: ${must}`);   // (Who is that?)
} else throw new Error('Say which build: node scripts/check-package.js windows|tv <path>');

console.log(`${kind}: ${MB(files.reduce((n, [, s]) => n + s, 0))}`);
for (const [f, s] of [...files].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`  ${MB(s).padStart(9)}  ${f}`);
if (wrong.length) { console.error(`Not right in the package:\n  ${wrong.slice(0, 30).join('\n  ')}`); process.exit(1); }
