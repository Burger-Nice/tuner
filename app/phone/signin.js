// Sign in (SPEC 3.8, 09; the first start: design/ui-v1/no-provider/SPEC.md, starter.js): the provider card (Xtream Codes · M3U link) with labelled fields
// and the attributes that make an iPhone type them right (review 2, S4: no capitals, no autocorrect, the URL keyboard,
// Passwords can fill them). Then the team and the shield, as on the TV; films come from Account › Add-ons.
import { wallHtml } from '../tv/js/startart.js';
import { S, settings, saveSettings, emit } from '../tv/js/state.js';
import { signIn, useWithoutProvider } from '../tv/js/session.js';
import { noProvider, WORDS } from '../tv/js/noprov.js';
import { toast } from '../tv/js/ui.js';
import { helloHtml, hubHtml, teamHtml, topHtml, filmsSheet } from './starter.js';
import { ensure } from '../tv/js/catalog.js';
import { ic, esc, go, isShown, returnFrom } from './ui.js';
import { setShield } from '../tv/js/games.js';
import { usernameSheet } from './acctui.js';
import * as acct from '../tv/js/account/acct.js';
import { cardHtml, finishSignIn, showToggle } from './acctui.js';

let el, mode = 'xtream', fromHub = false, busy = false, err = '';
// airglow accounts (design/ui-v1/accounts-v1 05, 06): the sign-in card leads; 'provider' is today's path
// (am: 'hello', 'hub', 'provider', 'team'; the account's cards 'in', 'up', 'key', 'recover')
let am = 'hello', ast = {};
const host = (u) => { try { return new URL(/^https?:/i.test(u) ? u : `http://${u}`).host; } catch { return u; } };
const val = (id) => el.querySelector(`#${id}`)?.value.trim() || '';
const field = (id, label, attrs) => `<label for="${id}">${label}</label><div class="si-in"><input id="${id}" ${attrs}></div>`;
// On a PC the keys keep their place: the same button or field after a redraw, else the page's first card or button
function draw() {
  const a = window.tuner && document.activeElement, was = a && el.contains(a) ? (a.id ? `#${a.id}` : a.dataset.act && a.dataset.act !== 'stback' ? `[data-act="${a.dataset.act}"]` : a.dataset.mode ? `[data-mode="${a.dataset.mode}"]` : '') : '';
  drawPage();
  if (!window.tuner || (!was && am === 'hello')) return;
  const first = ['.st-go.pill', '.st-card:not(:has(.ok))', '.st-card', '.st-t.sel', '.st-t', 'input', '.st-back'].map((q) => el.querySelector(q)).find(Boolean);
  ((was && el.querySelector(was)) || first)?.focus({ preventScroll: true });
}
function drawPage() {
  if (am === 'hello') { el.innerHTML = helloHtml(); return; }
  if (am === 'hub') { el.innerHTML = hubHtml(); return; }
  if (am === 'team') { el.innerHTML = teamHtml(); return; }
  if (am !== 'provider') {
    el.innerHTML = `${window.tuner ? wallHtml() : ''}<div class="si si-form">${topHtml(am !== 'key')}${err && am === 'in' && !ast.err ? `<div class="si-err" style="margin:0 16px 10px">${esc(err)}</div>` : ''}${cardHtml(am, ast)}</div>`;
    return;
  }
  let card;
  {
    const x = mode === 'xtream';
    card = `<div class="si-card"><h2><span class="ico">${ic('key')}</span>${refused ? 'Your provider' : 'Add an IPTV provider'}</h2>${refused || err ? '' : `<p>${WORDS.prov}</p>`}
      ${refused ? `<div class="si-err st-ref" role="alert">${ic('bang')}<span><b>${esc(WORDS.refusedBy(refused.name))}</b> ${refused.type === 'm3u' ? WORDS.refusedLink : WORDS.refused}</span></div>` : err ? `<div class="si-err st-ref" role="alert">${ic('bang')}<span>${esc(err)}</span></div>` : ''}
      <div class="chips"><button type="button" class="chip${x ? ' sel' : ''}" data-mode="xtream">Server and login</button><button class="chip${x ? '' : ' sel'}" data-mode="m3u">One link (M3U)</button></div>
      ${x ? '<p class="st-small">Some call it an Xtream Codes login.</p>' : ''}
      <form id="siForm" autocomplete="on" onsubmit="return false">${x
        ? field('siServer', 'Server', 'type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="url" placeholder="line.provider.tv:8080" enterkeyhint="next"')
          + field('siUser', 'Username', 'type="text" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="username" enterkeyhint="next"')
          + `<label for="siPass">Password</label><div class="si-in"><input id="siPass" type="password" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="current-password" enterkeyhint="go"><button type="button" class="show" data-act="show">Show</button></div>`
        : field('siUrl', 'Playlist link', 'type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="url" placeholder="http://…/get.php?username=…" enterkeyhint="go"')}
      <div class="st-btns"><button type="button" class="ghost" data-act="skipprov">Not now</button><button type="submit" class="pill${busy ? '' : ''} noicon" data-act="go" id="siGo">${busy ? 'Signing in…' : 'Sign in'}</button></div></form><p class="st-small st-goes">${refused ? WORDS.meanwhile : acct.me() ? 'It is kept in your Rapt account too, locked.' : 'Your login goes only to that provider.'}</p></div>`;
  }
  el.innerHTML = `${window.tuner ? wallHtml() : ''}<div class="si si-form">${topHtml()}${card}</div>`;
}
// On without a provider: the setup page the first time, else Home
let refused = null;   // the provider that didn't take its login: named, and its login filled in
let from = null;   // the tab a provider was asked for on: Not now goes back to it
// Back, on every page after the welcome (the arrow; Esc on Windows)
function stepBack() {
  err = '';
  if (am === 'recover') { am = 'in'; ast = {}; draw(); return true; }
  if (am === 'in' || am === 'up') { ast = {}; if (S.acc) { if (settings().setupDone) (returnFrom() || go('account')); else { am = 'hub'; draw(); } } else { am = 'hello'; draw(); } return true; }
  if (am === 'team') { am = 'hub'; draw(); return true; }
  if (am === 'provider') { if (fromHub || !(from && S.acc)) { fromHub = false; toHub(); } else if (!returnFrom()) go(from.tab, from.params); return true; }
  if (am === 'hub') { if (settings().setupDone) go('home'); else if (!acct.me()) { am = 'hello'; draw(); } return true; }
  return am === 'key';
}
const seat = (id) => { if (window.tuner) setTimeout(() => { if (!el.contains(document.activeElement) || !document.activeElement.matches('input')) el.querySelector(id)?.focus(); }, 30); };   // (on a PC the first field is ready to type in, unless one is being typed in already)
function toHub() {
  if (!S.acc) useWithoutProvider();
  if (settings().setupDone) { go('home'); return; }
  am = 'hub'; draw();
}
const aval = (id) => el.querySelector(`#${id}`)?.value ?? '';
const keepVals = () => ({ e: aval('agEmail'), n: aval('agName'), i: aval('agInv'), r: aval('agRk') });
const putVals = (v) => { for (const [id, x] of [['agEmail', v.e], ['agName', v.n], ['agInv', v.i], ['agRk', v.r]]) { const f = el.querySelector(`#${id}`); if (f && x) f.value = x; } };
async function acctRun(kind) {
  if (ast.busy) return;
  const v = keepVals(), pw = aval('agPw');   // (passwords are never trimmed; the invite goes exactly as typed)
  ast = { busy: true }; draw(); putVals(v);
  try {
    if (kind === 'in') await acct.signIn({ email: v.e.trim(), password: pw });
    else if (kind === 'up') { const r = await acct.signUp({ invite: v.i, email: v.e.trim(), name: v.n.trim(), password: pw }); ast = { key: r.recoveryKey }; am = 'key'; draw(); return; }
    else if (kind === 'recover') await acct.recover({ email: v.e.trim(), recoveryKey: v.r, password: pw });
    ast = {}; await done(kind === 'recover');
  } catch (e) { ast = { err: e.code === 'short' ? 'The password needs 12 characters or more.' : e.message }; draw(); putVals(v); }
}
// Signed in: the merge question, the sync, the account's provider; with none, today's provider card (Skip for now)
async function done(recovered) {
  await finishSignIn(toHub);
  if (recovered) setTimeout(() => import('./acctui.js').then((U) => U.groupAct('agRk', () => {})), 800);   // (a new recovery key: the old one was just typed somewhere)
}
async function submit() {
  if (busy) return;
  let a;
  try {
    if (mode === 'xtream') {
      const p = window.Core.parseLogin(val('siServer'), val('siUser'), val('siPass'));
      if (!p.username || !p.password) throw new Error('Enter the username and the password.');
      a = { type: 'xtream', ...p, name: host(p.server) };
    } else {
      const url = val('siUrl');
      if (!url) throw new Error('Enter the playlist link.');
      if (/get\.php\?.*username=/.test(url)) { const p = window.Core.parseLogin(url); a = { type: 'xtream', ...p, name: host(p.server) }; } else a = { type: 'm3u', url, name: host(url) };
    }
  } catch (e) { err = e.message; const was = typed(); draw(); restore(was); seat(['#siServer', '#siUser', '#siPass', '#siUrl'].find((q) => el.querySelector(q) && !el.querySelector(q).value) || '#siServer'); return; }
  const was = refused; busy = true; err = ''; refused = null; const keep = typed(); draw(); restore(keep);
  try {
    await signIn(a);
    busy = false; kept = {}; ensure('live').catch(() => {});
    if (fromHub || !settings().setupDone) { fromHub = false; am = 'hub'; draw(); } else go('home');
  } catch (e) { busy = false; err = e.message || 'That didn\'t work'; if (was && e.code === 'wrong-login' && (was.server || was.url) === (a.server || a.url)) refused = was; draw(); restore(keep); seat(mode !== 'xtream' ? '#siUrl' : /password/i.test(err) ? '#siPass' : '#siServer'); }
}
let kept = {};   // (what was typed under the other kind of login: switching back finds it)
const typed = () => (mode === 'xtream' ? { s: val('siServer'), u: val('siUser'), p: val('siPass') } : { l: val('siUrl') });
function restore(k) { const set = (id, v) => { const i = el.querySelector(`#${id}`); if (i && v) i.value = v; }; set('siServer', k.s); set('siUser', k.u); set('siPass', k.p); set('siUrl', k.l); }
export default {
  name: 'signin', tab: true, tabs: false,
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const m = e.target.closest('[data-mode]');
      if (m) { kept = { ...kept, ...typed() }; mode = m.dataset.mode; err = ''; draw(); restore(kept); return; }
      const tm = e.target.closest('[data-team]');
      if (tm) { saveSettings({ nbaTeam: tm.dataset.team === settings().nbaTeam ? 'none' : tm.dataset.team }); emit('nba'); const y = el.scrollTop; draw(); el.scrollTop = y; const on = el.querySelector('.st-t.sel'), foot = el.querySelector('.st-foot'); if (on && foot) { const over = on.getBoundingClientRect().bottom + 10 - foot.getBoundingClientRect().top; if (over > 0) el.scrollTop += over; } if (window.tuner) el.querySelector(`[data-team="${tm.dataset.team}"]`)?.focus({ preventScroll: true }); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const a = b.dataset.act;
      if (a === 'show' && b.dataset.for) return showToggle(el, b);
      if (a === 'show') { const i = el.querySelector('#siPass'); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? 'Show' : 'Hide'; return; }
      if (a === 'agGo') return acctRun('in');
      if (a === 'agUp') return acctRun('up');
      if (a === 'agRec') return acctRun('recover');
      if (a === 'agForgot') { am = 'recover'; ast = {}; draw(); return; }
      if (a === 'agUpOpen') { am = 'up'; ast = {}; draw(); seat('#agInv'); return; }
      if (a === 'hubtv') { kept = {}; fromHub = true; am = 'provider'; err = ''; refused = null; draw(); seat('#siServer'); return; }
      if (a === 'hubfilms') return filmsSheet(() => { if (am === 'hub' && isShown('signin')) draw(); });
      if (a === 'hubteam') { am = 'team'; draw(); el.scrollTop = 0; return; }
      if (a === 'stback') return stepBack();
      if (a === 'hubname') return usernameSheet(() => { if (am === 'hub' && isShown('signin')) draw(); });
      if (a === 'hidescores') { setShield(settings().shield === 'mine' || settings().shield === 'all' ? 'off' : 'mine'); draw(); return; }
      if (a === 'teamok') { saveSettings({ teamPicked: true }); am = 'hub'; draw(); return; }
      if (a === 'agIn') { am = 'in'; ast = {}; draw(); seat('#agEmail'); return; }
      if (a === 'noacct' && S.acc && (am === 'in' || am === 'up')) return stepBack();   // (Not now)
      if (a === 'noacct') { acct.clearSignedOutLine(); err = ''; toHub(); return; }
      if (a === 'rkcopy') { navigator.clipboard?.writeText(ast.key); b.textContent = 'Copied'; return; }
      if (a === 'rksave') {
        const text = `Rapt recovery key\n\n${ast.key}\n\nEmail: ${acct.me()?.email || ''}\nMade: ${new Date().toDateString()}\n`;
        const file = new File([text], 'Rapt recovery key.txt', { type: 'text/plain' });
        if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});   // (the share sheet: Save to Files)
        else { const l = document.createElement('a'); l.href = URL.createObjectURL(file); l.download = file.name; l.click(); }
        return;
      }
      if (a === 'rkdone') { if (!el.querySelector('#rkok')?.checked) return; ast = {}; if (!S.acc || noProvider()) toHub(); finishSignIn(() => {}); return; }
      if (a === 'skipprov') { kept = {}; err = ''; if (fromHub) { fromHub = false; am = 'hub'; draw(); } else if (from && S.acc) { if (!returnFrom()) go(from.tab, from.params); } else toHub(); return; }
      if (a === 'go') { e.preventDefault(); submit(); return; }
      if (a === 'done') { saveSettings({ setupDone: true }); go('home'); }
    });
    root.addEventListener('change', (e) => { if (e.target.id === 'rkok') { ast.ticked = e.target.checked; el.querySelector('[data-act="rkdone"]').disabled = !e.target.checked; } });
    root.addEventListener('keydown', (e) => {
      const next = { siServer: '#siUser', siUser: '#siPass' }[e.target.id];   // (Enter, or Next on the phone's keyboard: the field after it)
      if (e.key === 'Enter' && next) { e.preventDefault(); el.querySelector(next).focus(); return; }
      if (e.key === 'Enter' && e.target.id === 'agPw') { e.preventDefault(); acctRun(am === 'up' ? 'up' : am === 'recover' ? 'recover' : 'in'); return; } if (e.key === 'Enter' && e.target.id === 'siPass') submit(); if (e.key === 'Enter' && e.target.id === 'siUrl') submit(); });
  },
  back: () => stepBack(),
  enter(root, params) {
    kept = {}; refused = params.acc || null; err = params.error || acct.signedOutLine() || ''; fromHub = false; ast = {}; from = params.from ? { tab: params.from, params: params.fromParams } : null;
    const live = !!S.acc && !noProvider();
    if (params.acct) am = params.acct;
    else if (params.add || params.provider) am = 'provider';
    else if (params.hub || (acct.me() && !live)) { if (!S.acc) useWithoutProvider(); am = 'hub'; }
    else am = err ? 'in' : 'hello';   // (just signed out of the account: signing in again leads)
    draw();
    if (am === 'provider') { if (refused?.type === 'xtream') { mode = 'xtream'; draw(); restore({ s: refused.server, u: refused.username }); seat('#siPass'); } else if (refused?.type === 'm3u') { mode = 'm3u'; draw(); restore({ l: refused.url }); seat('#siUrl'); } else seat('#siServer'); }
    if (am === 'in') seat('#agEmail');
  },
};
