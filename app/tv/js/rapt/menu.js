// Rapt's menu (design/brand-v7/rapt/final/home*.png, final.css .menu; batch1/KEYMAP.md "Screens made of shelves"):
// the mark, then Home · Series · Films · NBA · Live · Search · Saved · Account, and the clock at the right. Drawn into
// the app's one top bar through router.js useBar, so focus.js's top-bar rules, the dwell, OK, Back and focusTab work as
// they do in Classic: every section is a .fx button with data-tab, the one shown is .sel. The section shown carries
// the "current" mark (bold, a rule under it); the focused one fills. Sections Rapt hasn't built open Classic's screen.
import { esc, hm } from '../util.js';
import { markSvg } from './reel.js';

export const SECTIONS = [['home', 'Home'], ['series', 'Series'], ['movie', 'Films'], ['nba', 'NBA'], ['live', 'Live'], ['search', 'Search'], ['saved', 'Saved'], ['account', 'Account']];
let clockT = 0;
function tick() {
  clearTimeout(clockT);
  const c = document.querySelector('#topbar .r-clock');
  if (c) c.textContent = hm(Date.now());
  clockT = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
}

// The notice (ui.js's toast) in Rapt's style, its first phrase bold ("Saved · Solo Leveling is first in Saved"), as
// batch4 notice-full draws it. Set up with the bar's first draw: this start is Rapt's.
function notice() {
  const t = document.getElementById('toast');
  if (!t || t.classList.contains('r-notice')) return;
  t.classList.add('rapt', 'r-notice');
  new MutationObserver(() => {
    const s = t.querySelector('.toast');
    if (!s || s.querySelector('b') || !s.textContent.includes(' · ')) return;
    const [a, ...rest] = s.textContent.split(' · ');
    const b = document.createElement('b'); b.textContent = a;
    s.replaceChildren(b, ` · ${rest.join(' · ')}`);
  }).observe(t, { childList: true });
}

export const bar = {
  html({ sel, tab, state }) {
    const top = document.getElementById('topbar');
    if (top && !top.classList.contains('r-bar')) { top.classList.add('rapt', 'r-bar'); notice(); setTimeout(tick, 0); }
    const on = sel || tab;
    const items = SECTIONS.map(([k, l]) => `<button class="r-mi fx${k === on ? ' sel on' : ''}" tabindex="-1" data-tab="${k}">${esc(l)}${k === 'nba' && state.live ? `<i class="r-live${state.liveQuiet ? ' quiet' : ''}" aria-label="live"></i>` : ''}${k === 'account' && state.update ? '<i class="r-udot" aria-label="update ready"></i>' : ''}</button>`).join('');
    // (Offline: a word by the clock, never focused, while the provider can't be reached)
    return `${markSvg('r-mk')}${items}<span class="r-end">${state.offline ? '<span class="r-off" id="offline">Offline</span>' : ''}<span class="r-clock">${hm(Date.now())}</span></span>`;
  },
};
