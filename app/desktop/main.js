// Rapt for Windows: start-up, the top bar, the keys, Back, Offline (design/ui-v1/desktop-v1/SPEC.md
// 2, 3, 8). The bridge goes first: the TV modules below read it when they load (bridge.js).
import './bridge.js';
import { S, on, emit, settings, store } from '../tv/js/state.js';
import { resume, accountFacts } from '../tv/js/session.js';
import { startNba, myGame, nba, liveShown, gameById, show as gameView } from '../tv/js/games.js';
import { busy, ensure, catalog } from '../tv/js/catalog.js';
import { staleGuides } from '../tv/js/guide.js';
import { launchReady } from '../tv/js/launch.js';
import { initSubs } from '../tv/js/subs.js';
import { playLive, playGame } from '../tv/js/player.js';
import { register as tvRegister } from '../tv/js/router.js';
import { sleep } from '../tv/js/util.js';
import { ic, esc, register, go, push, back, forward, current, onNav, nav, canBack, floatOpen, closeTopFloat, menu, confirm } from './ui.js';
import { match, tip, openSheet } from './keys.js';
import * as player from './player.js';
import * as palette from './palette.js';
import * as mv from './multiview.js';
import * as rem from './reminders.js';
import home from './home.js';
import live, { dayPage } from './live.js';
import nbaTab, { gamePage, teamScreen, sectionStep as nbaSection } from './nba.js';
import lib from './library.js';
import saved from './saved.js';
import detail from './detail.js';
import person from './person.js';
import search from './search.js';
import account from './account.js';
import signin from './signin.js';
import { toast } from '../tv/js/ui.js';
import { startLater } from '../tv/js/account/flow.js';
import * as acct from '../tv/js/account/acct.js';
import { username, initial } from '../tv/js/username.js';
import { noProvider, WORDS } from '../tv/js/noprov.js';
import { syncStatus } from '../tv/js/account/sync.js';
// The account button (SPEC 3.3): synced, offline or sign in
const acctWord = () => (!acct.me() ? 'Account · sign in' : /offline|error/.test(syncStatus().state) ? 'Account · offline' : 'Account · synced');
import { endSession } from '../tv/js/state.js';

const T = window.tuner || null;
const root = document.documentElement;
window.__dkAcc = username;   // (the letter in the corner)
window.__phAcc = window.__dkAcc;
[home, live, dayPage, nbaTab, gamePage, teamScreen, lib, saved, detail, person, search, account, signin].forEach(register);
// The TV's own code pushes its pages by name (replay.js: the game page; actions.js: a title's page): its router's
// screens are stand-ins that open the desktop's page instead.
const FORWARD = { detail: (p) => push('detail', { title: p.title }), person: (p) => push('person', p), game: (p) => push('game', { id: p.id }), team: (p) => (p.abbr ? push('team', { abbr: p.abbr }) : go('nba')), account: () => go('account'), first: () => go('signin'),
  home: () => go('home'), live: () => go('live'), nba: () => go('nba'), movie: () => go('lib', { seg: 'movie' }), series: () => go('lib', { seg: 'series' }), saved: () => go('saved'), search: () => go('search') };
for (const [name, f] of Object.entries(FORWARD)) tvRegister({ name, enter: (el, params) => f(params || {}) });

