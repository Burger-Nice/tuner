// When your team scores (design/ui-v1/score-lights/SPEC.md): Account > NBA's choice, the code a Philips TV asks for once,
// and Try the flash. The flash itself is the native player's (Cheer.java, Ambilight.java, Glow.java).
import { esc, teamPalette } from './util.js';
import { settings, saveSettings } from './state.js';
import { native } from './native.js';
import { favTeam } from './games.js';
import { openOverlay, radioMenu, confirmMenu, toast, focus } from './ui.js';

export const flashMode = () => { const m = settings().scoreFlash; return m === 'lights' || m === 'edge' ? m : 'off'; };
export const FLASH = { off: 'Off', lights: 'Ambilight', edge: 'Glow at the edge' };
export const canFlash = () => !!native?.lights && !!native.info().lights;
// what the player gets with every play()
export const flashFor = () => ({ cheer: favTeam() ? flashMode() : 'off', cheerTeam: favTeam() });

const colours = () => { const c = teamPalette({ abbr: favTeam() || 'MEM' }); return { one: c.p, two: c.a }; };

export function flashMenu(draw) {
  radioMenu({ title: 'When your team scores', value: flashMode(), style: 'right:48px;top:120px;width:460px', rows: [
    { v: 'off', l: 'Off' },
    { v: 'lights', l: 'Ambilight', sub: 'Flashes the lights behind the TV' },
    { v: 'edge', l: 'Glow at the edge', sub: 'Around the picture' },
  ], extra: '<div class="t-cap" style="padding:8px 8px 2px">One pulse for each point, as the basket shows on your picture. Match the clock with Sync score on the channel first.</div>',
  onPick: (v) => { if (v === 'lights') setUp(draw); else { saveSettings({ scoreFlash: v }); draw(); if (v === 'edge') tryFlash(); } } });
}

const on = (draw) => { saveSettings({ scoreFlash: 'lights' }); draw(); tryFlash(); };
const ask = (what, o = {}) => native.lights({ what, ...o }).catch(() => ({ state: 'refused', text: 'The lights didn’t work' }));
const hush = () => { const t = document.getElementById('toast'); if (t) t.hidden = true; };   // (what comes next says it)
async function setUp(draw) {
  toast('Looking for the TV’s lights…', 8000);
  const r = await ask('find');
  if (r.state === 'ok') return on(draw);
  if (r.state === 'pair') { hush(); return codeSheet(draw); }
  hush();
  confirmMenu({ title: 'No answer from the lights', text: 'This TV doesn’t let apps reach its lights. A glow at the picture’s edge can do it instead: Ambilight takes its colours from there, so the wall should follow.', yes: 'Use the glow', no: 'Not now', onYes: () => { saveSettings({ scoreFlash: 'edge' }); draw(); tryFlash(); } });
}

// The TV draws its code over everything, maybe over this sheet too, so the sheet says to remember it, and it waits.
function codeSheet(draw) {
  let pin = '', busy = false, line = 'Asking your TV for a code…';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'new'];
  const face = { del: 'Delete', new: 'New code' };
  const ov = openOverlay(`<div class="sheet sf-sheet"><h3>Type the TV’s code</h3><div class="t-cap">Your TV shows four numbers. If they cover this, remember them and press Back once.</div><div class="sf-pin" aria-live="polite"></div><div class="sf-line t-cap"></div><div class="sf-keys" data-grid data-cols="3">${keys.map((k) => `<div class="key fx" tabindex="-1" data-act="${k}">${face[k] || k}</div>`).join('')}</div></div>`, {
    focusSel: '[data-act="1"]',
    onKey: (k, e) => { if (k !== 'digit') return false; press(e.key); return true; },
    onClick: (k) => press(k),
  });
  const show = () => {
    if (!ov.el.isConnected) return;
    ov.el.querySelector('.sf-pin').innerHTML = [0, 1, 2, 3].map((i) => `<span${i === pin.length ? ' class="on"' : ''}>${esc(pin[i] || '')}</span>`).join('');
    ov.el.querySelector('.sf-line').textContent = line;
  };
  const start = async () => {
    busy = true; pin = ''; line = 'Asking your TV for a code…'; show();
    const r = await ask('pair');
    busy = false; line = r.state === 'ok' ? '' : r.text; show();
  };
  async function press(k) {
    if (busy) return;
    if (k === 'new') return start();
    if (k === 'del') { pin = pin.slice(0, -1); return show(); }
    if (pin.length < 4) pin += k;
    show();
    if (pin.length < 4) return;
    busy = true; line = 'Checking…'; show();
    const r = await ask('code', { pin });
    busy = false;
    if (!ov.el.isConnected && r.state !== 'ok') return;
    if (r.state === 'ok') { ov.close(); return on(draw); }
    pin = ''; line = r.state === 'pin' ? 'That code didn’t match. Try again, or get a new one.' : r.text;
    show(); focus(ov.el.querySelector('[data-act="new"]'));
  }
  show(); start();
}

export async function tryFlash() {
  if (flashMode() === 'edge') return edge(3);
  const r = await ask('flash', { points: 3, ...colours() });
  if (r.state === 'ok') toast('That’s a three');
  else if (r.state === 'pair') toast(`${r.text}. Pick Ambilight again to type it.`, 5000);
  else if (r.state !== 'busy') toast(r.text, 5000);
}

// Glow.java's edge, for the page: the same pulses and colours
const lamp = (hex) => {   // (Cheer.lamp: the hue at full strength)
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), lo = Math.min(...v), hi = Math.max(...v), cut = lo * 0.85;
  return hi - lo < 24 ? 'rgb(255,255,255)' : `rgb(${v.map((x) => Math.round(((x - cut) * 255) / (hi - cut))).join(',')})`;
};
function edge(points) {
  document.querySelector('.sf-edge')?.remove();
  const c = colours(), el = document.createElement('div');
  el.className = 'sf-edge';
  document.body.appendChild(el);
  let i = 0;
  const pulse = () => {
    if (i >= points) { el.remove(); return; }
    el.style.setProperty('--sf', lamp(i++ % 2 ? c.two : c.one));
    el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 0 }], { duration: 500 }).onfinish = pulse;
  };
  pulse();
}
