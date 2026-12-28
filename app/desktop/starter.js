// The first start on the iPhone and in the Windows app (design/ui-v1/no-provider/SPEC.md; one file, copied to both): the
// welcome, the setup page (live TV, films and series, your team: each can wait), signing in to Stremio and the add-on Rapt
// suggests after it. The TV's are in screens/first.js and screens/addons.js; the words and rules are shared (noprov.js,
// suggest.js).
import { S, settings } from '../tv/js/state.js';
import * as acct from '../tv/js/account/acct.js';
import * as AD from '../tv/js/addons.js';
import { anyPlayingAddon } from '../tv/js/imdb.js';
import { noProvider, WORDS, stepsHtml, hubWords } from '../tv/js/noprov.js';
import { offer } from '../tv/js/suggest.js';
import { favTeam } from '../tv/js/games.js';
import { toast } from '../tv/js/ui.js';
import { username, initial } from '../tv/js/username.js';
import { teamVars, teamStrip } from '../tv/js/util.js';
import { wallHtml, cardArt } from '../tv/js/startart.js';
import { ic, esc, sheet, confirm, go, crestImg, current } from './ui.js';

const PC = !!window.tuner;
const lockup = '<img src="tv/brand/assets/lockup.svg" alt="Rapt">';
// The top of every page after the welcome: the way back, and the logo
export const topHtml = (back = true) => `<div class="st-top">${back ? `<button class="st-back" data-act="stback" aria-label="Back">${ic(PC ? 'back' : 'chevL')}</button>` : ''}${lockup}</div>`;

export const helloHtml = () => `${wallHtml()}<div class="si st-hello"><div class="st-mid"><div class="si-lockup">${lockup}</div>
  <h1>${WORDS.hello[0]}</h1><p>${WORDS.hello[1]}</p></div>
  <div class="st-acts"><button class="pill noicon" data-act="noacct">Get started</button>
  <button class="ghost" data-act="agIn">I have a Rapt account</button>
  <button class="ag-link" data-act="agUpOpen">Got an invite? Create an account</button></div></div>`;

