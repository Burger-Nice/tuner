// Break mode on Windows (design/ui-v1/break-mode/SPEC.md): a look at mpv's picture about once a second while a live game
// is on, breakwatch.js says when the ads start and when the game is back, and the player docks the picture beside the
// game panel and turns the sound down meanwhile. The looks stay in memory, one at a time.
import { Bar, Break, SLACK, W, H, gray, stopAt, resumedAt, runBefore, scorersBefore, leadBefore, stopName } from '../tv/js/breakwatch.js';
import { breakMode } from '../tv/js/breakmode.js';
import { gameById, summaryOf, delayFor, delayKnown, watch } from '../tv/js/games.js';

const T = window.tuner || null;
const DB = { quiet: -20, silent: -96 };
let host = null;             // the player's side: now() -> { mid, chId, gameId, going } or null; enter(), leave()
let brk = new Break(), bar = null, key = '', t = 0, busy = false, gain = 0, fadeT = 0, info = null, held = null, gainMid = '';
const bars = new Map();      // the score bars learned: a few channels, so zapping back doesn't start over

export const active = () => brk.on;
export const ready = () => !!bar?.known;
export const about = () => (brk.on ? info : null);
export function start(h) { host = h; clearTimeout(t); t = setTimeout(tick, 1000); }

/** The picture is his again (he hid the panel, or chose Back to the game): no break until the game has been seen. */
export function wave() { if (!brk.on) return; held = info; brk.wave(); out(); }
/** Quiet or silent, chosen in the middle of the ads. */
export function level() { if (brk.on) setGain(DB[breakMode()] ?? 0); }
/** He took the game back and the ads are still on: they can be quiet again. */
export const canQuiet = () => !!held && brk.waved;
export function quiet() { if (!canQuiet()) return; info = held; brk.waved = false; brk.on = true; brk.since = performance.now(); brk.blindAt = null; held = null; setGain(DB[breakMode()] ?? 0); host.enter(); }
/** Another channel, or the player closes: the sound is back at once. */
export function drop() { const was = brk.on; brk.reset(); key = ''; bar = null; info = held = null; setGain(0, true); if (was) host?.leave(); }

function out(seen = false) { info = null; setGain(0); host.leave(seen); }

function setGain(db, now = false) {
  clearTimeout(fadeT);
  const mid = host?.now()?.mid || gainMid;
  if (!mid || !T?.mpv || (db === gain && mid === gainMid)) return;
  gainMid = mid;
  // (mpv's volume-gain, not the volume: his own level stays what it is, on the slider too)
  const from = gain, steps = now ? 1 : db < from ? 10 : 4;
  let i = 0;
  const step = () => {
    gain = from + ((db - from) * ++i) / steps;
    T.mpv.set(mid, 'volume-gain', Math.round(gain * 10) / 10);
    if (i < steps) fadeT = setTimeout(step, 70);
  };
  step();
}

let canvas = null;
async function look(mid) {
  const jpg = await T.faces.frame(mid);
  if (!jpg) return null;
  const pic = await createImageBitmap(new Blob([jpg], { type: 'image/jpeg' }), { resizeWidth: W, resizeHeight: H, resizeQuality: 'medium' });
  canvas ||= new OffscreenCanvas(W, H);
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.drawImage(pic, 0, 0);
  pic.close();
  return gray(c.getImageData(0, 0, W, H).data);
}

async function tick() {
  clearTimeout(t);
  const o = host?.now();
  if (o && o.gameId && breakMode() !== 'off' && T?.faces?.frame) {
    const k = `${o.chId}|${o.gameId}`;
    if (k !== key) { if (key) drop(); key = k; bar = bars.get(k) || new Bar(); bars.delete(k); bars.set(k, bar); if (bars.size > 3) bars.delete(bars.keys().next().value); }
    if (o.going && !busy) { busy = true; try { await once(o, k); } catch { /* the next look */ } busy = false; }
  } else if (key) drop();
  t = setTimeout(tick, brk.on ? 500 : 1000);
}
const word = (plays, stop) => ({ name: stopName(stop), clock: stop?.clock && stopName(stop).endsWith('imeout') ? `Q${stop.period} ${stop.clock}`.replace(/^Q([5-9])/, (_, n) => `${n > 5 ? n - 4 : ''}OT`) : '', run: runBefore(plays, stop), who: scorersBefore(plays, stop), lead: leadBefore(plays, stop) });
async function once(o, k) {
  const g = gameById(o.gameId), on = g?.state === 'in';
  if (!on) { if (brk.on) out(); brk.reset(); held = null; return; }   // (the game is over: what follows it is not a break)
  const pic = await look(o.mid);
  if (key !== k || !host.now()?.going || breakMode() === 'off') return;   // (zapped, paused or turned off meanwhile)
  const synced = delayKnown(o.chId), slack = synced ? SLACK.synced : SLACK.guess;
  const at = Date.now() - (delayFor(o.chId) + (watch.lag || 0)) * 1000;
  const plays = summaryOf(o.gameId)?.all || [], s = stopAt(plays, at, slack);
  const seen = pic ? bar.look(pic, !s.stop) : null;
  if (!bar.known) return;
  const said = brk.step(performance.now(), { seen, stopped: !!s.stop, synced, resumed: resumedAt(s, at, slack) });
  if (said === 'lost') bar.reset();
  if (!brk.waved) held = null;
  if (said === 'in') { info = word(plays, s.stop); setGain(DB[breakMode()]); host.enter(); }
  else if (said) out(said === 'out');
  else if (brk.on && s.stop && info.name === 'Break') { info = word(plays, s.stop); host.enter(); }   // (ESPN's word came later)
}
export const testBreak = () => ({ on: brk.on, known: !!bar?.known, share: bar?.share, looks: bar?.n, info, gain });
