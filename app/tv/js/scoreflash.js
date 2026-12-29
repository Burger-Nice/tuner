// When your team scores (design/ui-v1/score-lights/SPEC.md): Account > NBA's choice, the code a Philips TV asks for once
// (typed on a phone), and Try the flash. The flash itself is the native player's (Cheer.java, Ambilight.java, Glow.java).
import { esc, teamPalette } from './util.js';
import { settings, saveSettings } from './state.js';
import { native } from './native.js';
import { favTeam } from './games.js';
import { problem } from './reports.js';
import { radioMenu, confirmMenu, toast, focus, SPIN } from './ui.js';

export const flashMode = () => { const m = settings().scoreFlash; return m === 'lights' || m === 'edge' ? m : 'off'; };
export const FLASH = { off: 'Off', lights: 'Ambilight', edge: 'Edge glow' };
// connected, but nobody has seen the lights take a colour yet
const dimly = () => !Number.isInteger(settings().lightsWay);
export const flashLabel = () => (flashMode() === 'lights' && dimly() ? 'Ambilight, not working yet' : FLASH[flashMode()]);
export const canFlash = () => !!native?.lights && !!native.info().lights;
// what the player gets with every play()
export const flashFor = () => ({ cheer: favTeam() ? flashMode() : 'off', cheerTeam: favTeam() });

const colours = () => { const c = teamPalette({ abbr: favTeam() || 'MEM' }); return { one: c.p, two: c.a }; };

export function flashMenu(draw) {
  radioMenu({ title: 'When your team scores', value: flashMode(), style: 'right:48px;top:120px;width:460px', rows: [
    { v: 'off', l: 'Off' },
    { v: 'lights', l: 'Ambilight', sub: settings().lightsPaired ? (dimly() ? 'Not working yet' : 'Connected') : 'Set up with your phone' },
    { v: 'edge', l: 'Edge glow', sub: 'Around the picture' },
  ], extra: '<div class="t-body" style="padding:8px 8px 4px;color:var(--a-text-2)">Ambilight is the lights behind the TV. One flash for each point, as the picture shows the basket.</div>',
  onPick: (v) => { if (v === 'lights') setUp(draw); else { saveSettings({ scoreFlash: v }); draw(); if (v === 'edge') tryFlash(); } } });
}

