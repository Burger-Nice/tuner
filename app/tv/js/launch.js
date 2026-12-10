// The launch: the Reel (design/brand-v8/BRAND-v8.md section 7, launch.html), in tv.html's .rl-launch with its rules in
// launch.css. The native splash is the bare canvas, as the Reel's first frame is. The full ident (1.4 s, then the way
// in) on the first start of the day and after an update; the short start (the tile lighting in the mark, 140 ms) every
// other time. Its sound (reelsound.js) starts in the animation's first frame. If the first screen isn't ready by the end
// of the intro, the lockup holds with the lit tile breathing (a short start shows the word after 460 ms), a caption at
// 4.5 s, and at 12 s the app is shown anyway (it has its own offline states). Keys do nothing until the first screen is
// ready; then any key skips to the way in. Reduced motion: the still lockup, then a 120 ms fade.
// The iPhone and Windows pages have no layer (their #app is a hidden stub): nothing is drawn or played there, the timing
// and the exports below are the same.
import { $ } from './util.js';
import { native } from './native.js';
import { reelSound } from './reelsound.js';

const T_WIPE = 460, T_FULL = 1400, T_SHORT = 140, T_SLOW = 4500, T_GIVEUP = 12000;
const CL = ['l-on', 'rl-on', 'rl-run', 'rl-short', 'rl-wiping', 'rl-rm', 'rl-fading', 'rl-hold', 'rl-word', 'rl-slow'];
const DAY = 'tuner.reelDay';
const app = $('#app');
const layer = !!app?.querySelector(':scope > .rl-launch');
const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
// the full ident once a day and after an update (the version is part of the key), the short start otherwise
let full = true;
if (layer) {
  const ver = native?.info?.()?.version || '';
  try { full = localStorage.getItem(DAY) !== `${today()}|${ver}`; localStorage.setItem(DAY, `${today()}|${ver}`); } catch { /* storage off: the full one */ }
  if (!reduce) reelSound.preloadLaunch({ short: !full });
}
const T_HOLD = full ? T_FULL : T_SHORT;
let open = false, ready = false, shown = false, held = false;
let t0 = performance.now();

export const launchOpen = () => open;

function finish() {
  if (shown) return;
  shown = true;
  open = true;
  if (!layer) { done(); return; }
  app.classList.remove('rl-hold', 'rl-slow');
  if (reduce) {
    app.classList.add('rl-fading');
    setTimeout(() => { app.classList.remove(...CL); done(); }, 130);
    return;
  }
  app.classList.add('rl-wiping');   // the mark flies onto the top bar's, the canvas fades, Home rises (no sound of its own)
  setTimeout(() => { app.classList.remove(...CL); done(); }, T_WIPE + 40);
  setTimeout(() => reelSound.close(), 4000);   // (the Web Audio fallback's context, once the sound has played out)
}

// The first screen has drawn: the way in now if the intro is done, else as soon as it is.
export function launchReady() {
  if (ready) return;
  ready = true;
  if (held || performance.now() - t0 >= T_HOLD) finish();
}

// A key pressed once Home is ready skips the rest of the launch (that key only ends it: it doesn't act on Home).
// Until then keys are held back.
export function launchKey() {
  if (shown) return false;
  if (ready) finish();
  return true;
}
// Resolves when the launch has gone (other start-up work that can wait, waits for it).
let done;
export const launchDone = new Promise((r) => (done = r));

// Start on the first frames the page can draw (the layer is shapes, not text: nothing to wait for).
requestAnimationFrame(() => requestAnimationFrame(() => {
  t0 = performance.now();
  if (layer) {
    app.classList.add(reduce ? 'rl-rm' : full ? 'rl-run' : 'rl-short');
    if (!reduce) reelSound.launch(t0, { short: !full });
  }
  setTimeout(() => {
    if (ready) { finish(); return; }
    held = true;
    if (layer && !reduce) {
      app.classList.add('rl-hold');
      setTimeout(() => { if (!shown) app.classList.add('rl-word'); }, 460);   // (a short start that waits shows the word)
    }
    setTimeout(() => { if (!shown && layer) app.classList.add('rl-slow'); }, T_SLOW - T_HOLD);
    setTimeout(finish, T_GIVEUP - T_HOLD);
  }, T_HOLD);
}));
