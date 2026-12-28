// When your team scores (design/ui-v1/score-lights/SPEC.md): Account > NBA's choice, the code a Philips TV asks for once
// (typed on a phone), and Try the flash. The flash itself is the native player's (Cheer.java, Ambilight.java, Glow.java).
import { esc, teamPalette } from './util.js';
import { settings, saveSettings } from './state.js';
import { native } from './native.js';
import { favTeam } from './games.js';
import { radioMenu, confirmMenu, toast, focus, SPIN } from './ui.js';

export const flashMode = () => { const m = settings().scoreFlash; return m === 'lights' || m === 'edge' ? m : 'off'; };
export const FLASH = { off: 'Off', lights: 'Ambilight', edge: 'Edge glow' };
export const canFlash = () => !!native?.lights && !!native.info().lights;
// what the player gets with every play()
export const flashFor = () => ({ cheer: favTeam() ? flashMode() : 'off', cheerTeam: favTeam() });

const colours = () => { const c = teamPalette({ abbr: favTeam() || 'MEM' }); return { one: c.p, two: c.a }; };

export function flashMenu(draw) {
  radioMenu({ title: 'When your team scores', value: flashMode(), style: 'right:48px;top:120px;width:460px', rows: [
    { v: 'off', l: 'Off' },
    { v: 'lights', l: 'Ambilight', sub: settings().lightsPaired ? 'Connected' : 'Set up with your phone' },
    { v: 'edge', l: 'Edge glow', sub: 'Around the picture' },
  ], extra: '<div class="t-body" style="padding:8px 8px 4px;color:var(--a-text-2)">Ambilight is the lights behind the TV. One flash for each point, as the picture shows the basket.</div>',
  onPick: (v) => { if (v === 'lights') setUp(draw); else { saveSettings({ scoreFlash: v }); draw(); if (v === 'edge') tryFlash(); } } });
}

const on = (draw) => { saveSettings({ scoreFlash: 'lights', lightsPaired: true }); draw(); tryFlash(); };
const glow = (draw) => { saveSettings({ scoreFlash: 'edge' }); draw(); tryFlash(); };
const ask = (what, o = {}) => native.lights({ what, ...o }).catch(() => ({ state: 'refused', text: 'The lights didn’t work' }));
const hush = () => { const t = document.getElementById('toast'); if (t) t.hidden = true; };   // (what comes next says it)
let settingUp = false;   // (picked again while the lights are still being looked for)
async function setUp(draw, again = false) {
  if (settingUp) return;
  settingUp = true;
  toast('Looking for the TV’s lights…', 8000);
  const r = await ask('find');
  settingUp = false;
  if (r.state === 'ok') return on(draw);
  if (r.state === 'pair') { hush(); saveSettings({ lightsPaired: false }); return phoneSheet(draw); }
  hush();
  confirmMenu({ title: 'Couldn’t reach the TV’s lights', text: again ? 'Unplug the TV for a minute, then try once more. Some Philips TVs don’t let apps in. The edge glow works on any TV.' : 'Check that Ambilight is on in the TV’s settings, then try again. The edge glow works on any TV, around the picture.', yes: flashMode() === 'edge' ? 'Keep the edge glow' : 'Use the edge glow', alt: flashMode() === 'edge' ? '' : 'Not now', no: 'Try again', onYes: () => glow(draw), onAlt: () => {}, onNo: () => setUp(draw, true), risky: true });
}

// the phone: the button to tap, then the four places the numbers go, once the QR has done its work
const phone = (asked) => `<svg class="abs sf-phone" style="left:694px;top:72px" width="140" height="240" viewBox="0 0 140 240" aria-hidden="true"><rect x="3" y="3" width="134" height="234" rx="24"/><path d="M56 20h28"/>${asked ? '<path class="n" d="M24 128h16M49 128h16M75 128h16M100 128h16"/>' : '<path class="b" d="M36 128h68"/><circle class="t" cx="92" cy="134" r="13"/><circle class="t in" cx="92" cy="134" r="5"/>'}</svg>`;

