// First launch and sign-in (design/ui-v1/no-provider/SPEC.md): Welcome, then the setup page (live TV, films and series,
// your team: each can wait, Go to Home is always there). A provider's login: the type path (one field takes a full get.php
// link and fills the rest) and a progress screen; the team's page has all 30, and whether its scores wait.
// Text fields open the TV keyboard only when you press OK on them.
import { $, esc, ic, host, teamVars, teamStrip } from '../util.js';
import { S, settings, saveSettings, emit } from '../state.js';
import { ensure, catalog } from '../catalog.js';
import { signIn, switchTo, useWithoutProvider } from '../session.js';
import { noProvider, WORDS, hubWords } from '../noprov.js';
import { addWays } from './addons.js';
import * as A from '../addons.js';
import { anyPlayingAddon } from '../imdb.js';
import { setShield, favTeam } from '../games.js';
import { tc } from '../nba/common.js';
import { go, current, returnFrom } from '../router.js';
import { focus } from '../focus.js';
import * as acct from '../account/acct.js';
import { startTvSignIn } from '../account/device.js';
import { afterSignIn, accountProvider, accountLine } from '../account/flow.js';
import { askMerge } from './merge.js';
import { qrSvg } from '../qr.js';
import { wallHtml, cardArt } from '../startart.js';
import { username, initial } from '../username.js';

// Steps: 'door' (Get started · Sign in on your phone), 'hub' (what to set up), 'welcome' (the provider's choices), 'type',
// 'm3u', 'verify', 'team'; and for an airglow account (design/ui-v1/accounts-v1, 01): 'code', 'acctType', 'acctVerify'.
let el, step = 'door', err = '', errAt = '', add = false, hub = false;   // (hub: came from the setup page, and goes back to it)
let codeFrom = 'door';   // where the phone's code was asked for: Back goes there
let codeState = null, stopCode = null, acctBusy = false;
let seq = 0, tried = null, connected = false;   // the sign-in in flight (Back while connecting cancels it)
const TEAMS = window.NBA.TEAMS;
const lockup = (h) => `<img src="tv/brand/assets/lockup.svg" height="${h}" alt="Rapt">`;