// ---------- the top bar ----------
// One bar, 56 px, the window's own title bar at the same time: Back in the page's margin (so nothing moves when it
// comes and goes), the logo, the six sections as words, then what plays in the mini player, the search and the account,
// and Windows' caption buttons. Over Home's and a title's picture it is clear and turns solid as the page scrolls.
// While the player is open it is the player's 40 px strip.
const tbar = document.getElementById('dk-tbar');
const SECTIONS = [['home', 'Home'], ['live', 'Live'], ['nba', 'NBA'], ['movie', 'Movies'], ['series', 'Series'], ['saved', 'Saved']];
const secOf = () => { const t = nav.tab; if (t === 'lib') return nav.tabParams?.seg === 'series' ? 'series' : 'movie'; return t; };
const OVER = new Set(['home', 'detail', 'person', 'lib', 'game']);   // the pages whose picture runs up under the bar
// his team's live game, beside NBA: the score (or just Live while a score is hidden). Not on Home while its game is lit
function liveMark() {
  const g = myGame();
  if (!liveShown(g)) return '';
  const v = gameView(g);
  const sc = !v.hidden && v.g.away.score != null && v.g.home.score != null ? `${v.g.away.abbr} ${v.g.away.score}–${v.g.home.score} ${v.g.home.abbr}` : 'Live';
  return `<span class="tb-lv"><i></i>${esc(sc)}</span>`;
}
function drawBar() {
  root.classList.toggle('narrow', innerWidth < 1100);
  caption();
  if (player.theater()) { tbar.className = 'tbar strip'; tbar.innerHTML = player.stripHtml(); tbar._html = ''; return; }
  const sel = mv.isOpen() ? '' : secOf(), mini = player.miniState();
  const upd = (window.TUNER_NATIVE.updates.status() || {}).state === 'ready';
  const n = initial();
  const items = SECTIONS.map(([k, l], i) => `<button class="tb-i${sel === k ? ' sel' : ''}" data-sec="${k}"${sel === k ? ' aria-current="page"' : ''} data-tip="${esc(`${l} · Ctrl ${i + 1}`)}"><span>${l}</span>${k === 'nba' ? liveMark() : ''}</button>`).join('');
  const html = `<button class="tb-back${canBack() ? '' : ' off'}" data-act="back" aria-label="Back" data-tip="${esc(tip('Back', 'back'))}">${ic('back')}</button>
    <button class="tb-logo" data-sec="home" aria-label="Rapt, Home"><img src="tv/brand/assets/lockup-compact.svg" alt="Rapt" draggable="false"></button>
    <nav class="tb-nav" aria-label="Sections">${items}</nav>
    <div class="tb-r">${S.offline ? `<span class="offl">${ic('globe')}<span>${accountFacts().ended ? 'Subscription ended' : 'Provider not answering'}</span></span>` : ''}${mini ? `<button class="tb-np" data-act="np" data-tip="Back to the player · Ctrl P">${ic('pip')}<span>${esc(mini.title)}</span></button>` : ''}
      ${S.acc && !noProvider() ? `<button class="omni sq${mv.isOpen() ? ' sel' : ''}" data-act="mv" data-tip="Multiview · Ctrl Shift M" aria-label="Multiview">${ic('grid')}</button>` : ''}<button class="omni" data-act="palette" data-tip="Search · Ctrl K" aria-label="Search">${ic('search')}<span>Search</span></button>
      ${S.acc ? `<button class="avatar${n ? '' : ' none'}${current() === 'account' && !mv.isOpen() ? ' sel' : ''}" data-act="me" aria-label="${esc(acctWord())}" data-tip="${esc(acctWord())}">${n ? esc(n) : ic('user')}${upd ? '<i class="dotu"></i>' : ''}</button>` : ''}</div>`;
  if (tbar._html !== html) { tbar.innerHTML = html; tbar._html = html; }
  shade();
}
function shade() {
  if (player.theater()) return;
  const el = document.querySelector('#dk-pages > section:not([hidden])');
  tbar.className = `tbar${OVER.has(current()) ? ' over' : ''}${(el?.scrollTop || 0) > 12 ? ' down' : ''}`;
  el?.classList.toggle('is-down', (el.scrollTop || 0) > 12);
  el?.style.setProperty('--sd', Math.min(1, (el.scrollTop || 0) / 320).toFixed(2));
}
document.getElementById('dk-pages').addEventListener('scroll', shade, { capture: true, passive: true });
// Windows draws its own caption buttons over the bar: as tall as the bar, clear, so the picture runs under them too
let capH = 0;
function caption() {
  const h = player.theater() ? 40 : 56;
  if (h !== capH) { capH = h; T?.win?.titlebar?.({ height: h, color: '#00000000', symbol: '#D2CEE2' }); }
}
function meMenu(at) {
  const upd = (window.TUNER_NATIVE.updates.status() || {}).state === 'ready';
  menu(acctWord(), [
    upd ? { label: 'Restart to update', icon: 'refresh', run: () => window.TUNER_NATIVE.updates.install?.() } : null,
    { label: 'Account and settings', icon: 'user', key: 'Ctrl ,', run: () => go('account') },
    noProvider() ? null : { label: 'Multiview', icon: 'grid', key: 'Ctrl Shift M', run: () => mv.open() },
    { label: 'Keyboard shortcuts', icon: 'kbd', key: '?', run: () => openSheet() },
  ], { at });
}
tbar.addEventListener('click', (e) => {
  if (e.target.closest('.tb-lv')) { const g = myGame(); if (g) { if (mv.isOpen()) mv.close(); return push('game', { id: g.id }); } }   // (the score opens that game)
  const s = e.target.closest('[data-sec]');
  if (s) return goSection(s.dataset.sec);
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'back') { if (player.theater()) player.leave(); else back(); }
  if (a === 'palette') palette.open();
  if (a === 'mv') { if (mv.isOpen()) mv.close(); else mv.open(); }
  if (a === 'me') { const r = b.getBoundingClientRect(); meMenu({ r: r.right, y: r.bottom + 10 }); }
  if (a === 'np') player.fromMini();
  if (a === 'pback') player.leave();
});
function goSection(k) {
  if (mv.isOpen()) mv.close();
  if (player.theater()) player.leave();
  if (k === 'movie' || k === 'series') return go('lib', { seg: k });
  go(k);
}
const redraw = drawBar;
onNav(redraw);
on('nba', drawBar);
window.addEventListener('dk-bar', drawBar);
on('player-ui', redraw);
on('offline-state', drawBar);
window.TUNER_NATIVE.updates.onStatus(drawBar);
window.addEventListener('resize', drawBar);
// a page opened while the player fills the window (the palette, Search, Settings, a reminder) would open behind it: the
// player steps aside, a channel into the mini player
let stayPlaying = false;
onNav(() => { if (!stayPlaying && player.theater()) player.leave(); });

