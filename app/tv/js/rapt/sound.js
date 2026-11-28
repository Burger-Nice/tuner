// Rapt's UI sounds (design/sound-v2), for the Try Rapt page only. The same instant path as sfx.js: Android's SoundPool
// through the plugin (native.sfx; the files are tv/sounds/rapt/*.wav, which the plugin reads as "rapt/<name>"), and Web
// Audio where there is no plugin (a desktop browser, the tests). sound-v2's rules: v1's for when a sound plays (one
// per key, the 125 ms gate on a held key at 0.6 of the level, nothing while the player is up), but focus at rate 1 in
// every direction.
// The launch (Reel, Settle ending) goes the same way: on the TV the WebView's audio sits a buffer behind the picture, so
// it plays through SoundPool too (the clip is 2.6 s of 48 kHz mono, about 250 kB decoded: far under SoundPool's 1 MB a
// clip), loaded when the page opens and started in the frame the animation starts, with nothing awaited first. Web Audio
// is the fallback (the browser, or a SoundPool that refused it), lined up as sfx.launch does: the time already gone is
// skipped from the start of the file. Its ticks come at four levels (make-reel-levels.js): the page's Ticks switch.
import { native } from '../native.js';
import { settings, store } from '../state.js';
import { watching } from '../player.js';

const NAMES = ['focus', 'select', 'back', 'open', 'close', 'toggle-on', 'toggle-off'];
const GAP = { focus: 0, select: 120, back: 150, open: 200, close: 200, 'toggle-on': 150, 'toggle-off': 150 };
const LEVEL = { on: 1, quiet: 0.5, off: 0 };
const HELD_GATE = 125, HELD_GAIN = 0.6;
export const TICKS = [0, 8, 12, 16];   // dB the launch's ticks are raised by (0: the original file)
const TICKS_DEFAULT = 12;
const MAX_SKIP = 0.6;                  // s: a Web Audio launch later than this (the knock is at 660 ms) doesn't play

let nat = null;            // the names SoundPool has loaded (null: not asked yet)
let ctx = null;            // Web Audio: the browser fallback
const bufs = {}, last = {};
let heldAt = -1e9;
const natLaunch = new Set(), askedLaunch = new Set();   // the launch files SoundPool has, and those asked for
let launched = null;       // the last launch: { path: 'soundpool' | 'webaudio' | 'none', ms, ticks }

const level = () => LEVEL[settings().sounds || 'on'] ?? 1;
const quiet = () => !level() || document.hidden || watching();
const launchName = (db) => (db ? `reel-settle-up${db}` : 'reel-settle');
const ticksNow = () => { const v = +store.get('raptTicks', TICKS_DEFAULT); return TICKS.includes(v) ? v : TICKS_DEFAULT; };
const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

export const raptSound = {
  // How they play on this device, for the readout: 'soundpool' | 'webaudio' | 'none' | 'loading'
  path() { if (native?.sfx) return nat == null ? 'loading' : nat.size ? 'soundpool' : 'webaudio'; return ctx ? 'webaudio' : 'none'; },
  init() {
    if (native?.sfx && nat == null) {
      nat = new Set();
      native.sfx.load(NAMES.map((n) => `rapt/${n}`)).then((r) => { nat = new Set((Array.isArray(r?.loaded) ? r.loaded : []).map(String).filter((n) => n.startsWith('rapt/')).map((n) => n.slice(5)).filter((n) => NAMES.includes(n))); }).catch(() => {});
    }
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC({ latencyHint: 'interactive' });
    }
    if (ctx && !native?.sfx) for (const n of NAMES) if (!bufs[n]) load(n, `tv/sounds/rapt/${n}.wav`);
  },
  // Leaving the page: the Web Audio context goes (its buffers with it); SoundPool keeps its clips until the app ends.
  close() {
    if (ctx) { ctx.close().catch(() => {}); ctx = null; }
    for (const k of Object.keys(bufs)) delete bufs[k];
    for (const k of Object.keys(loading)) delete loading[k];
  },
  play(name, { held = false } = {}) {
    if (!(name in GAP) || quiet()) return false;
    const now = performance.now();
    if (held) { if (now - heldAt < HELD_GATE) return false; heldAt = now; }
    if (now - (last[name] ?? -1e9) < GAP[name]) return false;
    last[name] = now;
    const gain = level() * (held ? HELD_GAIN : 1);
    if (nat?.has(name)) { native.sfx.play(`rapt/${name}`, 1, gain); return true; }
    if (native?.sfx && nat && !nat.size && ctx && !bufs[name]) load(name, `tv/sounds/rapt/${name}.wav`);   // (SoundPool refused them: Web Audio from the next press)
    return webPlay(bufs[name], gain);
  },

  // ---- the launch ----
  ticks: ticksNow,
  setTicks(db) { if (!TICKS.includes(db)) return; store.set('raptTicks', db); raptSound.preloadLaunch(); },
  // What the last launch did, for the readout and the report (null before the first)
  launched: () => launched,
  // t0: performance.now() in the frame the animation starts. Never waits: SoundPool plays at once; Web Audio plays at
  // once when it's ready, otherwise as soon as it is, with the time gone skipped (past MAX_SKIP it doesn't play).
  launch(t0 = performance.now()) {
    const db = ticksNow(), n = launchName(db);
    const done = (path) => { launched = { path, ms: path === 'none' ? null : Math.round(performance.now() - t0), ticks: db }; return path !== 'none'; };
    if (quiet()) return done('none');
    if (natLaunch.has(n)) { native.sfx.play(`rapt/${n}`, 1, level()); return done('soundpool'); }
    raptSound.init();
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
    Promise.all([c.state === 'running' ? null : wait(c.resume().catch(() => {}), 300), bufs[n] || wait(load(n, `tv/sounds/rapt/${n}.wav`), 600)])
      .then(() => (c === ctx ? go(bufs[n]) : done('none')));
    return true;
  },
  // The chosen launch file, loaded ahead: into SoundPool on the TV (Web Audio only if SoundPool refuses it), Web Audio here
  preloadLaunch() {
    raptSound.init();
    const n = launchName(ticksNow()), web = () => { if (ctx && !bufs[n]) load(n, `tv/sounds/rapt/${n}.wav`); };
    if (!native?.sfx) return web();
    if (askedLaunch.has(n)) { if (natLaunch.has(n)) return; return web(); }
    askedLaunch.add(n);
    native.sfx.load([`rapt/${n}`]).then((r) => {
      if ((Array.isArray(r?.loaded) ? r.loaded : []).map(String).includes(`rapt/${n}`)) natLaunch.add(n); else web();
    }).catch(web);
  },
};

const loading = {};
function load(name, url) {
  if (!ctx) return Promise.resolve(null);
  if (!loading[name]) loading[name] = fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((buf) => { bufs[name] = buf; return buf; }).catch(() => { delete loading[name]; return null; });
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