// The first screen (SPEC 1): straight in, or the account first when it was just signed out of
function door() {
  const line = acct.signedOutLine() || err;
  const phone = (c) => `<span class="${c} fx" tabindex="-1" data-act="phone">${ic('phone')}${line ? 'Sign in on your phone' : 'I have a Rapt account'}</span>`, start = (c) => `<span class="${c} fx" tabindex="-1" data-act="noacct">${line ? 'Go on without an account' : 'Get started'}</span>`;
  return `${wallHtml()}<div class="center-col" style="top:${line ? 104 : 118}px">${lockup(72)}
    <div class="t-head" style="margin-top:36px">${WORDS.hello[0]}</div>
    ${line ? `<div class="t-body" style="margin-top:10px;color:var(--a-text-1);display:flex;align-items:center;gap:6px">${ic('info', 'sm')}<span>${esc(line)}</span></div>`
    : `<div class="t-body" style="margin-top:10px;width:640px;text-wrap:balance;color:var(--a-text-1)">${WORDS.hello[1]}</div>`}
    <div class="row-flex" data-row style="gap:20px;margin-top:34px">${line ? phone('btn') + start('btn2') : start('btn') + phone('btn2')}</div>
    <div class="t-cap" style="margin-top:16px;color:var(--a-text-1)">No account needed. Got an invite? Your setup follows you to every device.</div>
  </div>`;
}
// The setup page (SPEC 2): three things, in any order, none of them needed
export function hubState() {
  const ads = A.enabled(), live = !!S.acc && !noProvider(), films = anyPlayingAddon();
  const team = TEAMS.find((x) => x.abbr === favTeam());
  return { live, films, ads: ads.length, team: team ? `${team.city} ${team.name}` : '' };
}
function hubPage() {
  const h = hubState(), any = !!(h.live || h.films || h.team);
  const card = (act, icon, t, text, done, line) => `<div class="hb-card fx" tabindex="-1" data-act="${act}">${cardArt[act](favTeam())}<span class="hb-ic${done ? ' ok' : ''}">${ic(done ? 'check' : icon)}</span><b>${t}${act === 'hubteam' && !done ? `<i class="st-free">${WORDS.hubFree}</i>` : ''}</b><span class="tx">${esc(text)}</span><span class="st">${esc(line)}${ic('chevR', 'sm')}</span></div>`;
  return `<div class="abs" style="left:48px;top:27px">${lockup(40)}</div>
    <div class="abs t-head" style="left:48px;top:84px">${hubWords(h.live, h.films, h.team)[0]}</div>
    <div class="abs" data-row style="right:48px;top:33px"><span class="hb-you fx" tabindex="-1" data-act="hubname"><span class="avatar${initial() ? '' : ' none'}">${initial() || ic('user', 'sm')}</span><span class="ellipsis">${esc(username() || 'Pick a username')}</span></span></div>
    <div class="abs t-body" style="left:48px;top:120px;width:864px">${hubWords(h.live, h.films, h.team)[1]}</div>
    <div class="abs hb-row" data-row>
      ${card('hubteam', 'ball', 'Your NBA team', h.team || WORDS.hubTeam, !!h.team, h.team ? 'Change' : 'Pick a team')}
      ${card('hubfilms', 'film', 'Films and series', h.films ? `${h.ads} add-on${h.ads === 1 ? '' : 's'} on this TV` : h.ads ? WORDS.hubFilmsNone : WORDS.hubFilms, h.films, h.films ? 'Add more' : h.ads ? 'Add one that plays' : 'Set up')}
      ${card('hubtv', 'tv', 'Live TV', h.live ? S.acc.name || 'Your provider is in' : WORDS.hubTv, h.live, h.live ? 'Change' : WORDS.add)}
    </div>
    <div class="abs row-flex" data-row style="left:48px;top:444px;gap:16px"><span class="${h.live || h.films ? 'btn' : 'btn2'} fx" tabindex="-1" data-act="done" style="transform-origin:0 50%">${WORDS.toHome[any ? 1 : 0]}</span></div>`;
}
const drawHub = (keep) => { step = 'hub'; draw(); if (keep) focus(el.querySelector(`[data-act="${keep}"]`)); };
const hubGo = () => { const h = hubState(); return h.live || h.films ? 'done' : h.team ? 'hubfilms' : 'hubteam'; };   // (something to watch is in: on to Home; else the team, which costs nothing, then films)
const LETTER = (c) => `<span>${esc(c)}</span>`;
// 01: the code, the QR, the three steps, the waiting card (SPEC 3.1)
function codeScreen() {
  const c = codeState, h = esc(c?.host || acct.host().replace(/^https?:\/\//, ''));
  const code = c?.code || '';
  const letters = code ? `${[...code.slice(0, 3)].map(LETTER).join('')}<i></i>${[...code.slice(3)].map(LETTER).join('')}` : '<span>·</span><span>·</span><span>·</span><i></i><span>·</span><span>·</span><span>·</span>';
  return `<div class="abs" style="left:48px;top:27px">${lockup(40)}</div>
    <div class="abs t-head" style="left:48px;top:84px">Sign in on your phone</div>
    <div class="abs" style="left:48px;top:132px;width:540px"><ol class="ad-steps"><li>Scan the code with your phone's camera, or open <b>${h}/tv</b> and type the letters below.</li><li>Sign in to your Rapt account there. No account yet? Make one at <b>${h}/signup</b> with your invite.</li><li>Tap <b>Sign in the TV</b>. This screen moves on by itself.</li></ol>
      <div class="ag-code" id="agCode">${letters}</div>
      <div class="t-cap" style="margin-top:10px;display:flex;align-items:center;gap:6px">${c?.expired ? `${ic('info', 'sm')}<span>The code ran out · here is a new one</span>` : c?.error ? `${ic('info', 'sm')}<span>${esc(c.error)}</span>` : 'The code works for 10 minutes'}</div></div>
    <div class="abs" style="left:664px;top:84px;width:248px;text-align:center">${c?.link ? `<span class="ag-qr">${qrSvg(c.link, 200)}</span>` : '<span class="ag-qr"></span>'}<div class="ag-qrcap"><b>${h}/tv/${esc(code)}</b>The code works for 10 minutes</div></div>
    <div class="card ag-wait" data-row><svg class="ag-spin lg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg><div class="grow" style="min-width:0"><b>Waiting for your phone</b><div class="t-cap">Your provider login, Stremio add-ons, TMDB key, Saved and history come to this TV by themselves, locked for it. Nothing else to sign in to.</div></div><span class="btn2 sm fx" tabindex="-1" data-act="acctType">Type email and password</span></div>
    <div class="ag-hint"><span>Back returns to the choices</span></div>`;
}
// The typed fallback: today's field screen with Email and Password
function acctTypeScreen() {
  return `<div class="abs" style="left:48px;top:27px">${lockup(40)}</div>
    <div class="abs t-head" style="left:48px;top:96px">Sign in to Rapt</div>
    <div class="abs t-body" style="left:48px;top:132px;width:600px">Your provider, add-ons and history come with it. Easier from your phone: Back, then Sign in on your phone.</div>
    <div class="abs" data-col style="left:48px;top:176px;width:520px">${fld('fEmail', 'Email', 'you@example.com', 'email')}${fld('fAPass', 'Password', 'Password', 'password')}${errLine('pass')}</div>
    <div class="abs row-flex" data-row style="left:48px;top:${err ? 400 : 380}px;gap:14px"><span class="btn fx" tabindex="-1" data-act="acctGo" style="transform-origin:0 50%">${acctBusy ? 'Signing in…' : 'Sign in'}</span><span class="t-cap">Back returns to the code</span></div>`;
}
function acctVerify(st) {
  const spin = '<svg class="ic" viewBox="0 0 24 24" style="width:28px;height:28px;color:var(--a-pink)"><path d="M12 3a9 9 0 1 0 9 9"/></svg>';
  const r = (done, t, v) => `<div class="vrow">${done ? `<span class="okdot">${ic('check')}</span>` : spin}<span class="grow">${t}</span><span class="t-cap">${esc(v)}</span></div>`;
  const m = acct.me();
  return `<div class="center-col" style="top:96px"><div class="t-head">${esc(st.name ? `Signed in as ${st.name}` : 'Signing in')}</div>
    <div class="card" style="width:560px;margin-top:24px;padding:12px 20px">${r(true, 'Account', m?.email || '')}${r(st.synced, st.synced ? 'Your account, unlocked on this TV' : 'Putting them together', st.synced ? accountLine() : '')}${r(st.ch, 'Channels', st.ch ? st.ch.toLocaleString() : st.synced ? 'loading' : '')}</div>
    <div class="t-body" style="margin-top:18px">${esc(st.note || 'Home opens as soon as channels are in.')}</div></div>`;
}

function welcome() {
  const saved = refused ? S.accounts.filter((a) => a.id !== refused.id) : S.accounts;
  return `<div class="abs" style="left:48px;top:27px">${lockup(40)}</div>
    ${refused ? refused.server ? `<div class="abs card st-tried"><div class="t-label">Tried with</div><div class="tr"><span>Server</span><b class="ellipsis">${esc(host(refused.server))}</b></div><div class="tr"><span>Username</span><b class="ellipsis">${esc(refused.username || '')}</b></div></div>` : '' : `<div class="abs st-side-art">${cardArt.hubtv()}</div>`}
    <div class="abs" style="left:48px;top:84px;width:540px"><div class="t-head"${refused ? ' style="display:flex;align-items:center;gap:12px"' : ''}>${refused ? `${ic('warn')}<span>${esc(refused.server ? 'Your provider' : refused.name || 'Your provider')} didn't accept your login</span>` : add && S.accounts.length ? 'Add another provider' : 'Add an IPTV provider'}</div>
      <div class="t-body" style="margin-top:8px">${refused ? `${refused.type === 'm3u' ? WORDS.refusedLink : WORDS.refused}` : WORDS.prov}</div>
      ${err && !refused ? `<div class="t-body" style="margin-top:10px;color:var(--a-text-1);display:flex;align-items:center;gap:6px">${ic('info', 'sm')}<span>${esc(err)}</span></div>` : ''}</div>
    <div class="abs" style="left:48px;top:${err && !refused ? 276 : refused ? 204 : 240}px;width:864px">
      <div class="row-flex org-l" data-row style="gap:22px"><span class="btn fx" tabindex="-1" data-act="${refused?.type === 'm3u' ? 'm3u' : 'type'}">${ic('edit')}${refused ? refused.type === 'm3u' ? 'Fix the link' : 'Fix the login' : 'Type the login'}</span><span class="btn2 fx" tabindex="-1" data-act="${refused?.type === 'm3u' ? 'type' : 'm3u'}">${refused?.type === 'm3u' ? 'Use a server and login' : 'Use one long link (M3U)'}</span><span class="btn2 fx" tabindex="-1" data-act="later">Not now</span></div><div class="t-cap" style="margin-top:14px">${refused ? WORDS.meanwhile : 'Typing is easier with the remote in the Google TV app on your phone'}</div>
      ${acct.me() || refused ? '' : `<div class="t-label" style="margin-top:28px">Already use Rapt on a phone or PC?</div><div class="row-flex org-l" data-row style="gap:14px;margin-top:12px"><span class="btn2 sm fx" tabindex="-1" data-act="phone">${ic('phone')}Sign in on your phone</span><span class="t-cap">Your account brings its provider here</span></div>`}
      ${saved.length ? `<div class="t-label" style="margin-top:28px">Saved accounts</div><div class="row-flex org-l" data-row style="gap:12px;margin-top:10px">${saved.slice(0, 3).map((a) => `<span class="btn2 fx" tabindex="-1" data-acc="${S.accounts.indexOf(a)}" style="max-width:260px"><span class="ellipsis">${esc(a.name)}</span></span>`).join('')}</div>` : ''}
    </div>`;
}
// An error sits under the field it's about (errAt 'server' or 'pass').
const errLine = (at) => (err && errAt === at ? `<div class="t-cap" style="margin:-8px 0 12px;color:var(--a-text-1);display:flex;align-items:center;gap:6px">${ic('info', 'sm')}<span>${esc(err)}</span></div>` : '');
const fld = (id, label, ph, type = 'text', val = '') => `<div class="fld" data-row><div class="fl">${label}</div><input class="field fx" tabindex="-1" id="${id}" type="${type}" placeholder="${esc(ph)}" value="${esc(val)}" readonly spellcheck="false" autocomplete="off" style="width:100%"></div>`;
function typeIt() {
  return `<div class="abs" style="left:48px;top:27px">${lockup(40)}</div>
    <div class="abs t-head" style="left:48px;top:96px">Your provider's login</div>
    <div class="abs" data-col style="left:48px;top:150px;width:520px">
      ${fld('fServer', 'Provider link or server', 'http://line.provider.tv:8080')}${errLine('server') || '<div class="t-cap" style="margin:-2px 0 12px">A full get.php link fills in the rest. OK opens the keyboard.</div>'}
      ${fld('fUser', 'Username', 'Username')}${fld('fPass', 'Password', 'Password', 'password')}${errLine('pass')}
    </div>
    <div class="abs row-flex" data-row style="left:48px;top:${err && errAt === 'pass' ? 458 : 440}px;gap:14px"><span class="btn fx" tabindex="-1" data-act="signin" style="transform-origin:0 50%">Sign in</span><span class="t-cap">Back returns to the choices</span></div>`;
}
function m3u() {
  return `<div class="abs" style="left:48px;top:27px">${lockup(40)}</div>
    <div class="abs t-head" style="left:48px;top:96px">Load an M3U link</div>
    <div class="abs" data-col style="left:48px;top:150px;width:620px">${fld('fUrl', 'Playlist link', 'https://example.com/playlist.m3u')}<div class="t-cap" style="margin:-2px 0 12px">An Xtream get.php link signs in as a full Xtream account, with movies and series.</div></div>
    <div class="abs row-flex" data-row style="left:48px;top:300px;gap:14px"><span class="btn fx" tabindex="-1" data-act="loadm3u" style="transform-origin:0 50%">Load</span><span class="t-cap" style="display:flex;align-items:center;gap:6px${err ? ';color:var(--a-text-1)' : ''}">${err ? `${ic('info', 'sm')}<span>${esc(err)}</span>` : 'Back returns to the choices'}</span></div>`;
}
function verifying(state) {
  const spin = '<svg class="ic" viewBox="0 0 24 24" style="width:28px;height:28px;color:var(--a-pink)"><path d="M12 3a9 9 0 1 0 9 9"/></svg>';
  const r = (done, t, v) => `<div class="vrow">${done ? `<span class="okdot">${ic('check')}</span>` : spin}<span class="grow">${t}</span><span class="t-cap">${esc(v)}</span></div>`;
  return `<div class="center-col" style="top:96px"><div class="t-head">Getting your provider ready</div>
    <div class="card" style="width:520px;margin-top:24px;padding:12px 20px">${r(state.ok, state.ok ? 'Connected' : 'Connecting', state.host || '')}${r(state.ch, 'Channels', state.ch ? state.ch.toLocaleString() : state.ok ? 'loading' : '')}${r(false, 'Movies and series', 'in the background')}</div>
    <div class="t-body" style="margin-top:18px">${state.ok ? 'Home opens as soon as channels are in. The rest loads in the background.' : 'Back cancels'}</div></div>`;
}
// Your team: every team in its colours. OK picks one and moves to Done; hiding its scores is asked beside it
function teamPage() {
  const me = favTeam(), hid = settings().shield === 'mine' || settings().shield === 'all';
  const teams = [...TEAMS].sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="abs" style="left:48px;top:27px">${lockup(40)}</div>
    <div class="abs t-head" style="left:48px;top:84px">Your NBA team</div><div class="abs t-body" style="left:48px;top:120px">Its games come first on Home. You can change it in Account.</div>
    <div class="abs tm-grid" data-grid data-cols="5">${teams.map((t) => `<span class="tm fx${t.abbr === me ? ' sel' : ''}" tabindex="-1" data-team="${t.abbr}" style="${teamVars(t)};--ts:${teamStrip(t)}">${tc(t.abbr, 's24')}<b>${esc(t.name)}</b>${t.abbr === me ? ic('check', 'sm') : ''}</span>`).join('')}</div>
    <div class="abs row-flex org-l" data-row style="left:48px;top:456px;gap:22px">${me ? `<span class="btn fx" tabindex="-1" data-act="chosen">Done</span><span class="btn2 fx" tabindex="-1" data-act="hidescores">${ic(hid ? 'eyeOff' : 'eye')}Hide its scores<b class="onoff${hid ? ' on' : ''}">${hid ? 'On' : 'Off'}</b></span><span class="t-cap">For watching later without spoilers</span>` : '<span class="btn2 fx" tabindex="-1" data-act="chosen">No team for now</span>'}</div>`;
}

// (the setup page opens on the first thing not done yet, else on Go to Home)
const hubEntry = () => `[data-act="${hubGo()}"]`;
function draw(state) {
  const html = step === 'type' ? typeIt() : step === 'm3u' ? m3u() : step === 'verify' ? verifying(state || {}) : step === 'team' ? teamPage()
    : step === 'hub' ? hubPage() : step === 'door' ? door() : step === 'code' ? codeScreen() : step === 'acctType' ? acctTypeScreen() : step === 'acctVerify' ? acctVerify(state || {}) : welcome();
  el.innerHTML = html;
  el._html = html;
  const entry = step === 'type' ? '#fServer' : step === 'm3u' ? '#fUrl' : step === 'team' ? (el.querySelector('.tm.sel') ? '.tm.sel' : '.tm') : step === 'hub' ? hubEntry() : step === 'verify' || step === 'acctVerify' ? null
    : step === 'code' ? '[data-act="acctType"]' : step === 'acctType' ? (err ? '#fAPass' : '#fEmail') : '.btn';
  if (entry) focus(el.querySelector(entry));
  else document.activeElement?.blur();   // the progress screen takes no focus, so a stray OK can't cancel it
}
const val = (id) => el.querySelector('#' + id)?.value.trim() || '';

// (the form it was typed into, even when what was typed was empty)
const formOf = (a) => a.form || (a.saved ? 'welcome' : a.type === 'm3u' && a.url ? 'm3u' : a.server ? 'type' : 'welcome');
// Back to the form it came from, the values kept. A wrong password lands on Password (cleared, to retype); a timeout or an
// unreachable server keeps everything and lands on Sign in, so trying again is one OK.
function backToForm(a, e) {
  err = e?.message || '';
  const wrong = /wrong username or password/i.test(err);                       // retype the password
  const missing = /enter (your|the)/i.test(err);                               // a field left empty: go to it
  errAt = e && (wrong || (missing && !/server address/i.test(err)) || /account is/i.test(err)) ? 'pass' : 'server';   // ("Enter the server address." sits under the server)
  step = formOf(a);
  draw();
  if (step === 'type') {
    el.querySelector('#fServer').value = a.server || ''; el.querySelector('#fUser').value = a.username || '';
    if (!wrong) el.querySelector('#fPass').value = a.password || '';
    const empty = ['#fServer', '#fUser', '#fPass'].find((s) => !el.querySelector(s).value);
    // (Back while connecting, no error: on Sign in too, so trying again is one OK)
    focus(el.querySelector(e && missing && empty ? empty : e && wrong ? '#fPass' : '[data-act="signin"]'));
  }
  if (step === 'm3u') { el.querySelector('#fUrl').value = a.url || ''; focus(el.querySelector('[data-act="loadm3u"]')); }
}
async function run(a) {
  const my = ++seq, h = a.server ? host(a.server) : a.name || '';
  const gone = () => my !== seq;
  tried = a; connected = false;
  step = 'verify'; err = '';
  draw({ host: h });
  try {
    await (a.saved ? switchTo(a.saved, gone) : signIn(a, gone));
    if (gone()) return;
    connected = true;
    draw({ ok: true, host: h });
    if (a.saved) return go('home');
    const c = await ensure('live');
    draw({ ok: true, host: h, ch: c.items.length });
    if (hub || !settings().setupDone) { hub = false; drawHub(); }
    else go('home');
  } catch (e) {
    if (gone()) return;
    backToForm(a, e);
  }
}
function signInTyped() {
  let p;
  const typed = { type: 'xtream', server: val('fServer'), username: val('fUser'), password: val('fPass'), form: 'type' };
  try { p = window.Core.parseLogin(typed.server, typed.username, typed.password); } catch (e) { return backToForm(typed, e); }
  if (!p.username || !p.password) return backToForm(typed, new Error('Enter your username and password, or paste the full link.'));
  run({ type: 'xtream', ...p, name: host(p.server) });
}
function loadM3u() {
  const url = val('fUrl');
  if (!url) return backToForm({ type: 'm3u', url: '', form: 'm3u' }, new Error('Enter the playlist link.'));
  if (/get\.php\?.*username=/.test(url)) { const p = window.Core.parseLogin(url); return run({ type: 'xtream', ...p, name: host(p.server), form: 'm3u', url }); }
  run({ type: 'm3u', url, name: host(url), form: 'm3u' });
}
// A full get.php link pasted into the server field fills in the username and password.
function splitLink(input) {
  const v = input.value;
  if (!/username=/.test(v)) return;
  try { const p = window.Core.parseLogin(v); input.value = p.server; if (p.username) el.querySelector('#fUser').value = p.username; if (p.password) el.querySelector('#fPass').value = p.password; } catch {}
}
// ---------- the airglow account (design/ui-v1/accounts-v1 2.3, 3.1) ----------
function showCode() {
  if (step === 'door' || step === 'welcome') codeFrom = step;
  step = 'code'; err = ''; codeState = null; draw();
  stopCode?.();
  stopCode = startTvSignIn({
    onCode: (c) => { const exp = codeState?.renew; codeState = { ...c, expired: !!exp }; if (step === 'code') redrawCode(); },
    onExpired: () => { codeState = { ...(codeState || {}), renew: true }; },
    onDenied: () => { stopCode = null; step = 'door'; err = 'The phone said Not now'; draw(); },
    onError: (e) => { if (step !== 'code') return; codeState = { ...(codeState || {}), error: e.code === 'offline' || e.code === 'server' || e.code === 'not_ready' ? acct.WORDS.offline : e.message }; redrawCode(); },
    onDone: () => { stopCode = null; accountIn(); },
  });
}
// (only the code and the QR change: focus stays on the button)
function redrawCode() { const f = document.activeElement?.dataset?.act; draw(); if (f) focus(el.querySelector(`[data-act="${f}"]`)); }
function stopCodeFlow() { stopCode?.(); stopCode = null; codeState = null; }
async function signInTypedAcct() {
  if (acctBusy) return;
  const email = val('fEmail'), pw = el.querySelector('#fAPass')?.value || '';   // (passwords are never trimmed)
  if (!email || !pw) { err = 'Enter the email and the password.'; errAt = 'pass'; draw(); return; }
  acctBusy = true; err = ''; draw(); el.querySelector('#fEmail').value = email;
  try { stopCodeFlow(); await acct.signIn({ email, password: pw }); acctBusy = false; accountIn(); }
  catch (e) { acctBusy = false; err = e.message; errAt = 'pass'; draw(); el.querySelector('#fEmail').value = email; }
}
// Signed in: the merge question if this TV has things, the account's records, then its provider and Home
async function accountIn() {
  const st = { name: acct.displayName() };
  step = 'acctVerify'; draw(st);
  try {
    await afterSignIn((sum) => askMerge(sum));
  } catch (e) { st.note = e.code === 'offline' ? 'Your account is signed in. It syncs when Rapt\'s server answers.' : acct.WORDS.server; }
  st.synced = true; st.name = acct.displayName(); draw(st);
  if (S.acc && !noProvider()) return go('home');
  const p = accountProvider();
  if (!p) { if (!S.acc) useWithoutProvider(); if (settings().setupDone) go('home'); else drawHub(); return; }
  run({ name: p.name, saved: p });
}

// Not now (and Back) on the provider's choices: where they were opened from; Rapt goes on without one
function notNow() {
  err = '';
  if (hub) { hub = false; drawHub('hubtv'); return; }
  if (add && S.acc) { if (!returnFrom()) go(from); return; }
  if (!S.acc) useWithoutProvider();
  if (settings().setupDone) go('home'); else drawHub();
}
let refused = null;   // the provider that didn't take its login: its page says so, and the login is filled in
let opening = false, from = 'account';   // (from: the tab a provider was asked for on, where Not now goes back to)
function openField(f) {
  opening = true;
  f.readOnly = false;
  f.blur(); f.focus();   // re-focusing the now-editable field is what makes Android open the keyboard
  opening = false;
  try { f.setSelectionRange(f.value.length, f.value.length); } catch {}
}
function closeField(f, next) {
  f.readOnly = true;
  if (f.id === 'fServer') splitLink(f);
  if (next) focus(next); else focus(f);
}

export default {
  name: 'first',
  bar: false,
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const f = e.target.closest('input.field');
      if (f) { if (f.readOnly) openField(f); return; }
      const tm = e.target.closest('[data-team]');
      if (tm) {   // (OK on the picked one takes it back)
        const v = tm.dataset.team, off = v === favTeam();
        saveSettings({ nbaTeam: off ? 'none' : v }); emit('nba'); draw();
        focus(el.querySelector(off ? `[data-team="${v}"]` : '[data-act="chosen"]'));
        return;
      }
      const b = e.target.closest('[data-act],[data-acc]');
      if (!b) return;
      if (b.dataset.acc != null) { const a = S.accounts[+b.dataset.acc]; run({ name: a.name, saved: a }); return; }
      const a = b.dataset.act;
      if (a === 'hidescores') { setShield(settings().shield === 'mine' || settings().shield === 'all' ? 'off' : 'mine'); draw(); focus(el.querySelector('[data-act="hidescores"]')); return; }
      if (a === 'phone') { showCode(); return; }
      if (a === 'noacct') { acct.clearSignedOutLine(); err = ''; if (!S.acc) useWithoutProvider(); drawHub(); return; }
      if (a === 'hubtv') { hub = true; step = 'welcome'; err = ''; draw(); return; }
      if (a === 'hubfilms') { addWays(() => { if (step === 'hub' && current() === 'first') drawHub(hubState().films ? 'done' : 'hubfilms'); }); return; }
      if (a === 'hubname') { import('./account.js').then((A2) => A2.usernameScreen(() => { if (step === 'hub' && current() === 'first') drawHub('hubname'); })); return; }
      if (a === 'hubteam') { step = 'team'; draw(); return; }
      if (a === 'chosen') { saveSettings({ teamPicked: true }); drawHub(hubGo()); return; }
      if (a === 'later') { notNow(); return; }
      if (a === 'acctType') { step = 'acctType'; err = ''; draw(); return; }
      if (a === 'acctGo') { signInTypedAcct(); return; }
      if (a === 'type') { step = 'type'; err = ''; draw(); if (refused?.type === 'xtream') { el.querySelector('#fServer').value = refused.server || ''; el.querySelector('#fUser').value = refused.username || ''; focus(el.querySelector('#fPass')); } }
      else if (a === 'm3u') { step = 'm3u'; err = ''; draw(); if (refused?.type === 'm3u') el.querySelector('#fUrl').value = refused.url || ''; }
      else if (a === 'signin') signInTyped();
      else if (a === 'loadm3u') loadM3u();
      else if (a === 'done') { saveSettings({ setupDone: true }); go('home'); }
    });
    // Enter on the TV keyboard closes it and moves on; Back closes it too.
    root.addEventListener('keydown', (e) => {
      const f = e.target.closest?.('input.field');
      if (!f || f.readOnly) return;
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const order = f.id.startsWith('fE') || f.id === 'fAPass' ? ['fEmail', 'fAPass'] : ['fServer', 'fUser', 'fPass']; const i = order.indexOf(f.id); closeField(f, i >= 0 && i < order.length - 1 ? el.querySelector('#' + order[i + 1]) : el.querySelector('.btn')); }
      if (e.key === 'Escape' || e.keyCode === 4) { e.preventDefault(); e.stopPropagation(); closeField(f); }
    }, true);
    root.addEventListener('focusout', (e) => { const f = e.target.closest?.('input.field'); if (f && !f.readOnly && !opening) { f.readOnly = true; if (f.id === 'fServer') splitLink(f); } });
  },
  enter(root, params) {
    add = !!params.add; hub = false; from = params.from || 'account'; refused = params.acc || null; err = params.error || '';
    // (adding a provider, or one that was just removed: the provider's choices; signed in to an account with none yet, or
    // asked for from Home: the setup page; otherwise the welcome)
    if (params.hub || (acct.me() && !add && !params.provider && !params.code)) { if (!S.acc) useWithoutProvider(); drawHub(); return; }
    step = add || params.provider ? 'welcome' : 'door';
    if (params.code) { showCode(); return; }
    draw();
  },
  back() {
    if (step === 'code') { stopCodeFlow(); step = codeFrom; err = ''; draw(); return true; }
    if (step === 'acctType') { err = ''; showCode(); return true; }
    if (step === 'acctVerify') return true;
    if (step === 'type' || step === 'm3u') { step = 'welcome'; err = ''; draw(); return true; }
    if (step === 'team') { drawHub('hubteam'); return true; }
    if (step === 'welcome') { notNow(); return true; }
    if (step === 'hub') { if (settings().setupDone) go('home'); else { step = 'door'; draw(); } return true; }
    // While connecting, Back cancels (the answer, if it still comes, is ignored); once connected Home is seconds away.
    if (step === 'verify' && !connected && tried) { seq++; backToForm(tried); return true; }
    return step === 'verify';
  },
};