// ---------- the keyboard ----------
// the ring only after a key moved the focus, gone on the next mouse move (SPEC 3)
document.addEventListener('mousemove', () => root.classList.remove('kb'), { passive: true });
document.addEventListener('mousedown', () => root.classList.remove('kb'), { passive: true });
document.addEventListener('keydown', (e) => { if (e.key === 'Tab') root.classList.add('kb'); }, true);   // (Tab shows where the focus is, over the player too)
const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable) && !a.readOnly; };
const BROWSE = new Set(['home', 'lib', 'saved', 'search', 'detail', 'person', 'nba', 'game', 'team', 'account', 'day']);
function scopes() {
  if (mv.isOpen()) return ['Multiview', 'Windows and screens', 'Everywhere'];
  if (player.open()) return [...(player.isLive() ? ['Live TV'] : []), 'The player', 'Windows and screens', 'Everywhere'];
  if (current() === 'live') return ['The guide', 'Browsing', 'Windows and screens', 'Everywhere'];
  return ['Browsing', 'Windows and screens', 'Everywhere'];
}
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented) return;
  // palette and sheets own their keys while open (palette.js, ui.js menus)
  if (palette.isOpen() && palette.key(e)) return;
  const inField = typing();
  if (e.key === 'Escape') {
    e.preventDefault();
    if (palette.isOpen()) return palette.close();
    if (floatOpen()) return closeTopFloat();
    if (mv.isOpen()) return mv.escape();
    if (player.open()) return player.escape();
    if (inField) { document.activeElement.blur(); if (current() !== 'signin') return; }
    back();
    return;
  }
  if (floatOpen() && !inField && menuKeys(e)) return;
  // a text field keeps its keys; only chords reach the app
  const sc = scopes();
  const id = match(e, inField ? ['Everywhere'].filter(() => e.ctrlKey || e.altKey || /^F\d+$/.test(e.key)) : sc);
  if (!id) { if (!inField && !floatOpen() && arrows(e)) return; return; }
  if (floatOpen() && !id.startsWith('p-') && !['palette', 'sheet'].includes(id)) { if (!inField && arrows(e)) return; }
  const done = run(id, e);
  if (done !== false) { e.preventDefault(); e.stopPropagation(); }
}, true);
function run(id, e) {
  if (id.startsWith('p-') || id.startsWith('l-')) return player.key(id, e);
  if (id.startsWith('m-')) return mv.key(id, e);
  if (id === 'g-digits') return digit(e.key);
  if (id.startsWith('g-')) return live.key?.(id, e) ?? false;
  switch (id) {
    case 'palette': return palette.open();
    case 'search': return go('search');
    case 'sheet': return openSheet();
    case 'section': { const n = +e.key - 1; if (SECTIONS[n]) goSection(SECTIONS[n][0]); return; }
    case 'back': return /right|forward/i.test(e.key) ? forward() : back();
    case 'settings': return go('account');
    case 'fullwin': return T?.win?.fullscreen();
    case 'mini': return player.toggleMini();
    case 'multiview': return mv.isOpen() ? mv.close() : mv.open();
    case 'remind': return rem.remindFocused();
    case 'addmv': { const g = document.activeElement?.closest?.('[data-g]')?.dataset.g; const gm = g && gameById(g); if (gm) return mv.addGame(gm); return mv.open(); }
    case 'print': return window.print();
    case 'w-top': return player.toggleTop();
    case 'w-snap': return T?.mini?.snap(/left/i.test(e.key) ? 'left' : 'right');
    case 'w-tray': return T?.win?.tray();
    case 'digits': if (current() === 'home' || current() === 'live') return digit(e.key); return false;
    case 'menu': { const a = document.activeElement; if (a && a !== document.body) { const r = a.getBoundingClientRect(); a.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + r.height / 2 })); } return; }
    case 'playnow': return playNow();
    case 'open': return false;   // (Enter clicks the focused button itself)
    case 'top': { const el = document.querySelector('#dk-pages > section:not([hidden])'); el?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    case 'rowpage': return rowPage(/down/i.test(e.key) ? 1 : -1);
    case 'save': case 'notint': return cardKey(id);
    case 'nbasec': if (current() === 'nba') return nbaSection(/right/i.test(e.key) ? 1 : -1); return false;
    case 'move': return arrows(e) ? undefined : false;
    default: return false;
  }
}
// menus: ↑ ↓ through the rows
function menuKeys(e) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false;
  const top = [...document.querySelectorAll('#floats .fl')].pop();
  const rows = [...(top?.querySelectorAll('.lr:not(.dis, .info, .who-row), .menu [data-act], .sheet button, .sheet input') || [])];
  if (!rows.length) return false;
  const i = rows.indexOf(document.activeElement);
  rows[(i + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length]?.focus();
  root.classList.add('kb');
  e.preventDefault();
  return true;
}
// arrows move the focus the way the D-pad does: to the nearest focusable thing in that direction (spatial)
const FOCUSABLE = 'button:not([disabled]):not(.dis), a[href], input, [tabindex]:not([tabindex="-1"])';
function arrows(e) {
  const dir = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r' }[e.key];
  if (!dir || e.altKey || e.ctrlKey || e.metaKey) return false;
  const scope = [...document.querySelectorAll('#floats .fl')].pop() || document.getElementById('dk');
  const cur = document.activeElement && scope.contains(document.activeElement) ? document.activeElement : null;
  const all = [...scope.querySelectorAll(FOCUSABLE)].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && x.offsetParent !== null && !x.closest('[hidden]'); });
  if (!all.length) return false;
  e.preventDefault();
  root.classList.add('kb');
  if (!cur) { const first = all.find((x) => x.closest('#dk-pages')) || all[0]; first.focus(); first.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return true; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  const wide = !!cur.closest('.sr-res');   // (Search: cards of every width under each other, so what stands over it counts, not the middles)
  let best = null, bd = Infinity;
  for (const x of all) {
    if (x === cur || (wide && dir === 'u' && !x.closest('#dk-pages'))) continue;   // (up from the results: the field, not the top bar)
    const b = x.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    const ok = dir === 'r' ? b.left >= a.right - 4 : dir === 'l' ? b.right <= a.left + 4 : dir === 'd' ? b.top >= a.bottom - 4 : b.bottom <= a.top + 4;
    if (!ok) continue;
    const main = dir === 'l' || dir === 'r' ? Math.abs(dx) : Math.abs(dy), cross = dir === 'l' || dir === 'r' ? Math.abs(dy) : wide ? Math.max(0, b.left - a.right, a.left - b.right) : Math.abs(dx);
    const d = main + cross * 2.5;
    if (d < bd) { bd = d; best = x; }
  }
  if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
  return true;
}
function rowPage(d) {
  const rows = [...document.querySelectorAll('#dk-pages > section:not([hidden]) .row')];
  if (!rows.length) return;
  const a = document.activeElement?.closest('.row');
  const i = Math.max(0, Math.min(rows.length - 1, (a ? rows.indexOf(a) : -1) + d));
  const b = rows[i].querySelector('button');
  if (b) { b.focus({ preventScroll: true }); rows[i].scrollIntoView({ block: 'center', behavior: 'smooth' }); root.classList.add('kb'); }
}
function playNow() {
  const a = document.activeElement;
  if (!a) return;
  a.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
}
function cardKey(id) { document.activeElement?.dispatchEvent(new CustomEvent('cardkey', { bubbles: true, detail: id })); }
// digits tune (the TV's rule: the number shows in the one box, then tunes after a rest)
let digits = '', digT = 0;
function digit(d) {
  digits = (digits + d).slice(-4);
  palette.showDigits(digits);
  clearTimeout(digT);
  digT = setTimeout(() => { const n = +digits; digits = ''; palette.showDigits(''); tuneNumber(n); }, 1400);
}
export function tuneNumber(n) {
  const list = catalog.live?.items || [];
  const ch = list.find((c) => !c._sep && +c.num === n);
  if (!ch) { import('../tv/js/ui.js').then((u) => u.toast(noProvider() ? WORDS.live[0] : `No channel ${n}`)); return; }
  playLive(ch, list.filter((c) => !c._sep), 'All channels');
}