export function hubHtml() {
  const live = !!S.acc && !noProvider(), films = anyPlayingAddon(), n = AD.enabled().length, team = window.NBA.team(favTeam());
  const card = (act, t, text, done, line) => `<button class="st-card" data-act="${act}">${cardArt[act](favTeam())}${done ? `<span class="ok">${ic('tick')}</span>` : ''}<span class="col"><b>${t}${act === 'hubteam' && !done ? `<i class="st-free">${WORDS.hubFree}</i>` : ''}</b><span class="tx">${esc(text)}</span></span><span class="go">${esc(line)}${ic('chevR')}</span></button>`;
  return `${PC ? wallHtml() : ''}<div class="si st-hub"><div class="st-top">${acct.me() || settings().setupDone ? '' : `<button class="st-back" data-act="stback" aria-label="Back">${ic(PC ? 'back' : 'chevL')}</button>`}${lockup}<span class="sp"></span><button class="st-you" data-act="hubname"><span class="avatar${initial() ? '' : ' none'}">${initial() || ic('user')}</span><span class="ellipsis">${esc(username() || 'Pick a username')}</span></button></div>
    <h1>${hubWords(live, films, team)[0]}</h1><p>${hubWords(live, films, team)[1]}</p>
    <div class="st-cards">
      ${card('hubteam', 'Your NBA team', team ? `${team.city} ${team.name}` : WORDS.hubTeam, !!team, team ? 'Change' : 'Pick a team')}
      ${card('hubfilms', 'Films and series', films ? `${n} add-on${n === 1 ? '' : 's'}` : n ? WORDS.hubFilmsNone : WORDS.hubFilms, films, films ? 'Add more' : n ? 'Add one that plays' : 'Set up')}
      ${card('hubtv', 'Live TV', live ? S.acc.name || 'Your provider is in' : WORDS.hubTv, live, live ? 'Change' : WORDS.add)}
    </div>
    <button class="${live || films ? 'pill noicon' : 'ghost'} st-go" data-act="done">${WORDS.toHome[live || films || team ? 1 : 0]}</button></div>`;
}
// One team in its colours (Search shows them too)
export const teamTile = (t, on = null) => `<button class="st-t${on ? ' sel' : ''}" data-team="${t.abbr}"${on == null ? '' : ` aria-pressed="${on}"`} style="${teamVars(t)};--ts:${teamStrip(t)}">${crestImg({ abbr: t.abbr }, 30)}<span class="col"><small>${esc(t.city)}</small><b>${esc(t.name)}</b></span>${on ? ic('tick') : ''}</button>`;
export const teamGrid = () => `<div class="sec-h st-allh">NBA teams</div><div class="st-tgrid">${[...window.NBA.TEAMS].sort((a, b) => `${a.city} ${a.name}`.localeCompare(`${b.city} ${b.name}`)).map((t) => teamTile(t)).join('')}</div>`;
// Your team: every team in its colours, and whether its scores wait
export function teamHtml() {
  const me = favTeam(), hid = settings().shield === 'mine' || settings().shield === 'all';
  const teams = [...window.NBA.TEAMS].sort((a, b) => `${a.city} ${a.name}`.localeCompare(`${b.city} ${b.name}`));
  return `${PC ? wallHtml() : ''}<div class="si st-teams">${topHtml()}<h1>Your NBA team</h1><p>Its games come first on Home. You can change it in Account.</p>
    <div class="st-tgrid">${teams.map((t) => teamTile(t, t.abbr === me)).join('')}</div>
    <div class="st-foot">${me ? `<button class="ac-row st-hide" data-act="hidescores" aria-pressed="${hid}"><span class="col"><span class="t">Hide its scores</span><span class="s">Until you've watched</span></span><span class="tog ${hid ? 'on' : 'off'}"></span></button>` : '<span class="sp"></span>'}
    <button class="${me ? 'pill noicon' : 'ghost'}" data-act="teamok">${me ? 'Done' : 'No team for now'}</button></div></div>`;
}

const openLink = (url) => (window.tuner?.openExternal ? window.tuner.openExternal(url) : window.open(url, '_blank'));
// Films and series: someone with Stremio signs in, someone new to it gets the steps (newSheet), and one add-on can come by
// its link. With add-ons that don't play films: what is missing, and a way to look again
export function filmsSheet(done) {
  const inn = AD.stremioSignedIn(), plays = anyPlayingAddon(), again = inn && !plays;
  const words = plays ? '<p class="tx">Your add-ons are in. Add another one, or see them all in Account.</p>'
    : again ? `<p class="tx"><b>${WORDS.filmsNone[0]}.</b> ${WORDS.filmsNone[1]}</p><p class="tx">${WORDS.films[2]}</p>`
      : `<p class="tx">${WORDS.films[3]}</p>`;
  const main = plays ? ['all', 'See them in Account'] : again ? ['again', 'Check Stremio again'] : ['stremio'];
  const way = (act, icon, [t, x]) => `<button class="st-way" data-act="${act}">${ic(icon)}<span class="col"><b>${t}</b><small>${x}</small></span>${ic('chevR')}</button>`;
  return sheet(`<h3>${plays ? 'Films and series' : WORDS.setFilms}</h3>${words}
    ${main[1] ? `<div class="act2 st-two"><button class="pill noicon" data-act="${main[0]}">${main[1]}</button>${again ? '<button class="ghost" data-act="open">Open Stremio</button>' : ''}</div>` : `<div class="st-ways">${way('stremio', 'user', WORDS.use)}${way('new', 'plus', WORDS.fresh)}</div>`}
    <div class="st-more"><button class="ag-link" data-act="link">I have an add-on link</button><button class="ag-link" data-act="no">Not now</button></div>`, {
    center: true, cls: 'st-films', focusSel: `[data-act="${main[0]}"]`,
    onClick: async (a, t, close) => {
      if (a === 'no') close();
      else if (a === 'new') { close(); newSheet(done); }
      else if (a === 'open') openLink(WORDS.steps[2][2]);
      else if (a === 'all') { close(); go('account', { open: 'addons' }); }
      else if (a === 'link') { close(); linkSheet(done); }
      else if (a === 'stremio') { close(); stremioSignIn(done, () => filmsSheet(done)); }
      else if (a === 'again') {
        t.disabled = true; t.textContent = 'Checking…';
        const r = await AD.stremioSync({ force: true });
        if (anyPlayingAddon()) { close(); toast('Films and series are ready'); done?.(); setTimeout(() => offer(confirm, toast, done), 350); return; }
        t.disabled = false; t.textContent = main[1]; toast(r ? 'Still none that plays films' : 'Stremio didn\'t answer. Try again');
      }
    },
  });
}
let step = 1;   // (the step that leads: its button is the bright one)
function newSheet(done) {
  const body = () => `<h3>New to Stremio</h3><p class="tx">${WORDS.films[1]}</p>${stepsHtml(step)}
    <div class="act2"><button class="ghost" data-act="no">Back</button></div>`;
  let left = false; const at = current();   // (left by a button: Esc and a click beside it go back to the question on a PC, going to another page doesn't)
  return sheet(body(), {
    onClose: () => { if (PC && !left) setTimeout(() => { if (current() === at) filmsSheet(done); }, 0); },
    center: true, cls: 'st-films', focusSel: step > 3 ? '[data-act="stremio"]' : `[data-act="step${step - 1}"]`,
    onClick: (a, t, close) => {
      if (a === 'no') { left = true; close(); filmsSheet(done); } else if (a === 'stremio') { left = true; close(); stremioSignIn(done, () => newSheet(done)); } else if (/^step\d$/.test(a)) {
        openLink(WORDS.steps[+a[4]][2]); step = Math.max(step, a === 'step0' ? 3 : 4);
        const box = t.closest('.st-films') || document;
        for (const [sel, n] of [['step0', 1], ['step2', 3], ['stremio', 4]]) { const b = box.querySelector(`[data-act="${sel}"]`); if (b) b.className = n === step ? 'pill noicon' : 'ghost'; }
      }
    },
  });
}
const urlIn = 'type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" enterkeyhint="go" placeholder="https://…/manifest.json"';
function linkSheet(done) {
  const ov = sheet(`<h3>Add an add-on</h3><p class="tx">Paste the link from the add-on's own page. It ends in manifest.json.</p><div class="st-f"><div class="si-in"><input id="stl" ${urlIn}></div><div class="si-err" id="stle" hidden></div></div><div class="act2" style="margin-top:12px"><button class="ghost" data-act="no">Cancel</button><button class="pill noicon" data-act="ok">Add</button></div>`, {
    center: PC,
    onClick: async (a, t, close) => {
      if (a === 'no') { close(); filmsSheet(done); return; }
      if (a !== 'ok' || t.disabled) return;
      const err = ov.el.querySelector('#stle'); err.hidden = true; t.disabled = true; t.textContent = 'Adding…';
      const r = await AD.readManifest(ov.el.querySelector('#stl').value.trim()).catch(() => ({ ok: false, why: 'no answer' }));
      if (r.ok) { AD.addAddon(r); close(); toast(`${r.manifest.name || 'Add-on'} added`); done?.(); return; }
      err.hidden = false; err.textContent = r.why === 'not a link Rapt can open' ? 'That isn\'t a link Rapt can open' : `That link gave ${r.why}`; t.disabled = false; t.textContent = 'Add';
    },
  });
  const i = ov.el.querySelector('#stl');
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ov.el.querySelector('[data-act="ok"]').click(); } });
  setTimeout(() => i.focus(), PC ? 30 : 300);
}