// The TV shows its code in a box of its own: it takes the remote's keys, and closing it drops the code. So the code is
// typed on a phone (PhonePage.java, kind "lights"), which does the pairing by itself: this page can be asleep behind the box.
async function phoneSheet(draw) {
  const [{ full }, { qrSvg }] = await Promise.all([import('./screens/addons.js'), import('./qr.js')]);
  const token = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 56]).join('');
  const code = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  const start = () => native.phone.start({ token, code: c, port: 8790, kind: 'lights' });
  let c = code(), addr = '', note = '', fresh = false, noNet = false, lit = 'now', dark = 0, at = 'wait', off = null, open = true, sure = null;
  const LINE = {
    wait: ['Waiting for your phone', 'This closes in 10 minutes, or when you go back'],
    page: ['Waiting for the page code', 'Your phone asks for it'],
    visit: ['Waiting for your tap', 'This closes in 10 minutes'],
    asked: ['Waiting for the four numbers', 'Rapt moves on when they’re in'],
    done: ['Almost ready', 'Sync the score once on each game channel'],
    fail: ['Ambilight isn’t connected', ''],
  };
  // (the button in focus while the TV waits: an OK pressed by habit shows help, and stops nothing)
  const HELP = {
    wait: 'Phone not getting through? It must be on your home network, not a guest network.',
    page: 'The page code is the six numbers on the right. Type them on your phone, then tap Next.',
    visit: 'Can’t see the button on your phone? Reload the page there.',
    asked: 'No numbers came up at all? Unplug the TV for a minute, then start again.',
  };
  const ov = full('<div data-step></div>', { onClose: () => { open = false; off?.remove?.(); clearTimeout(t60); clearTimeout(t10); if (at === 'done') draw(); removeEventListener('focus', look); document.removeEventListener('visibilitychange', look); native.phone.stop(); }, onBack: () => { if (at === 'wait' || at === 'fail' || at === 'done') return false; stop('Stop', () => { if (open) ov.close(); }, undefined, at === 'asked' ? 'If the numbers are gone, keep connecting and tap Get new numbers on your phone.' : undefined); return true; } });
  const step = ov.el.querySelector('[data-step]');
  let drawn = '';
  const show = () => {
    if (!open) return;
    const asking = sure?.el.isConnected;
    if (asking && drawn === at) return;   // (nothing moved on: the question stays, over what is there)
    if (asking) sure.close();
    drawn = at;
    const now = { wait: 0, page: 0, visit: 1, asked: 2, done: 3 }[at], li = (n, t) => `<li class="${n === now ? 'on' : n < now ? 'did' : ''}">${t}</li>`;
    const url = addr ? `http://${addr}/${token}` : '';
    step.innerHTML = `<div class="abs t-head" style="left:48px;top:64px">${at === 'fail' ? (noNet ? 'The TV isn’t on a home network' : 'Couldn’t open the phone page') : at === 'done' ? (dark ? 'Connected, but no flash yet' : 'Ambilight connected') : 'Connect Ambilight with your phone'}</div>
      <div class="abs" style="left:48px;top:118px;width:${at === 'done' ? 470 : 550}px">${at === 'fail' ? `<div class="t-body" style="color:var(--a-text-2)">${noNet ? 'Connect it to Wi-Fi or a cable. Rapt tries again by itself when you return from the settings.' : 'Try again. If it keeps happening, restart the TV.'}<br><br>The edge glow needs no connecting: it flashes around the picture.</div>` : at === 'done' ? `<div class="t-body" style="color:var(--a-text-2)">${lit === 'now' ? 'Flashing the lights behind the TV now…' : lit === 'ok' ? '<b class="sf-ask">' + (dark ? 'No flash behind the TV?' : 'Did the lights behind the TV flash three times?') + '</b>' + (dark ? 'Turn Ambilight on in the TV’s own settings, then flash again. Or use the edge glow, around the picture.' : 'That’s a three-pointer: one flash for each point.<b class="sf-ask sf-next">Next, in a game: press ◀, then Sync score</b>Do it once on each channel. Flashes start after that, in time with the picture.') : `But the lights didn’t flash: ${esc(lit)}.`}</div>` : `<ol class="ad-steps sf-steps">${li(0, now > 0 ? 'Phone connected.' : at === 'page' ? 'Type the page code on your phone.' : 'Scan the QR code with your phone, on home Wi-Fi.')}${li(1, now > 1 ? 'Numbers requested.' : `On the phone, tap <b>Show the numbers on the TV</b>.${now === 1 ? '<div class="sf-gone">Four numbers appear. <b>Don’t press Back:</b> it cancels them.</div>' : ''}`)}${li(2, 'Type the TV’s four numbers on the phone.')}</ol>`}${at === 'asked' ? '<div class="sf-gone"><b>Don’t press Back:</b> it cancels the numbers.<br>Gone already? Tap <b>Get new numbers</b> on the phone.</div>' : ''}${note ? `<div class="sf-note">${esc(note)}</div>` : ''}</div>
      ${at === 'fail' ? '' : at === 'done' ? `<div class="abs sf-tv${dark && lit !== 'now' ? ' off' : ''}" style="--one:${colours().one};--two:${colours().two}"></div>` : now > 0 ? phone(at === 'asked') : at === 'page' ? `<div class="abs sf-code"><span>Page code</span><b>${c.slice(0, 3)} ${c.slice(3)}</b><span class="a">for ${esc(addr)}</span></div>` : `<div class="abs sf-qr" style="left:616px;top:64px;width:296px;text-align:center"><div class="qrbox">${url ? qrSvg(url, 200) : '<div style="width:200px;height:200px"></div>'}</div>${url ? `<div class="sf-by"><span class="sf-at">Or open on your phone<br><b>${esc(addr)}</b></span><span class="sf-c">with page code <b>${c.slice(0, 3)} ${c.slice(3)}</b></span></div>` : ''}</div>`}
      <div class="card ad-wait sf-wait" data-row>${at === 'fail' || at === 'done' ? '' : fresh ? `<span class="sf-bang">!</span>` : SPIN}<div class="grow"><b>${fresh ? 'Too many tries: type the new page code' : dark ? 'Ambilight may be off' : LINE[at][0]}</b>${LINE[at][1] ? `<div class="sf-sub">${dark ? 'The code is saved: nothing to type again' : fresh ? 'The old code no longer works' : LINE[at][1]}</div>` : ''}</div>${at === 'fail' ? `${noNet && native.phone.network ? '<span class="btn2 sm fx" tabindex="-1" data-act="net">Network settings</span>' : ''}<span class="btn2 sm fx" tabindex="-1" data-act="retry">Try again</span>` : ''}${at === 'done' ? `${dark || lit !== 'ok' ? '<span class="btn2 sm fx" tabindex="-1" data-act="again">Flash again</span>' : '<span class="btn2 sm fx" tabindex="-1" data-act="no">No, they didn’t</span>'}${dark ? '<span class="btn2 sm fx" tabindex="-1" data-act="glow">Use edge glow</span>' : ''}<span class="btn2 sm fx" tabindex="-1" data-act="ok">${lit === 'ok' && !dark ? 'Yes, they did' : 'Done'}</span>` : `${at === 'fail' ? '' : '<span class="btn2 sm fx" tabindex="-1" data-act="help">Need help?</span>'}<span class="btn2 sm fx" tabindex="-1" data-act="glow">${at === 'fail' ? 'Use edge glow' : 'Use edge glow instead'}</span>`}</div>`;
    focus(step.querySelector('[data-act="ok"]') || step.querySelector('[data-act="net"]') || step.querySelector('[data-act="retry"]') || step.querySelector('[data-act="help"]'));
  };
  const late = async () => { if (at === 'done') return ov.close(); if (at !== 'wait' && at !== 'fail' && (await ask('find')).state === 'ok') return done(); if (!open) return; if (sure?.el.isConnected) sure.close(); ov.close(); toast('Setup closed. Pick Ambilight to start again.', 5000); };
  const done = () => { if (!open || at === 'done') return; at = 'done'; fresh = false; note = ''; clearTimeout(t10); saveSettings({ scoreFlash: 'lights', lightsPaired: true }); show(); flash(); };
  const flash = async (again) => { const back = () => { if (open && (again || lit !== 'ok')) focus(step.querySelector('[data-act="again"]')); }; lit = 'now'; show(); if (again) back(); const r = await ask('flash', { points: 3, ...colours() }); if (r.state === 'busy') return; lit = r.state === 'ok' ? 'ok' : r.text || 'no answer'; show(); back(); };
  // (the event can be missed while the TV's box covers the app: ask once more when the app is in front again. `asked` can be missed with it)
  const look = async () => { if (open && at === 'fail' && !document.hidden) return serve(); if (open && at !== 'wait' && at !== 'done' && !document.hidden && (await ask('find')).state === 'ok') done(); };
  addEventListener('focus', look); document.addEventListener('visibilitychange', look);
  const t60 = setTimeout(() => { if (at === 'wait') { note = HELP.wait; show(); } }, 60000);
  let t10 = 0;
  const alive = () => { clearTimeout(t10); t10 = setTimeout(() => { if (open) late(); }, 10 * 60e3); };   // (as the native page: 10 minutes from its last use)
  alive();
  // (an OK or a second Back meant for the TV's box, just closed, must not end the setup)
  const stop = (yes, onYes, title = 'Stop connecting Ambilight?', text = 'You can start again from Account, NBA.') => { sure = confirmMenu({ title, text, yes, no: 'Keep connecting', risky: true, onYes }); };
  ov.el.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'retry') return serve();
    if (act === 'net') return native.phone.network().then((ok) => { if (!ok) toast('Open the TV’s settings from its Home screen', 5000); });
    if (act === 'again') { if (lit !== 'now') flash(true); return; }
    if (act === 'no') { dark = 1; show(); return focus(step.querySelector('[data-act="again"]')); }
    if (act === 'help') { note = HELP[at]; return show(); }
    if (act === 'ok') return ov.close();
    if (act !== 'glow') return;
    const swap = () => { if (at === 'done') at = 'fail'; if (open) ov.close(); glow(draw); };
    if (at === 'fail' || at === 'done') swap(); else stop('Use edge glow', swap, 'Use the edge glow instead?', at === 'asked' ? 'The picture’s edge will flash, not the lights behind the TV. Numbers gone? Keep connecting, and tap Get new numbers on your phone.' : 'This stops connecting Ambilight. The picture’s edge will flash, not the lights behind the TV.');
  });
  const serve = async () => {
    at = 'wait'; show();
    try { addr = (await start())?.address || ''; } catch (e) { at = 'fail'; noNet = e?.code === 'network'; }
    if (!open) return native.phone.stop();
    show();
  };
  show();
  try {
    const l = await native.phone.onEvent((e) => {
      if (!open || at === 'done') return;
      if (e.type === 'paired') return done();
      if (e.type !== 'closed') alive();
      if (e.type === 'visit' || e.type === 'here') { if (at === 'asked') return; at = e.type === 'here' ? 'visit' : 'page'; note = ''; fresh = false; }
      else if (e.type === 'asked') { at = 'asked'; note = ''; fresh = false; }
      else if (e.type === 'locked') { c = code(); fresh = at !== 'asked'; start().catch(() => {}); }
      else if (e.type === 'closed') return late();
      else return;
      show();
    });
    if (!open) { l?.remove?.(); return; }
    off = l;
  } catch { at = 'fail'; return show(); }
  serve();
}

export async function tryFlash() {
  if (flashMode() === 'edge') return edge(3);
  const r = await ask('flash', { points: 3, ...colours() });
  if (r.state === 'ok') toast('That’s a three');
  else if (r.state === 'pair') toast(`${r.text}. Pick Ambilight again to connect.`, 5000);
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