const on = (draw, fresh) => { saveSettings({ scoreFlash: 'lights', lightsPaired: true }); draw(); lightsSheet(draw, fresh); };
const glow = (draw) => { saveSettings({ scoreFlash: 'edge' }); draw(); tryFlash(); };
const UNSEEN = { lightsWay: undefined, lightsSlow: undefined };   // (no way of giving the colours has been seen on the wall)
const ask = (what, o = {}) => native.lights({ what, ...o }).catch(() => ({ state: 'refused', text: 'The lights didn’t work' }));
const hush = () => { const t = document.getElementById('toast'); if (t) t.hidden = true; };   // (what comes next says it)
let settingUp = false;   // (picked again while the lights are still being looked for)
async function setUp(draw, again = false) {
  if (settingUp) return;
  settingUp = true;
  toast('Looking for the TV’s lights…', 8000);
  const r = await ask('find');
  settingUp = false;
  if (r.state === 'ok') { hush(); return on(draw); }
  if (r.state === 'pair') { hush(); saveSettings({ lightsPaired: false, ...UNSEEN }); return phoneSheet(draw); }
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
  const start = () => native.phone.start({ token, code: c, port: 8790, kind: 'lights', turn: turning().turn });
  let c = code(), addr = '', note = '', fresh = false, noNet = false, at = 'wait', off = null, open = true, sure = null;
  const LINE = {
    wait: ['Waiting for your phone', 'This closes in 10 minutes, or when you go back'],
    page: ['Waiting for the page code', 'Your phone asks for it'],
    visit: ['Waiting for your tap', 'This closes in 10 minutes'],
    asked: ['Waiting for the four numbers', 'Rapt moves on when they’re in'],
    fail: ['Ambilight isn’t connected', ''],
  };
  // (the button in focus while the TV waits: an OK pressed by habit shows help, and stops nothing)
  const HELP = {
    wait: 'Phone not getting through? It must be on your home network, not a guest network.',
    page: 'The page code is the six numbers on the right. Type them on your phone, then tap Next.',
    visit: 'Can’t see the button on your phone? Reload the page there.',
    asked: 'No numbers came up at all? Unplug the TV for a minute, then start again.',
  };
  const ov = full('<div data-step></div>', { onClose: () => { open = false; off?.remove?.(); clearTimeout(t60); clearTimeout(t10); removeEventListener('focus', look); document.removeEventListener('visibilitychange', look); native.phone.stop(); }, onBack: () => { if (at === 'wait' || at === 'fail') return false; stop('Stop', () => { if (open) ov.close(); }, undefined, at === 'asked' ? 'If the numbers are gone, keep connecting and tap Get new numbers on your phone.' : undefined); return true; } });
  const step = ov.el.querySelector('[data-step]');
  let drawn = '';
  const show = () => {
    if (!open) return;
    const asking = sure?.el.isConnected;
    if (asking && drawn === at) return;   // (nothing moved on: the question stays, over what is there)
    if (asking) sure.close();
    drawn = at;
    const now = { wait: 0, page: 0, visit: 1, asked: 2 }[at], li = (n, t) => `<li class="${n === now ? 'on' : n < now ? 'did' : ''}">${t}</li>`;
    const url = addr ? `http://${addr}/${token}` : '';
    step.innerHTML = `<div class="abs t-head" style="left:48px;top:64px">${at === 'fail' ? (noNet ? 'The TV isn’t on a home network' : 'Couldn’t open the phone page') : 'Connect Ambilight with your phone'}</div>
      <div class="abs" style="left:48px;top:118px;width:550px">${at === 'fail' ? `<div class="t-body" style="color:var(--a-text-2)">${noNet ? 'Connect it to Wi-Fi or a cable. Rapt tries again by itself when you return from the settings.' : 'Try again. If it keeps happening, restart the TV.'}<br><br>The edge glow needs no connecting: it flashes around the picture.</div>` : `<ol class="ad-steps sf-steps">${li(0, now > 0 ? 'Phone connected.' : at === 'page' ? 'Type the page code on your phone.' : 'Scan the QR code with your phone, on home Wi-Fi.')}${li(1, now > 1 ? 'Numbers requested.' : `On the phone, tap <b>Show the numbers on the TV</b>.${now === 1 ? '<div class="sf-gone">Four numbers appear. <b>Don’t press Back:</b> it cancels them.</div>' : ''}`)}${li(2, 'Type the TV’s four numbers on the phone.')}</ol>`}${at === 'asked' ? '<div class="sf-gone"><b>Don’t press Back:</b> it cancels the numbers.<br>Gone already? Tap <b>Get new numbers</b> on the phone.</div>' : ''}${note ? `<div class="sf-note">${esc(note)}</div>` : ''}</div>
      ${at === 'fail' ? '' : now > 0 ? phone(at === 'asked') : at === 'page' ? `<div class="abs sf-code"><span>Page code</span><b>${c.slice(0, 3)} ${c.slice(3)}</b><span class="a">for ${esc(addr)}</span></div>` : `<div class="abs sf-qr" style="left:616px;top:64px;width:296px;text-align:center"><div class="qrbox">${url ? qrSvg(url, 200) : '<div style="width:200px;height:200px"></div>'}</div>${url ? `<div class="sf-by"><span class="sf-at">Or open on your phone<br><b>${esc(addr)}</b></span><span class="sf-c">with page code <b>${c.slice(0, 3)} ${c.slice(3)}</b></span></div>` : ''}</div>`}
      <div class="card ad-wait sf-wait" data-row>${at === 'fail' ? '' : fresh ? `<span class="sf-bang">!</span>` : SPIN}<div class="grow"><b>${fresh ? 'Too many tries: type the new page code' : LINE[at][0]}</b>${LINE[at][1] ? `<div class="sf-sub">${fresh ? 'The old code no longer works' : LINE[at][1]}</div>` : ''}</div>${at === 'fail' ? `${noNet && native.phone.network ? '<span class="btn2 sm fx" tabindex="-1" data-act="net">Network settings</span>' : ''}<span class="btn2 sm fx" tabindex="-1" data-act="retry">Try again</span>` : ''}${at === 'fail' ? '' : '<span class="btn2 sm fx" tabindex="-1" data-act="help">Need help?</span>'}<span class="btn2 sm fx" tabindex="-1" data-act="glow">${at === 'fail' ? 'Use edge glow' : 'Use edge glow instead'}</span></div>`;
    focus(step.querySelector('[data-act="net"]') || step.querySelector('[data-act="retry"]') || step.querySelector('[data-act="help"]'));
  };
  const late = async () => { if (at !== 'wait' && at !== 'fail' && (await ask('find')).state === 'ok') return done(); if (!open) return; if (sure?.el.isConnected) sure.close(); ov.close(); toast('Setup closed. Pick Ambilight to start again.', 5000); };
  const done = () => { if (!open) return; if (sure?.el.isConnected) sure.close(); ov.close(); on(draw, true); };
  // (the event can be missed while the TV's box covers the app: ask once more when the app is in front again. `asked` can be missed with it)
  const look = async () => { if (open && at === 'fail' && !document.hidden) return serve(); if (open && at !== 'wait' && !document.hidden && (await ask('find')).state === 'ok') done(); };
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
    if (act === 'help') { note = HELP[at]; return show(); }
    if (act !== 'glow') return;
    const swap = () => { if (open) ov.close(); glow(draw); };
    if (at === 'fail') swap(); else stop('Use edge glow', swap, 'Use the edge glow instead?', at === 'asked' ? 'The picture’s edge will flash, not the lights behind the TV. Numbers gone? Keep connecting, and tap Get new numbers on your phone.' : 'This stops connecting Ambilight. The picture’s edge will flash, not the lights behind the TV.');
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
      if (!open) return;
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

// Connected: do the lights really change? A Philips TV can answer yes to a way it then ignores, and only someone looking at
// the wall can tell. So Rapt shows the colours slowly in one way after another (Ambilight.java) and asks, until they were seen.
const WAYS = 3, sleep = (ms) => new Promise((f) => setTimeout(f, ms));
// a lamp's colour in a word, for whoever can't tell two of them apart on a wall
const word = (rgb) => {
  const [r, g, b] = rgb.match(/\d+/g).map(Number), hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
  if (d < 40) return 'white';
  const h = 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return h < 14 ? 'red' : h < 36 ? 'orange' : h < 66 ? 'gold' : h < 165 ? 'green' : h < 195 ? 'light blue' : h < 255 ? 'blue' : h < 310 ? 'purple' : h < 340 ? 'pink' : 'red';
};
// what the wall should do, in words: "turn blue, then gold"
const turning = () => {
  const c = colours(), one = word(lamp(c.one)), two = word(lamp(c.two)), t = one === two ? 'your team’s colours' : `${one}, then ${two}`;
  return { turn: `turn ${t}`, names: one === two ? ['1', '2'] : [one, two].map((n) => n[0].toUpperCase() + n.slice(1)) };
};
async function lightsSheet(draw, fresh = false) {
  const { full } = await import('./screens/addons.js');
  const c = colours(), { turn, names } = turning();
  // (way and slow are kept, here and in the native side, only once they were seen: a sheet closed halfway changes nothing)
  const seen = () => Number.isInteger(settings().lightsWay);
  let at = '', way = 0, open = true, said = '', count = 0, skip = null, busy = false, more = false, failed = 0, first = fresh, lost3 = 0, keeping = false, slow = !!settings().lightsSlow, slowed = false;
  const facts = [], MISSED = 'The colours showed, but not as flashes';
  const ov = full('<div class="abs t-head" role="status" style="left:48px;top:64px"></div><div data-step></div>', { onClose: () => { open = false; draw(); } });
  const step = ov.el.querySelector('[data-step]');
  const WILL = { again: 'Will show again', flash: 'Will flash again' };
  const NAMES = `<em>${names[0]}</em><em>${names[1]}</em>`, DOTS = '<u></u><u></u><u></u>';
  const head = ov.el.querySelector('.t-head');   // (one heading for all the steps, so a screen reader says each new one)
  const btn = (act, l) => `<span class="btn2 fx" role="button" tabindex="-1" data-act="${act}">${l}</span>`;
  // The drawing shows no colours while the real lights are asked about: Ambilight follows the picture, so a glow drawn here
  // could tint the wall by itself. It says the colour's name, or lights a dot for each flash.
  // counting: OK starts at once. While the lights run, OK asks for them once more
  const soon = (what) => (count ? { l: 'Get ready', acts: btn('now', 'Start now'), f: 'now', tv: `<b class="sf-n">${count}</b>` } : { l: 'Watch the wall', acts: btn(what, more ? WILL[what] : what === 'again' ? 'Show again' : 'Flash again'), f: what, tv: what === 'again' ? NAMES : DOTS, glow: what === 'again' ? 'slow' : slow ? 'three slower' : 'three' });
  const SHOW = {
    show: () => ({ h: way ? 'Trying another way' : 'Look at the wall behind the TV', q: `${way ? 'Look at the wall. It' : 'The lights'} should ${turn}`, b: way ? 'No light at all? Turn Ambilight on in the TV’s settings.' : 'Slowly, one after the other, then back to normal.', s: way ? `Colours: try ${way + 1} of ${WAYS}` : 'Step 1 of 2: colours', ...soon('again') }),
    ask: () => ({ h: `Did the wall ${turn}?`, q: 'Choose Yes only if you saw both colours', b: way < WAYS - 1 ? 'Saw one, or none? Choose No and Rapt tries another way.' : 'Saw one, or none? Choose No.', l: 'Not sure? Choose Show again', s: way ? `Colours: try ${way + 1} of ${WAYS}` : 'Step 1 of 2: colours', f: 'again', tv: NAMES, acts: btn('again', 'Show again') + btn('yes', 'Yes, it did') + btn('no', 'No, it didn’t') }),
    watch: () => ({ h: slowed ? 'Now slower flashes' : 'Now a three-pointer’s flash', q: 'Look at the wall behind the TV', b: slowed ? 'Three flashes again, a second each.' : slow ? 'Three flashes, a second each.' : 'Three quick flashes, one for each point.', s: 'Step 2 of 2: flashes', ...soon('flash') }),
    saw: () => ({ h: 'Did you see three flashes on the wall?', q: slow ? 'They lasted a second each' : 'They were quick, one for each point', b: slow ? 'Saw fewer than three? Choose No.' : 'Fewer than three? Choose No and Rapt slows them.', l: 'Not sure? Choose Flash again', s: 'Step 2 of 2: flashes', f: 'flash', tv: DOTS, acts: btn('flash', 'Flash again') + btn('ok3', 'Yes, I did') + btn('dark', 'No, I didn’t') }),
    works: () => ({ h: 'The lights work', q: 'One more step: sync the score', b: 'In a game, press ◀ and choose Sync score. Do it once on each channel, and scores flash from then on.', l: 'Scores flash once you’ve synced', s: 'Change it in Account, NBA', f: 'ok', tv: '<i></i><i></i><b>✓</b>', glow: 'both', acts: btn('ok', 'Got it') }),
    dark: () => ({ h: said === MISSED ? 'The flashes didn’t show' : said ? 'The TV’s lights didn’t answer' : 'The lights didn’t show the colours', q: said ? esc(said) : 'Is Ambilight on in the TV’s own settings?', b: said === MISSED ? 'The edge glow flashes around the picture instead. Or try the lights again from the start.' : `${said ? 'Check that Ambilight is on in the TV’s own settings' : 'If it’s off, turn it on'}, then try again. Or use the edge glow: the picture’s edge flashes instead.`, l: 'Score flashes aren’t working yet', s: 'You won’t need the code again', f: said === MISSED || lost3 > 1 ? 'glow' : 'retry', tv: '<b>!</b>', acts: btn('retry', 'Try again') + btn('glow', 'Use edge glow') + btn('ok', 'Close') }),
  };
  const show = (to) => {
    if (!open) return;
    at = to || at;
    const v = SHOW[at]();
    const h = `${v.h}${at === 'show' || at === 'watch' ? `<span class="sf-sr">. ${count ? `Starting in ${count} seconds` : 'Starting now'}</span>` : ''}`;
    if (head.innerHTML !== h) head.innerHTML = h;
    step.innerHTML = `<div class="abs" style="left:48px;top:118px;width:530px"><div class="t-body sf-say"><b class="sf-ask">${v.q}</b>${v.b}</div></div>
      <div class="abs sf-tv ${v.glow || ''}" aria-hidden="true" style="--one:${lamp(c.one)};--two:${lamp(c.two)}">${v.tv || ''}</div>
      <div class="card ad-wait sf-wait" data-row><div class="grow"><b class="sf-now">${v.l}</b><div class="sf-sub">${v.s}</div></div>${v.acts}</div>`;
    focus(step.querySelector(`[data-act="${v.f}"]`));
  };
  // (the TV forgot the code: the phone sheet asks for a new one)
  const lost = (r) => { if (r.state !== 'pair') return false; ov.close(); saveSettings({ lightsPaired: false, ...UNSEEN }); phoneSheet(draw); return true; };
  // time to look up from the phone or the remote, then the lights. null: closed, or handled
  const run = async (screen, what, o) => {
    if (busy) return null;
    busy = true;
    let r;
    do {
      more = false; count = first ? 5 : 3; first = false; at = screen;
      for (; count > 0 && open; count--) { const n = step.querySelector('.sf-n'); if (n) n.textContent = count; else show(); await new Promise((f) => { skip = f; setTimeout(f, 1000); }); }
      count = 0;
      if (!open) return null;
      show();
      while ((r = await ask(what, { ...o, ...c })).state === 'busy') { await sleep(500); if (!open) return null; }   // (a flash before it is still on)
      if (!open) return null;
    } while (more && r.state === 'ok');
    busy = false;
    return lost(r) ? null : r;
  };
  const go = async () => {
    said = '';
    const r = await run('show', 'show', { way });
    if (!r) return;
    if (r.facts) facts[way] = r.facts;
    if (r.state === 'none') { said = r.text; return dark(); }
    if (r.state !== 'ok') return next();   // (this way was refused: nothing to ask about)
    show('ask');
  };
  const next = () => { if (++way < WAYS) return go(); way = WAYS - 1; lost3++; saveSettings(UNSEEN); dark(); };
  const dark = () => { for (const f of facts) if (f) problem('lights-dark', f, { key: String(f.way) }); facts.length = 0; show('dark'); };
  const flash = async () => {
    said = '';
    const r = await run('watch', 'flash', { points: 3 });
    if (!r) return;
    if (r.state !== 'ok') { failed++; said = r.text && !/didn.t answer/.test(r.text) ? r.text : 'Rapt sent a flash and got no reply'; return dark(); }
    failed = 0; show('saw');
  };
  const keep = async (then = true) => {
    keeping = true;
    const r = await ask('keep', { way, slow });
    keeping = false;
    if (r.state === 'ok') saveSettings({ lightsWay: way, lightsSlow: slow || undefined });
    if (open && then) flash();
  };
  const start = () => { way = 0; slow = slowed = false; failed = 0; facts.length = 0; go(); };
  ov.el.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (keeping && act !== 'ok') return;   // (an answer is being kept: a second press of it must not count as another)
    if (act === 'now') { count = 1; skip?.(); }
    else if (busy && (act === 'again' || act === 'flash')) { more = true; step.querySelector('.fx').textContent = WILL[act]; }   // (the lights go on as they are)
    else if (act === 'ok3') { if (!seen()) keep(false); show('works'); }
    else if (act === 'yes') keep();
    else if (act === 'no') next();
    else if (act === 'again') go();
    else if (act === 'flash') flash();
    // the slow colours were seen: lamps that fade in miss a quick flash, so slower ones, then he is told
    else if (act === 'dark') { if (slow) { said = MISSED; saveSettings(UNSEEN); dark(); } else { slow = slowed = true; way = seen() ? settings().lightsWay : way; keep(); } }
    // one flash that failed doesn't undo a way that was seen
    else if (act === 'retry') { if (said && said !== MISSED && seen() && failed < 2) flash(); else start(); }
    else if (act === 'ok') ov.close();
    else if (act === 'glow') { ov.close(); glow(draw); }
  });
  if (seen() && !fresh) flash(); else go();
}

export async function tryFlash(draw = () => {}) {
  if (flashMode() === 'edge') return edge(3);
  lightsSheet(draw);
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