// ---------- the mouse's own buttons (back / forward), the wheel on Home ----------
document.addEventListener('mouseup', (e) => { if (e.button === 3) { e.preventDefault(); if (player.open()) player.leave(); else back(); } if (e.button === 4) { e.preventDefault(); forward(); } });
// tooltips: after a 600 ms rest, every button's ends with its key (SPEC 3)
let tipT = 0, tipEl = null;
document.addEventListener('mouseover', (e) => {
  const t = e.target.closest?.('[data-tip]:not([data-tip=""])');
  if (t === tipEl) return;
  tipEl = t;
  clearTimeout(tipT);
  document.getElementById('dk-tip')?.remove();
  if (!t) return;
  tipT = setTimeout(() => {
    if (!t.isConnected || tipEl !== t) return;
    const r = t.getBoundingClientRect(), d = document.createElement('div');
    d.id = 'dk-tip'; d.className = 'dk-tip'; d.textContent = t.dataset.tip;
    document.getElementById('floats').appendChild(d);
    const w = d.offsetWidth;
    d.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2))}px`;
    d.style.top = `${r.bottom + 8 > innerHeight - 30 || t.closest('.gcard') ? r.top - 32 : r.bottom + 8}px`;
  }, 600);
}, true);
document.addEventListener('mousedown', () => { clearTimeout(tipT); document.getElementById('dk-tip')?.remove(); }, true);

// an arrow only where there is more that way
function ends(row) { const c = row.querySelector('.cards'); if (!c) return; row.classList.toggle('at-a', c.scrollLeft < 8); row.classList.toggle('at-z', c.scrollLeft + c.clientWidth > c.scrollWidth - 8); }
document.addEventListener('scroll', (e) => { const row = e.target.classList?.contains('cards') && e.target.closest('.row'); if (row) ends(row); }, { capture: true, passive: true });
// a shelf's arrows sit at the middle of its pictures, whatever their shape
document.addEventListener('mouseover', (e) => {
  const row = e.target.closest?.('.row'), c = row?.querySelector('.cards > *');
  if (c && !row.querySelector('.ra') && row.closest('.pg-detail, .pg-person, .pg-search')) row.insertAdjacentHTML('beforeend', `<button class="ra l" data-ra="-1" tabindex="-1" aria-label="Scroll back">${ic('chevL')}</button><button class="ra r" data-ra="1" tabindex="-1" aria-label="Scroll on">${ic('chevR')}</button>`);
  const ra = row?.querySelector('.ra');
  if (!ra || !c) return;
  const b = c.querySelector('.box, .ph') || c;
  ends(row);
  row.style.setProperty('--at', `${Math.round(b.offsetHeight / 2 + c.offsetTop - (ra.offsetHeight || 40) / 2)}px`);
}, { passive: true });

// (Home's arrows have their own click; these are a title's page, a person's and Search)
document.addEventListener('click', (e) => {
  const ra = e.target.closest?.('.pg-detail .ra, .pg-person .ra, .pg-search .ra'), c = ra?.closest('.row').querySelector('.cards');
  if (c) c.scrollBy({ left: +ra.dataset.ra * (c.clientWidth - 120), behavior: 'smooth' });
});

// ---------- the account, offline ----------
busy.showing = (k) => current() === (k === 'live' ? 'live' : 'lib');
busy.gameOn = () => !nba.stale && myGame()?.state === 'in';
on('session', () => { S.offline = false; offline(false); if (S.acc) startNba(); redraw(); rem.trayNext(); });
on('signed-out', (e) => go('signin', { provider: true, error: e.text, acc: e.acc }));
// airglow accounts: signed out here or from elsewhere; a provider that left with the account
on('acct-out', (r) => { if (!S.acc) go('signin', { error: r?.line || '' }); });
on('acct-provider-gone', () => { store.del('active'); endSession(); go('signin', { provider: true }); });
// (account/flow.js: a provider added or changed on another device is open here now)
on('provider-switched', (a) => { stayPlaying = true; go('home'); stayPlaying = false; toast(`Now using ${a.name || 'your new provider'}, from your Rapt account`, 6000); });
on('acct-sync', drawBar);
for (const e of ['acct', 'username', 'acct-data']) on(e, drawBar);
// Play or Watch without a provider (player.js, replay.js, multiview.js)
on('need-provider', () => confirm({ title: WORDS.watch, text: WORDS.watchText, yes: WORDS.addTv, no: 'Not now', yesFirst: true, onYes: () => emit('add-provider') }));
on('add-provider', () => go('signin', { add: true, from: nav.tab, fromParams: nav.tabParams }));
on('acct', drawBar);
on('nba', () => rem.trayNext());
let offT = 0;
function offline(onOff) { document.body.classList.toggle('offline', !!onOff); emit('offline-state'); }
on('offline', () => {
  offline(true);
  clearTimeout(offT);
  const retry = () => {
    if (!S.src || !S.offline) { offline(false); return; }
    S.src.login().then((d) => { S.offline = false; S.info = d; offline(false); staleGuides(); emit('online'); }).catch(() => { offT = setTimeout(retry, 30000); });
  };
  offT = setTimeout(retry, 30000);
});
// a notification's Watch, the tray's menu, a second launch with an action
T?.onAction?.((a) => {
  if (!a) return;
  if (a.kind === 'game') { const g = gameById(a.id); if (a.watch && g) playGame(g, { none: () => push('game', { id: a.id }) }); else push('game', { id: a.id }); }
  if (a.kind === 'tune') { const ch = catalog.live?.byId.get(String(a.id)); if (ch) playLive(ch, catalog.live.items, 'All channels'); }
  if (a.kind === 'multiview') mv.open();
});

async function start() {
  initSubs();
  launchReady();   // (its "done" lets the guide scans start)
  drawBar();
  if (resume()) {
    await Promise.race([ensure('live').catch(() => null), sleep(700)]);
    if (S.acc && !current()) go('home');   // (refused meanwhile: the provider's login is already up, with why)
  } else go('signin');
  redraw();
  rem.trayNext();
  startLater();
  window.__desktopReady = true;
}
start();

if (window.TUNER_TEST || new URLSearchParams(location.search).has('test')) {
  window.__tunerTest = { go, push, back, emit, state: () => ({ desktop: true, screen: current(), acc: !!S.acc && !noProvider(), games: nba.today.length, team: settings().nbaTeam || 'MEM', player: player.testState(), mv: mv.testState() }), player, mv, palette };
}
void store; void menu;