// Signed in to Stremio: its add-ons come in, then the one Rapt suggests (once the sheet has gone)
// (alive: the sheet that asked is still up; closed meanwhile, the sign-in counts but nothing opens over what came next)
async function bringAddons(done, close, alive) {
  const got = await AD.stremioCollection();
  if (!alive()) return;
  AD.importFromStremio(got.usable.filter((x) => x.start && !AD.addons().some((y) => y.url === x.url)), got.usable.filter((x) => !x.start));
  close(); done?.();
  if (!anyPlayingAddon()) { setTimeout(() => filmsSheet(done), 350); return; }   // (in, but none plays films: said at once, with what to do)
  toast(`${got.usable.length} add-on${got.usable.length === 1 ? '' : 's'} from your Stremio account`);
  setTimeout(() => offer(confirm, toast, done), 350);
}
// Stremio's own page signs in (Google, Apple and Facebook accounts, a forgotten password): the TV's link code, opened in
// the browser here. The page opens on a press, never by itself: an iPhone only allows it then
function codeSheet(done, back) {
  let code = null, made = 0, alive = true, timer = 0;
  const ov = sheet(`<h3>${WORDS.code[0]}</h3><p class="tx">${WORDS.code[1]}</p><div class="st-f"><div class="si-err" id="cerr" role="alert" hidden></div></div><p class="tx st-wait" hidden><span class="spin"></span>${WORDS.code[2]}</p>
    <div class="act2" style="margin-top:12px"><button class="ghost" data-act="no">Cancel</button><button class="pill noicon" data-act="page" disabled>Open Stremio</button></div>`, {
    center: PC, focusSel: '[data-act="no"]', onClose: () => { alive = false; clearTimeout(timer); },
    onClick: (a, t, close) => {
      if (a === 'no') { close(); stremioSignIn(done, back); return; }
      if (a !== 'page' || t.disabled) return;
      if (!code) { if (AD.stremioSignedIn()) bring(); else make(); return; }
      openLink(code.link); ov.el.querySelector('.st-wait').hidden = false; t.textContent = 'Open it again'; t.className = 'ghost';
    },
  });
  const page = ov.el.querySelector('[data-act="page"]'), err = ov.el.querySelector('#cerr');
  const failed = (text) => { err.hidden = false; err.textContent = text; ov.el.querySelector('.st-wait').hidden = true; code = null; clearTimeout(timer); page.disabled = false; page.textContent = 'Try again'; page.className = 'pill noicon'; if (PC) page.focus(); };
  const bring = async () => { page.disabled = true; err.hidden = true; try { await bringAddons(done, ov.close, () => alive); } catch { if (alive) failed('Stremio signed you in, but didn\'t send your add-ons. Try again.'); } };
  async function make() {
    page.disabled = true; err.hidden = true;
    try { code = await AD.stremioCreateCode(); made = Date.now(); } catch { if (alive) failed('Stremio didn\'t answer. Check the internet, then try again.'); return; }
    if (!alive) return;
    page.disabled = false; page.textContent = 'Open Stremio'; if (PC) page.focus(); poll();
  }
  function poll() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!alive) return;
      let key = null;
      try { key = await AD.stremioReadCode(code.code); } catch {}
      if (!alive) return;
      if (key) { bring(); return; }
      if (Date.now() - made > 10 * 60e3) failed('That page has run out. Try again for a new one.'); else poll();   // (Stremio's codes last 10 minutes; read first: a phone's timers stop while its browser is up)
    }, 2500);
  }
  make();
}

