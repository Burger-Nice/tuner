// The look: Classic (today's) or Rapt (design/brand-v7/rapt/BUILD-PLAN.md 1). Both stay for as long as the owner wants
// them, switchable per device. tv.html's start script reads the choice before anything else loads and marks the page
// (<html data-look>); this module is what the rest of the app asks. The keys are this device's own: none of them is a
// synced key (account/sync.js SYNCED, the settings' SHARED list) or copied at the first sign-in (account/merge.js).
//   tuner.look       'classic' (the default) or 'rapt': the choice, from the next start
//   tuner.lookTries  Rapt starts that haven't come up yet (main.js start() drew its first screen, whichever it was);
//                    two in a row and the next start is Classic
//   tuner.lookOff    true (or 'told') while the release's android.json says raptOff: Rapt is off on every TV
//   tuner.lookNote   what to tell once after a start that fell back to Classic ('failed' or 'off')
// (A page without the start script, like the iPhone's, is Classic.)
export const KEYS = { look: 'tuner.look', tries: 'tuner.lookTries', off: 'tuner.lookOff', note: 'tuner.lookNote' };
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off */ } };

// The look this start is in (fixed until the app starts again).
export const look = document.documentElement.dataset.look === 'rapt' ? 'rapt' : 'classic';
export const isRapt = () => look === 'rapt';
// What the switch says (the look from the next start); choose() sets it and starts the count afresh.
export const chosen = () => (get(KEYS.look) === 'rapt' ? 'rapt' : 'classic');
export function choose(v) { put(KEYS.look, v === 'rapt' ? 'rapt' : 'classic'); put(KEYS.tries, null); }
// Account's Look row: the look is fixed for a start (every screen, the bar, the launch, the sounds and the player are
// that look's), so switching chooses it and starts the page again, as the next start would. Nothing stored changes.
export function switchTo(v) { choose(v); setTimeout(() => location.reload(), 60); }
// This start came up (main.js: its first screen shown and drawn, Home, the first-run screen or Home behind a play taken
// over again): it doesn't count as a failed start, unless the look's own parts failed to load, failed(), and it went on
// in Classic's. (That counts even when it was a passing failure: it only takes two in a row to fall back, and the next
// start that comes up clears it.)
let broken = false;
export function failed() { broken = true; }
export function started() { if (!broken && get(KEYS.tries) != null) put(KEYS.tries, null); }
// The release's android.json (native.js reads it on each update check): raptOff turns Rapt off from the next start,
// and its absence turns it back on. ('told': he has had the one notice for this time it was turned off.)
export function remoteOff(on) {
  const was = get(KEYS.off);
  if (on && !was) put(KEYS.off, true);
  else if (!on && was) put(KEYS.off, null);
}
export const raptOff = () => !!get(KEYS.off);
// The one notice after a start that fell back to Classic, '' when there is none (and after it has been given).
const NOTES = {
  failed: 'The new look didn\'t start twice, so this is the Classic look again',
  off: 'The new look is switched off for now, so this is the Classic look',
};
export function noteOnce() {
  const n = get(KEYS.note);
  if (n == null) return '';
  put(KEYS.note, null);
  return NOTES[n] || '';
}
