// Rapt's launch in the app (DECISIONS.md "Launch"; design/brand-v7/rapt/launch3/NOTES.md "How it maps to the app"):
// the Reel, its full ident (1.4 s, then the way in) on the first start of the day or after an update, the short start
// (the tile lighting in the mark, 140 ms) every other time. Its sound goes through SoundPool, started in the
// animation's first frame (js/rapt/sound.js; Web Audio in a browser): the Settle ending with the ticks at +12 dB, or
// the knock alone for the short start. js/launch.js keeps the timing, the hold, the keys and its exports; this draws.
// Classic's lockup (#l-launch) isn't shown in Rapt. Only transform and opacity animate (rapt.css rl-, look.css).
import { reelHtml } from './reel.js';
import { raptSound } from './sound.js';
import { native } from '../native.js';

const KEY = 'tuner.reelDay';
const T_WIPE = 460, T_FULL = 1400, T_SHORT = 140;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// Before the first frame: the layer drawn (black), the font asked for (the word is live text; never more than 500 ms),
// the sound loaded ahead. Resolves to the launch's driver.
export async function prepare(app) {
  const ver = native?.info?.()?.version || '';
  let full = true;
  try { full = localStorage.getItem(KEY) !== `${today()}|${ver}`; localStorage.setItem(KEY, `${today()}|${ver}`); } catch { /* storage off: the full one */ }
  document.getElementById('l-launch')?.setAttribute('hidden', '');
  app.querySelectorAll(':scope > .l-slab, :scope > .l-slabline').forEach((e) => { e.hidden = true; });
  const w = document.createElement('div');
  w.className = 'rapt r-reel rl-on';
  w.innerHTML = reelHtml();
  app.appendChild(w);
  raptSound.preloadLaunch({ short: !full });
  await Promise.race([document.fonts?.load?.('800 93px "Funnel Display"').catch(() => {}), new Promise((r) => setTimeout(r, 500))]);
  let heldAt = 0;
  return {
    full,
    // the animation's first frame: returns how long the intro is before the way in
    begin(t0, reduce) {
      w.classList.add(reduce ? 'rl-rm' : full ? 'rl-run' : 'rl-short');
      if (!reduce) raptSound.launch(t0, { short: !full });
      return full ? T_FULL : T_SHORT;
    },
    // Home isn't ready yet: the lit tile breathes; a short start that waits shows the word (NOTES "The short start")
    hold() { heldAt = performance.now(); w.classList.add('rl-hold'); setTimeout(() => { if (w.isConnected && heldAt) w.classList.add('rl-word'); }, 460); },
    // the way in: the mark flies to the menu's mark, the black fades, Home comes up
    finish(reduce, done) {
      w.classList.remove('rl-hold');
      app.classList.add('r-launch-in');
      app.classList.remove('l-on');
      const end = () => { w.remove(); app.classList.remove('r-launch-in'); done(); };
      if (reduce) { w.classList.add('rl-fading'); setTimeout(end, 130); return; }
      w.classList.add('rl-wiping');
      setTimeout(end, T_WIPE + 40);
    },
  };
}
