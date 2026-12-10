// The launch's sound (the Reel, design/brand-v8/BRAND-v8.md 7, its sound unchanged from when it was first made):
// the Settle ending with its ticks raised by +12 dB (reel-settle-up12.wav, picked on the TV on 28 Nov) for the full
// ident, the knock alone (reel-short.wav) for the short start. On the TV the WebView's audio sits a buffer behind the
// picture, so it plays through Android's SoundPool (native.sfx; the clip is 2.6 s of 48 kHz mono, about 250 kB decoded,
// far under SoundPool's 1 MB a clip), loaded before the first frame and started in the frame the animation starts, with
// nothing awaited first. Web Audio is the fallback (a browser, or a SoundPool that refused it), lined up as the picture:
// the time already gone is skipped from the start of the file. The UI sounds (focus, OK, Back…) are sfx.js's.
import { native } from './native.js';
import { settings } from './state.js';
import { watching } from './player.js';

const LEVEL = { on: 1, quiet: 0.5, off: 0 };
const TICKS = 12;                      // dB the launch's ticks are raised by
const MAX_SKIP = 0.6;                  // s: a Web Audio launch later than this (the knock is at 660 ms) doesn't play
const BASE = 'tv/sounds/';

let ctx = null;            // Web Audio: the fallback
const bufs = {}, loading = {};
const natLaunch = new Set(), askedLaunch = new Set();   // the launch files SoundPool has, and those asked for
let launched = null;       // the last launch: { path: 'soundpool' | 'webaudio' | 'none', ms, ticks }

const level = () => LEVEL[settings().sounds || 'on'] ?? 1;
const quiet = () => !level() || document.hidden || watching();
const launchName = (short) => (short ? 'reel-short' : `reel-settle-up${TICKS}`);
const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
function init() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) ctx = new AC({ latencyHint: 'interactive' });
}

export const reelSound = {
  // What the last launch did (null before it): which path played it, when it was called, the ticks
  launched: () => launched,
  // t0: performance.now() in the frame the animation starts. Never waits: SoundPool plays at once; Web Audio plays at
  // once when it's ready, otherwise as soon as it is, with the time gone skipped (past MAX_SKIP it doesn't play).
  launch(t0 = performance.now(), { short = false } = {}) {
    const db = short ? 0 : TICKS, n = launchName(short);
    const done = (path) => { launched = { path, ms: path === 'none' ? null : Math.round(performance.now() - t0), ticks: db }; return path !== 'none'; };
    if (quiet()) return done('none');
    if (natLaunch.has(n)) { native.sfx.play(n, 1, level()); return done('soundpool'); }
    init();
    if (!ctx) return done('none');
    const go = (b) => {
      if (!b || !ctx || quiet()) return done('none');
      const late = Math.max(0, (performance.now() - t0) / 1000 + 0.5 * ((ctx.outputLatency || 0) + (ctx.baseLatency || 0)));
      if (late > MAX_SKIP) return done('none');
      webPlay(b, level(), late);
      return done('webaudio');
    };
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (bufs[n] && ctx.state === 'running') return go(bufs[n]);
    // not ready yet: the resume and the file at the same time, then lined up with the picture
    const c = ctx;
    Promise.all([c.state === 'running' ? null : wait(c.resume().catch(() => {}), 300), bufs[n] || wait(load(n), 600)])
      .then(() => (c === ctx ? go(bufs[n]) : done('none')));
    return true;
  },
  // The chosen launch file, loaded ahead: into SoundPool on the TV (Web Audio only if SoundPool refuses it), Web Audio here
  preloadLaunch({ short = false } = {}) {
    init();
    const n = launchName(short), web = () => { if (ctx && !bufs[n]) load(n); };
    if (!native?.sfx) return web();
    if (askedLaunch.has(n)) { if (natLaunch.has(n)) return; return web(); }
    askedLaunch.add(n);
    native.sfx.load([n]).then((r) => {
      if ((Array.isArray(r?.loaded) ? r.loaded : []).map(String).includes(n)) natLaunch.add(n); else web();
    }).catch(web);
  },
  // After the launch: the Web Audio context goes (the UI sounds have their own, sfx.js); SoundPool keeps its clip.
  close() {
    if (ctx) { ctx.close().catch(() => {}); ctx = null; }
    for (const k of Object.keys(bufs)) delete bufs[k];
    for (const k of Object.keys(loading)) delete loading[k];
  },
};

function load(name) {
  if (!ctx) return Promise.resolve(null);
  if (!loading[name]) loading[name] = fetch(`${BASE}${name}.wav`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((buf) => { bufs[name] = buf; return buf; }).catch(() => { delete loading[name]; return null; });
  return loading[name];
}
function webPlay(b, gain, offset = 0) {
  if (!ctx || !b) return false;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
  s.buffer = b;
  // started part-way into the file: fade in over 4 ms so it can't click
  if (offset > 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); } else g.gain.value = gain;
  s.connect(g); g.connect(ctx.destination);
  s.onended = () => { s.disconnect(); g.disconnect(); };
  s.start(0, offset);
  return true;
}