export function stremioSignIn(done, back) {   // (back: the question it came from, for Cancel)
  const f = (id, label, attrs) => `<label class="st-lb" for="${id}">${label}</label><div class="si-in"><input id="${id}" ${attrs}>${/password"/.test(attrs) ? '<button type="button" class="show" data-act="show">Show</button>' : ''}</div>`;
  const body = `${f('se', 'Email', 'type="email" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="username"')}${f('sp', 'Password', 'type="password" autocomplete="current-password" enterkeyhint="go"')}<div class="si-err" id="serr" hidden></div>`;
  let alive = true;
  const ov = sheet(`<h3>Sign in to Stremio</h3><p class="tx">Your add-ons come from your Stremio account. Your password goes only to Stremio.</p><div class="st-f">${body}<button class="ag-link st-nopw" data-act="code">${WORDS.noPw}</button></div><div class="act2" style="margin-top:12px"><button class="ghost" data-act="no">Cancel</button><button class="pill noicon" data-act="ok">Sign in</button></div>`, {
    center: PC, onClose: () => { alive = false; },
    onClick: async (a, t, close) => {
      if (a === 'show') { const i = ov.el.querySelector('#sp'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; t.textContent = on ? 'Hide' : 'Show'; return; }
      if (a === 'no') { close(); back?.(); return; }
      if (a === 'code') { close(); codeSheet(done, back); return; }
      if (a !== 'ok' || t.disabled) return;
      const err = ov.el.querySelector('#serr');
      try {
        err.hidden = true; t.disabled = true; t.textContent = 'Signing in…';
        await AD.stremioLogin(ov.el.querySelector('#se').value.trim(), ov.el.querySelector('#sp').value);
        await bringAddons(done, close, () => alive);
      } catch (e) { if (!alive) return; err.hidden = false; err.textContent = e.wrongEmail ? 'Stremio doesn\'t know that email' : e.message || 'Stremio didn\'t sign you in'; t.disabled = false; t.textContent = 'Sign in'; }
    },
  });
  ov.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'se') { e.preventDefault(); ov.el.querySelector('#sp').focus(); }
    if (e.key === 'Enter' && e.target.id === 'sp') { e.preventDefault(); ov.el.querySelector('[data-act="ok"]').click(); } });
  setTimeout(() => ov.el.querySelector('#se')?.focus(), PC ? 30 : 300);
}
