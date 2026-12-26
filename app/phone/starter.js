// The first start on the iPhone and in the Windows app (design/ui-v1/no-provider/SPEC.md; one file, copied to both): the
// welcome, the setup page (live TV, films and series, your team: each can wait), signing in to Stremio and the add-on Rapt
// suggests after it. The TV's are in screens/first.js and screens/addons.js; the words and rules are shared (noprov.js,
// suggest.js).
import { S, settings } from '../tv/js/state.js';
import * as acct from '../tv/js/account/acct.js';
import * as AD from '../tv/js/addons.js';
import { anyStreamAddon } from '../tv/js/imdb.js';
import { noProvider, WORDS } from '../tv/js/noprov.js';
import { offer } from '../tv/js/suggest.js';
import { favTeam } from '../tv/js/games.js';
import { toast } from '../tv/js/ui.js';
import { username, initial } from '../tv/js/username.js';
import { teamVars, teamPalette } from '../tv/js/util.js';
import { wallHtml, cardArt } from '../tv/js/startart.js';
import { ic, esc, sheet, confirm, go, crestImg } from './ui.js';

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
  const live = !!S.acc && !noProvider(), films = anyStreamAddon(), n = AD.enabled().length, team = window.NBA.team(favTeam());
  const card = (act, t, text, done, line) => `<button class="st-card" data-act="${act}"${line === 'Added' ? ' disabled' : ''}>${cardArt[act](favTeam())}${done ? `<span class="ok">${ic('tick')}</span>` : ''}<span class="col"><b>${t}</b><span class="tx">${esc(text)}</span></span><span class="go">${esc(line)}${line === 'Added' ? '' : ic('chevR')}</span></button>`;
  return `${PC ? wallHtml() : ''}<div class="si st-hub"><div class="st-top">${acct.me() || settings().setupDone ? '' : `<button class="st-back" data-act="stback" aria-label="Back">${ic(PC ? 'back' : 'chevL')}</button>`}${lockup}<span class="sp"></span><button class="st-you" data-act="hubname"><span class="avatar${initial() ? '' : ' none'}">${initial() || ic('user')}</span><span class="ellipsis">${esc(username() || 'Pick a username')}</span></button></div>
    <h1>${WORDS.hub[0]}</h1><p>${WORDS.hub[live && films && team ? 3 : live || films || team ? 2 : 1]}</p>
    <div class="st-cards">
      ${card('hubtv', 'Live TV', live ? S.acc.name || 'Your provider is in' : WORDS.hubTv, live, live ? 'Added' : WORDS.add)}
      ${card('hubfilms', 'Films and series', films ? `${n} add-on${n === 1 ? '' : 's'}` : n ? WORDS.hubFilmsNone : WORDS.hubFilms, films, films ? 'Add more' : n ? 'Add one that plays' : WORDS.setFilms)}
      ${card('hubteam', 'Your team', team ? `${team.city} ${team.name}` : WORDS.hubTeam, !!team, team ? 'Change' : 'Pick a team')}
    </div>
    <button class="${live || films || team ? 'pill noicon' : 'ghost'} st-go" data-act="done">${WORDS.toHome[live || films || team ? 1 : 0]}</button></div>`;
}
// One team in its colours (Search shows them too). Its strip: the first colour, or the second when the first is as dark as the page
const strip = (t) => { const p = teamPalette(t), dark = [1, 3, 5].reduce((n, i, k) => n + parseInt(p.p.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) < 60; return dark ? p.a : p.p; };
export const teamTile = (t, on = null) => `<button class="st-t${on ? ' sel' : ''}" data-team="${t.abbr}"${on == null ? '' : ` aria-pressed="${on}"`} style="${teamVars(t)};--ts:${strip(t)}">${crestImg({ abbr: t.abbr }, 30)}<span class="col"><small>${esc(t.city)}</small><b>${esc(t.name)}</b></span>${on ? ic('tick') : ''}</button>`;
export const teamGrid = () => `<div class="sec-h st-allh">NBA teams</div><div class="st-tgrid">${[...window.NBA.TEAMS].sort((a, b) => `${a.city} ${a.name}`.localeCompare(`${b.city} ${b.name}`)).map((t) => teamTile(t)).join('')}</div>`;
// Your team: every team in its colours, and whether its scores wait
export function teamHtml() {
  const me = favTeam(), hid = settings().shield === 'mine' || settings().shield === 'all';
  const teams = [...window.NBA.TEAMS].sort((a, b) => `${a.city} ${a.name}`.localeCompare(`${b.city} ${b.name}`));
  return `${PC ? wallHtml() : ''}<div class="si st-teams">${topHtml()}<h1>Your team</h1><p>Its NBA games come first on Home. You can change it in Account.</p>
    <div class="st-tgrid">${teams.map((t) => teamTile(t, t.abbr === me)).join('')}</div>
    <div class="st-foot">${me ? `<button class="ac-row st-hide" data-act="hidescores" aria-pressed="${hid}"><span class="col"><span class="t">Hide its scores</span><span class="s">Until you have watched the game</span></span><span class="tog ${hid ? 'on' : 'off'}"></span></button>` : '<span class="sp"></span>'}
    <button class="${me ? 'pill noicon' : 'ghost'}" data-act="teamok">${me ? 'Done' : 'No team for now'}</button></div></div>`;
}

const openLink = (url) => (window.tuner?.openExternal ? window.tuner.openExternal(url) : window.open(url, '_blank'));
// Films and series: the Stremio account, or one add-on by its link; both stay on this page
export function filmsSheet(done) {
  const inn = AD.stremioSignedIn();
  return sheet(`<h3>Films and series</h3><p class="tx">${inn ? 'Your Stremio add-ons are in. Add another one, or see them all in Account.' : WORDS.films[1]}</p>
    ${inn || anyStreamAddon() ? '' : `<p class="tx">${WORDS.films[2]}</p><button class="ag-link st-new" data-act="new">New to Stremio? Make a free account first ${ic('chevR')}</button>`}
    <div class="act2 st-two"><button class="ghost" data-act="link">Add one by its link</button>${inn ? '<button class="pill noicon" data-act="all">See them in Account</button>' : '<button class="pill noicon" data-act="stremio">Sign in to Stremio</button>'}<button class="ghost st-no" data-act="no">Not now</button></div>`, {
    center: true, focusSel: inn ? '[data-act="link"]' : '[data-act="stremio"]',
    onClick: (a, t, close) => { if (a === 'no') close(); else if (a === 'new') openLink('https://www.stremio.com/register'); else if (a === 'all') { close(); go('account', { open: 'addons' }); } else if (a === 'link') { close(); linkSheet(done); } else if (a === 'stremio') { close(); stremioSignIn(done); } },
  });
}
const urlIn = 'type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" enterkeyhint="go" placeholder="https://…/manifest.json"';
function linkSheet(done) {
  const ov = sheet(`<h3>Add an add-on</h3><p class="tx">Paste the link from the add-on's own page. It ends in manifest.json.</p><div class="st-f"><div class="si-in"><input id="stl" ${urlIn}></div><div class="si-err" id="stle" hidden></div></div><div class="act2" style="margin-top:12px"><button class="ghost" data-act="no">Cancel</button><button class="pill noicon" data-act="ok">Add</button></div>`, {
    center: PC,
    onClick: async (a, t, close) => {
      if (a === 'no') return close();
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

export function stremioSignIn(done) {
  const f = (id, label, attrs) => `<label class="st-lb" for="${id}">${label}</label><div class="si-in"><input id="${id}" ${attrs}>${/password"/.test(attrs) ? '<button type="button" class="show" data-act="show">Show</button>' : ''}</div>`;
  const body = `${f('se', 'Email', 'type="email" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="username"')}${f('sp', 'Password', 'type="password" autocomplete="current-password" enterkeyhint="go"')}<div class="si-err" id="serr" hidden></div>`;
  const ov = sheet(`<h3>Sign in to Stremio</h3><p class="tx">Your add-ons come from your Stremio account. Your password goes only to Stremio.</p><div class="st-f">${body}</div><div class="act2" style="margin-top:12px"><button class="ghost" data-act="no">Cancel</button><button class="pill noicon" data-act="ok">Sign in</button></div>`, {
    center: PC,
    onClick: async (a, t, close) => {
      if (a === 'show') { const i = ov.el.querySelector('#sp'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; t.textContent = on ? 'Hide' : 'Show'; return; }
      if (a === 'no') return close();
      if (a !== 'ok' || t.disabled) return;
      const err = ov.el.querySelector('#serr');
      try {
        err.hidden = true; t.disabled = true; t.textContent = 'Signing in…';
        await AD.stremioLogin(ov.el.querySelector('#se').value.trim(), ov.el.querySelector('#sp').value);
        const got = await AD.stremioCollection();
        AD.importFromStremio(got.usable.filter((x) => x.start && !AD.addons().some((y) => y.url === x.url)), got.usable.filter((x) => !x.start));
        close(); toast(`${got.usable.length} add-on${got.usable.length === 1 ? '' : 's'} from your Stremio account`); done?.();
        setTimeout(() => offer(confirm, toast, done), 350);   // (once the sign-in sheet has gone)
      } catch (e) { err.hidden = false; err.textContent = e.wrongEmail ? 'Stremio doesn\'t know that email' : e.message || 'Stremio didn\'t sign you in'; t.disabled = false; t.textContent = 'Sign in'; }
    },
  });
  ov.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'sp') { e.preventDefault(); ov.el.querySelector('[data-act="ok"]').click(); } });
  setTimeout(() => ov.el.querySelector('#se')?.focus(), PC ? 30 : 300);
}
