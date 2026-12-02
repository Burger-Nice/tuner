// The Reel launch sound with its ticks raised (+12 dB, picked on the TV on 28 Nov; the app plays reel-settle-up12.wav). The owner, on the TV's own speakers: the
// scrolling ticks "aren't really there", and the clicks themselves must not change. So only their level changes: every
// sample before the knock is multiplied by one gain (+8, +12 or +16 dB), which falls smoothly back to 1 (a raised-cosine
// ramp) in the silence just before the knock, so the join can't click. The knock and the ending are the original
// samples, untouched. Every peak stays under -14 dBFS (design/sound-v2/SOUND.md's ceiling); nothing is limited.
// Run from the repo: node app/tv/sounds/rapt/make-reel-levels.js [source]   (reads the original Settle file, by default
// design/brand-v7/rapt/launch3/sound/reel-settle.wav, writes reel-settle-up12.wav here and prints its measured peaks)
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const SRC = process.argv[2] || path.join(DIR, '../../../../design/brand-v7/rapt/launch3/sound/reel-settle.wav');
const LEVELS = [12];
const CEILING = -14;      // dBFS
const RAMP_MS = 60;       // the gain's way back to 1, ending...
const GUARD_MS = 8;       // ...this long before the knock's first sample
const ENDING_MS = 1060;   // the ending (the low settling note) starts after this; the knock rings until it

function readWav(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV');
  let o = 12, fmt = null, data = null;
  while (o + 8 <= b.length) {
    const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4);
    if (id === 'fmt ') fmt = { format: b.readUInt16LE(o + 8), channels: b.readUInt16LE(o + 10), rate: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) };
    if (id === 'data') data = b.subarray(o + 8, o + 8 + n);
    o += 8 + n + (n & 1);
  }
  if (!fmt || !data || fmt.format !== 1 || fmt.bits !== 16 || fmt.channels !== 1) throw new Error('expected 16-bit mono PCM');
  const s = new Float64Array(data.length / 2);
  for (let i = 0; i < s.length; i++) s[i] = data.readInt16LE(2 * i);
  return { rate: fmt.rate, s };
}
function writeWav(file, rate, s) {
  const b = Buffer.alloc(44 + s.length * 2);
  b.write('RIFF', 0, 'ascii'); b.writeUInt32LE(36 + s.length * 2, 4); b.write('WAVE', 8, 'ascii');
  b.write('fmt ', 12, 'ascii'); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36, 'ascii'); b.writeUInt32LE(s.length * 2, 40);
  for (let i = 0; i < s.length; i++) b.writeInt16LE(s[i], 44 + 2 * i);
  fs.writeFileSync(file, b);
}
const dbfs = (x) => 20 * Math.log10(Math.max(x, 1e-9) / 32768);
const peak = (s, a, z) => { let m = 0; for (let i = a; i < z; i++) m = Math.max(m, Math.abs(s[i])); return m; };

const { rate, s } = readWav(SRC);
const ms = (i) => (i / rate) * 1000;
// the knock: the first sound after the ticks' tails (they ring out by 450 ms, then the file is digital silence)
let knock = Math.round(0.45 * rate);
while (knock < s.length && s[knock] === 0) knock++;
const ending = Math.round((ENDING_MS / 1000) * rate);
const rampEnd = knock - Math.round((GUARD_MS / 1000) * rate), rampStart = rampEnd - Math.round((RAMP_MS / 1000) * rate);
const lastTick = (() => { let i = Math.round(0.45 * rate); while (i > 0 && s[i] === 0) i--; return i; })();
if (lastTick >= rampStart) throw new Error(`the ramp (${ms(rampStart).toFixed(1)} ms) would touch a tick (${ms(lastTick).toFixed(1)} ms)`);

const measure = (x) => ({ ticks: dbfs(peak(x, 0, knock)), knock: dbfs(peak(x, knock, ending)), ending: dbfs(peak(x, ending, x.length)), all: dbfs(peak(x, 0, x.length)) });
const row = (name, m) => console.log(`${name.padEnd(24)} ticks ${m.ticks.toFixed(1).padStart(6)}   knock ${m.knock.toFixed(1).padStart(6)}   ending ${m.ending.toFixed(1).padStart(6)}   file peak ${m.all.toFixed(1).padStart(6)} dBFS`);
console.log(`${path.basename(SRC)}: ${rate} Hz, ${ms(s.length).toFixed(0)} ms; last tick sound ${ms(lastTick).toFixed(1)} ms, knock ${ms(knock).toFixed(1)} ms; ramp ${ms(rampStart).toFixed(1)}-${ms(rampEnd).toFixed(1)} ms`);
row('the original', measure(s));
for (const db of LEVELS) {
  const g = 10 ** (db / 20), out = new Float64Array(s.length);
  for (let i = 0; i < s.length; i++) {
    let k = 1;
    if (i < rampStart) k = g;
    else if (i < rampEnd) { const u = (i - rampStart) / (rampEnd - rampStart); k = 1 + (g - 1) * 0.5 * (1 + Math.cos(Math.PI * u)); }
    out[i] = Math.max(-32768, Math.min(32767, Math.round(s[i] * k)));
  }
  for (let i = knock; i < s.length; i++) if (out[i] !== s[i]) throw new Error('the knock or the ending changed');
  const m = measure(out);
  if (m.all > CEILING) throw new Error(`+${db} dB peaks at ${m.all.toFixed(1)} dBFS, over the ${CEILING} dBFS ceiling`);
  const name = `reel-settle-up${db}.wav`;
  writeWav(path.join(DIR, name), rate, out);
  row(name, m);
}
