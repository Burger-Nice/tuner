// Account: groups on the left, 56 px rows on the right. A row is itself the button (OK opens its choices or toggles it).
import { esc, ic, dot, setHtml, host } from '../util.js';
import { S, on, emit, settings, saveSettings, store } from '../state.js';
import { subSettings, saveSubSettings } from '../subs.js';
import { rowValues } from '../subs/prefs.js';
import { catalog, resetCatalogs, refreshNow } from '../catalog.js';
import { resetGuides } from '../guide.js';
import { setShield, shieldMode, favTeam, delayFor, nba } from '../games.js';
import { native } from '../native.js';
import { BREAKS, BREAK_LINE, breakMode, breakName } from '../breakmode.js';
import { flashLabel, canFlash, flashMode, flashMenu, tryFlash } from '../scoreflash.js';
import { accountFacts, switchTo, signOut, removeAccount } from '../session.js';
import { go, current } from '../router.js';
import { focus } from '../focus.js';
import { radioMenu, confirmMenu, toast, openOverlay, scrollList, fieldKeys } from '../ui.js';
import { noProvider, WORDS } from '../noprov.js';
import { username, setUsername, clean, MAX } from '../username.js';
import { sfx } from '../sfx.js';
import { connectionCheck, lastConnCheck } from '../conncheck.js';
import { reportsAvailable, setReports, sendNow, reportRow, freshReport } from '../reports.js';
import { forgetReplays, keptWords } from '../catchup.js';
import { guideLines } from '../guidecheck.js';
import { addonsPane, addonsAct, addonsHold, addonsEnter, addonsEntry, tmdbKeyScreen, tmdbTypeKey, phoneKeyReady } from './addons.js';
import * as TMDB from '../tmdb.js';
import * as R from '../rows.js';
import * as acct from '../account/acct.js';
import * as Y from '../account/sync.js';
import { localOnly } from '../account/flow.js';
import { teamSheet } from '../teamsheet.js';
// When Home's rows were worked out and from what (Account > Home rows)
function rowsLine() {
  const pg = R.pageNow();
  if (R.isBuilding()) return 'Working them out now · the new rows go in as they come';
  if (!pg || pg.preview || !pg.src) return 'Not worked out yet · Home does it on its next visit';
  const at = new Date(pg.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  return `Worked out at ${at}${pg.took ? ` in ${Math.round(pg.took / 1000)} s` : ''} · ${pg.src.rows} row${pg.src.rows === 1 ? '' : 's'}${pg.src.key ? `, ${pg.src.tmdb} from TMDB` : ''}`;
}
// How TMDB is doing on this TV, in words he can read out to us: working (and how many Home rows it made) or what failed
function tmdbLine() {
  const st = TMDB.status, pg = R.pageNow()?.src;
  if (st.fail && st.lastAt > st.okAt) return `TMDB: not working right now · ${st.last}`;
  if (pg?.key) return `TMDB: working · ${pg.tmdb} of ${pg.rows} Home rows from TMDB${pg.addon ? ` · ${pg.addon} from your add-ons` : ''}`;
  if (R.isBuilding()) return `TMDB: ${st.ok ? 'working' : 'set'} · Home rows are being worked out`;
  return st.ok ? 'TMDB: working · Home rows not worked out yet' : 'TMDB: set · Home asks it on its next visit';
}

const GROUPS = [['acct', 'Rapt account'], ['provider', 'Provider'], ['addons', 'Add-ons'], ['playback', 'Playback'], ['sound', 'Sound'], ['nba', 'NBA'], ['languages', 'Languages'], ['home', 'Home rows'], ['updates', 'Updates'], ['about', 'About and reports']];
const TEAMS = window.NBA.TEAMS;
// Owner decision 13.1 (catch-up): which source Watch from tip-off plays
const REPLAYS = { channel: ['Channel replay first', 'Quarter skips and the as-aired score'], video: ['Full-game video first', 'From Movies, when there is one'], ask: ['Ask each time', 'Lists the sources'] };
const LANGS = ['English', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Dutch', 'Swedish', 'Norwegian', 'Danish', 'Icelandic', 'Polish', 'Turkish', 'Arabic', 'Hindi'];
let el, group = acct.me() ? 'acct' : 'provider', scroll = 0;

const toggle = (on) => `<span class="onoff">${on ? 'On' : 'Off'}</span><span class="tg${on ? ' on' : ''}"><i></i></span>`;
const row = (act, t, v, sub = '', dis = false) => `<div class="arow fx${dis ? ' dis' : ''}" tabindex="-1"${dis ? ' aria-disabled="true"' : ''} data-act="${act}"><span class="grow" style="min-width:0"><span class="rt">${t}</span>${sub ? `<div class="t-cap" style="margin-top:0">${sub}</div>` : ''}</span><span class="av">${v}</span></div>`;
const more = (v) => `${esc(v)} ${ic('chevR', 'sm')}`;
const short = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const upd = () => native?.updates.status() || { state: 'idle' };

// ---------- airglow account (design/ui-v1/accounts-v1 3.1, mock 03) ----------
const ago = (t) => { const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(t).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }); };
const WHAT = 'Provider logins, Stremio add-ons, TMDB key, Saved, history, Home rows, your settings';
let devCount = null;
function acctBody() {
  const m = acct.me();
  if (!m) return `<div class="t-title" style="margin-bottom:10px">Rapt account</div>
    ${row('acctin', 'Sign in on your phone', more(''), 'Your provider, add-ons, Saved and history on every screen you own')}
    ${row('username', 'Username', more(username() || 'Not set'), 'What Rapt calls you, and the letter in the corner')}`;
  const y = Y.syncStatus();
  const syncT = y.state === 'syncing' ? 'Syncing…' : y.state === 'offline' ? `Last synced ${y.lastSync ? ago(y.lastSync) : 'never'} · offline` : y.state === 'error' ? Y.problemText(y) : y.lastSync ? `Synced ${ago(y.lastSync)}` : 'Not synced yet';
  return `<div class="t-title" style="margin-bottom:10px">Rapt account</div>
    ${row('acctdevices', esc(acct.displayName() || m.email), `<span class="pill-ok">${ic('check', 'sm')}Signed in</span>`, esc(m.email))}
    ${row('username', 'Username', more(username()), 'What Rapt calls you. You sign in with your email')}
    ${row('acctsync', esc(syncT), more(y.state === 'offline' ? '' : 'Sync now'), WHAT, y.state === 'offline')}
    ${y.held ? row('acctheld', 'Some changes weren\'t synced', more(`${y.held} deletions wait for a confirm`), 'Sync them, or Undo them') : ''}
    ${row('acctdevices', 'Devices', more(devCount == null ? '' : String(devCount)), esc(acct.deviceInfo().name + ' · this TV'))}
    ${localOnly().map((a) => row('info', esc(a.name), '', `${esc(a.name)} stays on the TV it was pasted on`)).join('')}
    ${row('acctwhat', 'What syncs', more('See'), 'Not this TV\'s picture, sound or player settings: those stay here')}
    ${row('info', 'Recovery key', '', 'On your phone or PC', true)}
    ${row('acctout', 'Sign out of this TV', ic('chevR', 'sm'), 'Your provider, add-ons and history leave this TV. Your account keeps them')}
    ${row('acctall', 'Sign out everywhere', ic('chevR', 'sm'), 'Every device asks for your password or your phone again')}`;
}
function devicesSheet() {
  const ov = openOverlay(`<div class="sheet"><h3>Devices</h3><div class="sheet-body"><div class="inner" data-col><div class="lr fx" tabindex="-1"><span class="grow">Asking Rapt's server…</span></div></div></div></div>`, {
    onClick: (id, t) => {
      const d = list.find((x) => x.id === id); if (!d || d.this) return;
      ov.close();
      confirmMenu({ title: `Sign out ${d.name}?`, text: 'Your account\'s things leave it the next time it is online. It keeps working without an account.', yes: 'Sign out', onYes: () => acct.removeDevice(d.id).then(() => toast(`${d.name} is signed out`)).catch((e) => toast(e.message, 4000)) });
      void t;
    },
  });
  let list = [];
  const how = (d) => `${d.how === 'phone' ? `with ${d.approvedBy || 'a phone'}` : d.how === 'recovery' ? 'with the recovery key' : 'with the password'}${d.approverSignedOut ? ' · approved by a device that was signed out' : ''}`;
  acct.devices().then((r) => {
    list = r.devices; devCount = list.length;
    if (!ov.el.isConnected) return;
    ov.el.querySelector('.inner').innerHTML = list.map((d) => `<div class="lr fx" tabindex="-1" data-act="${esc(d.id)}" style="height:auto;min-height:56px"><span class="grow" style="white-space:normal;line-height:20px;padding:6px 0"><b>${esc(d.name)}</b>${d.this ? ' · this TV' : ''}<br><span class="t-cap">Signed in ${new Date(d.createdAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ${esc(how(d))} · ${d.active ? 'Active now' : `Last seen ${ago(d.lastSeen)}`}</span></span>${d.this ? '' : '<small>Sign out</small>'}</div>`).join('')
      + '<div class="t-cap" style="padding:8px">Signing a device out removes your account\'s things from it the next time it is online; the device keeps working without an account until then.</div>';
    focus(ov.el.querySelector('.lr')); scrollList(ov.el);
  }).catch((e) => { if (ov.el.isConnected) ov.el.querySelector('.inner').innerHTML = `<div class="lr fx" tabindex="-1"><span class="grow">${esc(e.message)}</span></div>`; focus(ov.el.querySelector('.lr')); });
}
function whatSheet() {
  const L = (t) => `<div class="lr fx" tabindex="-1" style="height:auto;min-height:40px"><span class="grow" style="white-space:normal;line-height:20px;padding:4px 0">${t}</span></div>`;
  const ov = openOverlay(`<div class="sheet"><h3>What syncs</h3><div class="sheet-body"><div class="inner" data-col>
    <div class="t-label" style="margin:4px 8px">Comes with your account, locked</div>
    ${['Provider logins', 'Stremio add-ons and the Stremio link', 'TMDB key', 'Saved and the order', 'Continue watching and history', 'Home rows: what you picked, hid and said Not interested to', 'Spoiler shield: the games you have seen', 'Your team, languages, subtitles and replays settings'].map(L).join('')}
    <div class="t-label" style="margin:12px 8px 4px">Stays on this TV</div>
    ${['Picture, sound and player settings', 'Up arrow in the player, stream format, user agent', 'Score delays per channel', 'The guide and the channel lists (fetched again)'].map(L).join('')}
  </div></div></div>`, {});
  focus(ov.el.querySelector('.lr')); scrollList(ov.el);
}
function heldMenu() {
  radioMenu({ title: 'Deletions waiting', value: null, style: 'right:48px;top:120px;width:440px', rows: [{ v: 'sync', l: 'Sync them', sub: 'Delete them everywhere' }, { v: 'undo', l: 'Undo them', sub: 'Bring them back here' }],
    extra: '<div class="t-cap" style="padding:8px 8px 2px">One change would have removed most of a list on every device, so Rapt held it back.</div>',
    onPick: (v) => { (v === 'sync' ? Y.syncHeld() : Y.undoHeld()).then(() => { toast(v === 'sync' ? 'Synced' : 'Undone'); draw(); }); } });
}

function body() {
  const s = settings();
  if (group === 'acct') return acctBody();
  if (group === 'provider') {
    const tmdb = row('tmdb', 'TMDB key', more(TMDB.keyLabel()), TMDB.tmdbKey() && !TMDB.hasKey() ? 'TMDB refused this key · set it again' : TMDB.tmdbKey() ? tmdbLine() : 'Your own free key: better rows on Home and in Movies and Series');
    if (noProvider()) return `<div class="t-title" style="margin-bottom:10px">Provider</div>
      ${row('add', WORDS.add, ic('plus', 'sm'), 'Live TV, its guide and the games you watch come from your IPTV provider')}
      ${S.accounts.length ? row('switch', 'Use a saved one', more(S.accounts.map((a) => a.name).join(' · ').slice(0, 30))) : ''}
      ${tmdb}`;
    const f = accountFacts();
    const name = S.acc ? (S.acc.type === 'xtream' ? host(S.acc.server) : S.acc.name) : '';
    const exp = f.exp ? `${f.ended ? 'Ended' : 'Expires'} ${f.exp.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}${f.ended ? ' · Renew it with your provider' : ` · ${f.days} day${f.days === 1 ? '' : 's'} left`}` : '';
    return `<div class="t-title" style="margin-bottom:10px">Provider</div>
      ${row('info', esc(name), f.active ? `<span class="pill-ok">${ic('check', 'sm')}${esc(f.status)}</span>` : esc(f.status), esc(exp))}
      ${f.cons ? row('info', 'Connections', esc(f.cons)) : ''}
      ${S.accounts.length > 1 ? row('switch', 'Switch account', more(S.accounts.filter((a) => a.id !== S.acc?.id).map((a) => a.name).join(' · ').slice(0, 30))) : ''}
      ${row('add', 'Add account', ic('plus', 'sm'))}
      ${row('guidecheck', 'Check the guide', more(short(lastCh()?.name || 'No channel yet', 28)), 'What your provider sends for the last channel you watched')}
      ${row('conncheck', 'Check the connection', more('Run'), 'Tests your Wi-Fi, internet and provider, and how fast a channel arrives')}
      ${tmdb}
      ${row('refresh', 'Refresh channels and guide', esc(catalog.live?._at ? `Updated ${new Date(catalog.live._at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}` : ''))}
      ${S.acc?.pid && acct.me() ? row('signout', 'Remove provider', ic('chevR', 'sm'), 'From your Rapt account, on every device') : row('signout', 'Sign out', ic('chevR', 'sm'))}`;
  }
  if (group === 'addons') return addonsPane();
  if (group === 'playback') {
    const maxC = accountFacts().maxCons;
    return `<div class="t-title" style="margin-bottom:10px">Playback</div>
      ${row('zap', 'Up arrow in the player', more(s.zapUp === 'prev' ? 'Previous channel' : 'Next channel'), 'Down goes the other way. Also in the channel list')}
      ${native?.info().who ? row('who', 'Who is that? on pause', more(s.whoOnPause === false ? 'Off' : 'On'), 'Names the actors in a paused film or episode, worked out on this TV') : ''}
      ${row('skip', 'Skip intros and recaps', more({ auto: 'Skip by itself', off: 'Off' }[s.skipIntro] || 'Show a button'), 'In series, from TheIntroDB')}
      ${row('format', 'Stream format', more(s.liveFormat === 'ts' ? 'Transport stream' : 'HLS'), 'Try the other one if a channel stutters')}
      ${row('ua', 'User agent', more(s.ua || 'Default'), 'Some providers only answer known players')}
      <div class="t-cap" style="margin-top:4px">Recaps skip by themselves when you just watched the episode before. A show can have its own choice for intros: press ▼ in an episode.</div>
      <div class="t-cap" style="margin-top:4px">Subtitles, audio, picture size and Match frame rate are in the player: press ▼ in a movie.</div>`;
  }
  if (group === 'sound') {
    const lv = { on: 'On', quiet: 'Quiet', off: 'Off' }[sfx.level()];
    return `<div class="t-title" style="margin-bottom:10px">Sound</div>
      ${row('sounds', 'Sounds', more(lv), 'Soft sounds for moving around, OK and Back, and the start-up. Never in the player, except Your team is live')}
      <div class="t-cap" style="margin-top:4px">Quiet is half as loud. The sounds follow the TV's volume.</div>
      <div class="t-cap" style="margin-top:4px">${audioLine()}</div>`;
  }
  if (group === 'nba') {
    const t = TEAMS.find((x) => x.abbr === favTeam());
    const mode = { off: 'Off', mine: 'My team', all: 'All games' }[shieldMode()];
    const ds = store.get(`a:${S.acc?.id}:delays`, {});
    const named = Object.entries(ds).map(([id, v]) => [catalog.live?.byId.get(id)?.name || 'A channel', v]).slice(0, 2).map(([n, v]) => `${n}: ${v} s behind live`).join(' · ');
    return `<div class="t-title" style="margin-bottom:10px">NBA</div>
      ${row('team', 'Your team', more(t ? `${t.city} ${t.name}` : 'None'))}
      ${row('shield', 'Spoiler shield', more(mode), 'Hides scores, leaders, records and finals everywhere until you reveal them')}
      ${row('bug', 'Score on picture', toggle(!!s.scoreBug), 'A small score in the corner while you watch a game')}
      ${native?.info?.().breaks ? row('breaks', 'Break mode', more(breakName()), BREAK_LINE) : ''}
      ${canFlash() ? row('flash', 'When your team scores', more(flashLabel()), 'Flash in your team’s colours as the picture shows the basket') : ''}
      ${canFlash() && flashMode() !== 'off' ? row('flashtry', 'Try the flash', more('Flash'), 'A three-pointer: three pulses') : ''}
      ${row('delays', 'Score delay', more('Per channel'), esc(named || 'Set in the player: ◀ then Sync score. New channels start at 60 s'))}
      ${row('replays', 'Replays play', more(REPLAYS[s.replaysPlay || 'channel'][0]), 'What Watch from tip-off plays. Hold OK on it lists every source')}
      ${row('gamenight', 'Game night on Home', more(s.gameNight === 'quiet' ? 'Quiet' : 'Full'), 'Full: the picture is the two teams. Quiet keeps their colours to the right third')}`;
  }
  if (group === 'languages') {
    // design/ui-v1/subtitles/SPEC.md 6.2 (account-languages)
    const v = rowValues(s);
    return `<div class="t-title" style="margin-bottom:10px">Languages</div>
      ${row('langs', 'Shown first', more(short(v.shown, 30)), 'Movies and series in these come first')}
      ${row('subs', 'Subtitles', more(v.mode), 'Always, only when the sound isn\'t in your language, or off')}
      ${row('sublangs', 'Subtitle languages', more(short(v.langs, 30)), 'The first one found shows. The others wait in the player')}
      ${row('subsounds', 'Subtitles with sounds', more(v.sounds), 'Lines like [door slams] and who is speaking')}
      ${row('subonline', 'Subtitles from OpenSubtitles', more(v.online ? 'On' : 'Off'), 'When the file has none in your languages')}`;
  }
  if (group === 'home') {
    // design/ui-v1/home-final/SPEC.md 10: every kind of row the engine makes, On / Off; the rows he hid; the resets
    const off = R.rowsOff(), hidden = Object.entries(R.hiddenRows());
    return `<div class="t-title" style="margin-bottom:10px">Home rows</div>
      ${row('hero', 'Your team first', toggle(s.heroGame !== false), 'On game days your team\'s game is a line on Home, first when it is close')}
      ${row('alert', 'Tell me when my team is live', toggle(s.liveAlert !== false), 'A quiet chip while you watch something else')}
      <div class="t-label" style="margin:14px 4px 6px">Rows</div>
      ${R.ROW_KINDS.map(([k, l]) => row(`rk:${k}`, esc(l), toggle(!off[k]))).join('')}
      ${hidden.length ? `<div class="t-label" style="margin:14px 4px 6px">Hidden</div>${hidden.map(([id, h]) => row(`rh:${esc(id)}`, esc(h.name || 'A row'), more('Show again'), `Hidden ${new Date(h.at).toLocaleDateString([], { day: 'numeric', month: 'short' })}`)).join('')}` : ''}
      <div class="t-label" style="margin:14px 4px 6px">Start again</div>
      ${row('picks', 'Pick what you like', more(R.picked().join(', ') || 'Not picked'), 'Three genres that start your rows before Rapt knows what you watch')}
      ${row('hints', 'Show the hints again', more('Show'), 'The key hints on Home fade after you have used them five times')}
      ${row('rowsrefresh', 'Refresh Home rows', more(R.isBuilding() ? 'Working…' : 'Refresh'), rowsLine())}
      ${row('rowsreset', 'Reset Home rows', more('Reset'), 'Hidden rows and Not interested titles come back')}
      ${row('forget', 'Forget what you like', more('Forget'), 'Clears what the rows learnt. Continue watching and History stay')}`;
  }
  if (group === 'updates') {
    const u = upd();
    const v = native?.info().version || '';
    const st = u.state === 'ready' ? row('install', `Rapt ${esc(u.version)} is ready`, more('Update now'), 'Downloaded in the background. Installs at a quiet moment.')
      : u.state === 'downloading' ? row('info', 'Downloading the update', `${u.percent || 0}%`)
      : row('check', 'Check for updates', u.state === 'checking' ? 'Checking…' : u.state === 'current' ? 'Up to date' : u.state === 'error' ? 'Could not reach GitHub' : '');
    return `<div class="t-title" style="margin-bottom:10px">Updates</div>${row('info', 'Version', esc(v || 'This build'))}${st}`;
  }
  const rr = reportRow();
  return `<div class="t-title" style="margin-bottom:10px">About and reports</div>
    ${row('info', 'Rapt', esc(native?.info().version || ''), 'An ad-free player for your own TV provider')}
    ${reportsAvailable() ? `${row('reports', 'Send error reports', settings().reportsOff ? 'Off' : 'On', 'Errors only. Never your passwords, links or what you watch. Turning it on works from the next start')}${row('reportnow', 'Send a report now', rr.ok ? `<span class="pill-ok rp-ok">${rr.v}</span>` : rr.v, rr.s, rr.off)}` : ''}
    ${row('info', 'Scores', 'ESPN', 'Live scores, box scores and plays')}
    ${row('info', 'Ratings', 'IMDb', 'From IMDb\'s free datasets, updated weekly')}
    ${row('info', 'Catalogs and details', 'Cinemeta', 'Stremio\'s catalog of films and series, and your add-ons')}
    <div class="arow fx tmdb-credit" tabindex="-1" data-act="info"><span class="tmdb-mark" aria-label="TMDB"></span><span class="grow" style="min-width:0">Lists of films and series<div class="t-cap" style="margin-top:0">This product uses the TMDB API but is not endorsed or certified by TMDB.</div></span></div>
    ${row('info', 'Channels from your provider', esc(catalog.live ? catalog.live.items.length.toLocaleString() : '…'), 'Live TV and replays. Movies and Series come from your add-ons')}`;
}
function draw() {
  if (!el || el.hidden) return;
  const u = upd();
  const side = GROUPS.map(([k, l]) => `<div class="gl fx${k === group ? ' sel' : ''}" tabindex="-1" data-g="${k}">${l}${k === 'updates' && u.state === 'ready' ? '<i class="udot s"></i>' : ''}</div>`).join('');
  // ◀ ▶ between the panes: into the groups on the selected one, into the settings on the first (not the item level with you)
  setHtml(el, `<div class="abs" data-col data-mem="off" data-entry=".gl.sel" style="left:48px;top:90px;width:200px">${side}</div><div class="abs" style="left:260px;top:84px;width:658px;height:435px;padding:6px 12px;box-sizing:border-box;overflow:hidden"><div class="inner" data-col data-mem="off" data-entry="${group === 'addons' ? addonsEntry : '.arow:not(.dis)'}" style="transition:transform 200ms var(--a-ease);transform:translateY(${-scroll}px)">${body()}</div></div>`);
}

// The username (username.js): one field, the TV keyboard on OK
export function usernameScreen(done = draw) {   // (done: what opened it draws itself again; the setup page as well, first.js)
  const ov = openOverlay(`<div class="ad-full"><div class="abs" style="left:48px;top:27px"><img src="tv/brand/assets/lockup.svg" height="40" alt="Rapt"></div><div class="abs t-head" style="left:48px;top:84px">Your username</div>
    <div class="abs t-body" style="left:48px;top:124px;width:620px;color:var(--a-text-2)">What Rapt calls you. ${acct.me() ? 'It follows your account to every device.' : 'With a Rapt account, it follows you to every device.'}</div>
    <div class="abs" data-col style="left:48px;top:172px;width:520px"><div class="fld" data-row><input class="field fx" tabindex="-1" id="unField" type="text" maxlength="${MAX}" readonly spellcheck="false" autocomplete="off" style="width:100%"></div></div>
    <div class="abs row-flex" data-row style="left:48px;top:256px;gap:14px"><span class="btn fx" tabindex="-1" data-act="go" style="transform-origin:0 50%">Save</span><span class="btn2 fx" tabindex="-1" data-act="no">Not now</span><span class="t-cap">OK on the field opens the keyboard</span></div>
    <div class="abs un-you"><span class="avatar" data-you></span><span class="t-cap">Its first letter shows in the corner</span></div></div>`, {
    scrim: false, focusSel: '#unField',
    onClick: (x) => { if (x === 'no') { ov.close(); return; } if (x !== 'go') return; const n = clean(f.value); if (!n && acct.me()) return toast('Type a username first'); setUsername(n); ov.close(); done(); },
  });
  const f = ov.el.querySelector('#unField'); f.value = username();
  const you = () => { const c = (clean(f.value).match(/[\p{L}\p{N}]/u)?.[0] || '').toUpperCase(); ov.el.querySelector('[data-you]').innerHTML = c ? esc(c) : ic('user', 'lg'); };
  you(); f.addEventListener('input', you);
  fieldKeys(ov.el, ['unField'], () => ov.el.querySelector('[data-act="go"]'));
}
// A toggle row's sound: on is bright, off is dim (replaces the OK sound for that press).
const flip = (on) => sfx.request(on ? 'toggle-on' : 'toggle-off');

const lastCh = () => catalog.live?.byId.get(store.get(`a:${S.acc?.id}:lastLive`, '')) || catalog.live?.items.find((c) => !c._sep) || null;
function audioLine() {
  const st = sfx.status();
  if (st.native) return 'Playing through the TV\'s low-latency sound path';
  if (st.audio === 'none') return 'This TV gives apps no audio for sounds.';
  return `Audio ${st.audio === 'running' ? 'ready' : st.audio} · ${st.loaded} of ${st.total} sounds loaded`;
}
// What the provider sends for one channel's guide, straight from the server (not the 10-minute copy): for a photo
// when the guide is empty.
async function guideCheck() {
  const ch = lastCh();
  if (!ch || !S.src?.epg) return toast('Watch a channel first, then check again.');
  const ov = openOverlay(`<div class="sheet"><h3>Guide check</h3><div class="sheet-body"><div class="inner" data-col><div class="lr fx" tabindex="-1"><span class="grow">Asking your provider about ${esc(ch.name)}…</span></div></div></div></div>`);
  const lines = await guideLines(ch);
  if (!ov.el.isConnected) return;
  ov.el.querySelector('.inner').innerHTML = lines.map(([k, v], i) => `<div class="lr fx" tabindex="-1"${i ? '' : ' data-first'} style="height:auto;min-height:48px"><span style="width:120px;flex:none" class="t-3">${k}</span><span class="grow" style="white-space:normal;overflow-wrap:anywhere;line-height:20px;padding:6px 0">${esc(v)}</span></div>`).join('');   // (wrapped, never cut: it's there to be photographed)
  focus(ov.el.querySelector('.lr'));
}
// Languages: a tick sheet in the order you tick them (Shown first, Subtitle languages). done(list) when it closes.
function tickSheet(title, cur, done, cap = 'In the order you tick them') {
  let langs = [...cur];
  const drawL = () => ov.el.querySelector('.inner').innerHTML = LANGS.map((l) => `<div class="lr fx" tabindex="-1" data-act="${l}"><span class="ck${langs.includes(l) ? ' on' : ''}">${langs.includes(l) ? ic('check') : ''}</span><span class="grow">${l}</span>${langs.includes(l) ? `<small>${langs.indexOf(l) + 1}</small>` : ''}</div>`).join('');
  const ov = openOverlay(`<div class="sheet"><h3>${esc(title)}</h3><div class="t-cap" style="margin-top:-6px">${esc(cap)}</div><div class="sheet-body"><div class="inner" data-col></div></div></div>`, {
    onClick: (l) => { langs = langs.includes(l) ? langs.filter((x) => x !== l) : [...langs, l]; if (!langs.length) langs = [cur[0] || 'English']; const at = document.activeElement?.dataset.act; drawL(); focus(ov.el.querySelector(`[data-act="${at}"]`)); },
    onClose: () => { if (langs.join() !== cur.join()) done(langs); },   // (nothing changed: nothing to redo)
  });
  drawL(); focus(ov.el.querySelector('.lr')); scrollList(ov.el);
}

function act(a) {
  const s = settings();
  if (a === 'guidecheck') return guideCheck();
  if (a === 'conncheck') return connectionCheck(lastCh());
  if (a === 'switch') {
    radioMenu({ title: 'Switch account', value: S.acc?.id, rows: S.accounts.map((x) => ({ v: x.id, l: x.name, sub: x.type === 'xtream' ? x.username : 'Playlist' })), onPick: async (id) => {
      const x = S.accounts.find((y) => y.id === id); if (!x || x.id === S.acc?.id) return;
      toast(`Switching to ${x.name}…`);
      try { await switchTo(x); go('home'); } catch (e) { toast(e.message, 5000); }
    } });
  } else if (a === 'add') go('first', { add: true });
  else if (a === 'username') usernameScreen();
  else if (a === 'refresh') { toast('Refreshing channels, movies and series…'); refreshNow().then(() => { resetGuides(); draw(); toast('Channels are up to date'); }).catch((e) => toast(e.message, 5000)); }
  else if (a === 'signout') confirmMenu(S.acc?.pid && acct.me()
    ? { title: 'Remove this provider?', text: `Rapt forgets ${S.acc?.name || 'this provider'} on every device signed in to your account. Its saved channels and progress go with it.`, yes: 'Remove', onYes: () => { const x = S.acc; signOut(); if (x) removeAccount(x); go('first', { provider: true }); } }
    : { title: 'Sign out?', text: `Rapt forgets ${S.acc?.name || 'this account'} on this TV. Your saved channels and progress go with it.`, yes: 'Sign out', onYes: () => { const x = S.acc; signOut(); if (x) removeAccount(x); go('first'); } });
  else if (a === 'acctin') go('first', { code: true });
  else if (a === 'acctsync') { Y.syncNow().then(() => { draw(); toast(Y.syncStatus().error ? Y.problemText(Y.syncStatus()) : 'Synced', 5000); }); draw(); }
  else if (a === 'acctheld') heldMenu();
  else if (a === 'acctdevices') devicesSheet();
  else if (a === 'acctwhat') whatSheet();
  else if (a === 'acctout') confirmMenu({ title: 'Sign out of this TV?', text: 'Your provider, add-ons and history leave this TV. Your account keeps them.', yes: 'Sign out', onYes: async () => {
    if (!(await acct.signOut())) return confirmMenu({ title: 'Changes made offline will be lost', text: 'Rapt\'s server didn\'t answer, so what changed on this TV since the last sync stays here only.', yes: 'Sign out anyway', onYes: () => acct.signOut({ force: true }) });
  } });
  else if (a === 'acctall') confirmMenu({ title: 'Sign out everywhere?', text: 'Every device asks for your password or your phone again. The TV keeps working without an account.', yes: 'Sign out everywhere', onYes: () => acct.signOutEverywhere().catch((e) => toast(e.message, 4000)) });
  else if (a === 'who') { saveSettings({ whoOnPause: s.whoOnPause === false }); draw(); }
  else if (a === 'skip') radioMenu({ title: 'Skip intros and recaps', value: s.skipIntro || 'button', rows: [{ v: 'button', l: 'Show a button', sub: 'One press skips it' }, { v: 'auto', l: 'Skip by itself', sub: 'You can go back for 5 s' }, { v: 'off', l: 'Off', sub: 'No buttons' }], onPick: (v) => { saveSettings({ skipIntro: v }); draw(); } });   // (design/ui-v1/skip/SPEC.md 4.1)
  else if (a === 'zap') radioMenu({ title: 'Up arrow in the player', value: s.zapUp || 'next', rows: [{ v: 'next', l: 'Next channel' }, { v: 'prev', l: 'Previous channel' }], onPick: (v) => { saveSettings({ zapUp: v }); draw(); } });
  else if (a === 'format') radioMenu({ title: 'Stream format', value: s.liveFormat, rows: [{ v: 'hls', l: 'HLS', sub: 'Most providers' }, { v: 'ts', l: 'Transport stream', sub: 'Steadier on some' }], onPick: (v) => { if (v === s.liveFormat) return; saveSettings({ liveFormat: v }); resetCatalogs(); draw(); } });   // (the lists are made again only for a real change)
  else if (a === 'previews') { saveSettings({ previews: !s.previews }); flip(!s.previews); draw(); }
  else if (a === 'sounds') radioMenu({ title: 'Sounds', value: sfx.level(), rows: [{ v: 'on', l: 'On' }, { v: 'quiet', l: 'Quiet', sub: 'Half as loud' }, { v: 'off', l: 'Off' }], onPick: (v) => {
    saveSettings({ sounds: v }); sfx.mode(v); if (v !== 'off') setTimeout(() => sfx.play('select', { cd: 0 }), 60); draw();
  } });
  else if (a === 'ua') radioMenu({ title: 'User agent', value: s.ua || '', rows: [{ v: '', l: 'Default' }, { v: 'VLC/3.0.20 LibVLC/3.0.20', l: 'VLC' }, { v: 'IPTVSmartersPlayer', l: 'IPTV Smarters' }, { v: 'TiviMate/4.7.0', l: 'TiviMate' }], onPick: (v) => { saveSettings({ ua: v }); draw(); } });
  else if (a === 'reports') radioMenu({ title: 'Send error reports', value: settings().reportsOff ? 'off' : 'on', rows: [{ v: 'on', l: 'On' }, { v: 'off', l: 'Off' }], onPick: (v) => {
    saveSettings({ reportsOff: v === 'off' }); setReports(v === 'on'); draw();
  } });
  else if (a === 'reportnow') {
    Promise.all([native?.lastCause ? native.lastCause() : null, native?.lastPlay ? native.lastPlay() : {}]).then(([cause, play]) => {
      const s2 = settings();
      sendNow({ ...(play || {}), ...(lastConnCheck() || {}), cause, liveFormat: s2.liveFormat, player: s2.player }, draw);
    });
  }
  else if (a === 'team') teamSheet(draw);
  else if (a === 'shield') radioMenu({ title: 'Spoiler shield', value: shieldMode(), rows: [{ v: 'off', l: 'Off', sub: 'Scores everywhere' }, { v: 'mine', l: 'My team', sub: 'Your team\'s games hidden' }, { v: 'all', l: 'All games', sub: 'Every game hidden' }], extra: '<div class="t-cap" style="padding:8px 8px 2px">Reveal a game with its Reveal score button. Watching it counts as revealing it.</div>', onPick: (v) => { setShield(v); draw(); } });
  else if (a === 'replays') radioMenu({ title: 'Replays play', value: s.replaysPlay || 'channel', rows: Object.entries(REPLAYS).map(([v, [l, sub]]) => ({ v, l, sub })), style: 'right:48px;top:120px;width:420px',
    extra: '<div class="t-cap" style="padding:8px 8px 2px">Hold OK on Watch from tip-off lists every source, whatever this says.</div>', onPick: (v) => { saveSettings({ replaysPlay: v }); forgetReplays(); draw(); } });
  else if (a === 'gamenight') radioMenu({ title: 'Game night on Home', value: s.gameNight === 'quiet' ? 'quiet' : 'full', rows: [{ v: 'full', l: 'Full', sub: 'The two teams\' colours' }, { v: 'quiet', l: 'Quiet', sub: 'The right third only' }], onPick: (v) => { saveSettings({ gameNight: v }); draw(); } });
  else if (a === 'bug') { saveSettings({ scoreBug: !s.scoreBug }); flip(!s.scoreBug); draw(); }
  else if (a === 'breaks') radioMenu({ title: 'Break mode', value: breakMode(), rows: BREAKS, extra: '<div class="t-cap" style="padding:8px 8px 2px">It learns the channel’s score bar during the first minute of play. Back brings the game back early.</div>', onPick: (v) => { saveSettings({ breakMode: v }); draw(); } });
  else if (a === 'flash') flashMenu(draw);
  else if (a === 'flashtry') tryFlash(draw);
  else if (a === 'delays') {
    const ds = store.get(`a:${S.acc?.id}:delays`, {});
    const ids = Object.keys(ds);
    if (!ids.length) return toast('No delays yet. In the player press ◀ on a game channel, then Sync score.', 5000);
    radioMenu({ title: 'Score delay', value: null, rows: [...ids.map((id) => ({ v: id, l: catalog.live?.byId.get(id)?.name || 'A channel', sub: `${ds[id]} s` })), { v: '__reset', l: 'Reset all to 60 s' }], onPick: (v) => { if (v === '__reset') { store.set(`a:${S.acc.id}:delays`, {}); toast('Score delays reset'); } else toast('Sync it again in the player: ◀ then Sync score.', 4000); draw(); } });
  } else if (a === 'langs') {
    tickSheet('Languages shown first', s.langs || ['English'], (langs) => { saveSettings({ langs }); saveSubSettings({}); resetCatalogs(); draw(); });
  } else if (a === 'subs') {
    const sp = subSettings();
    radioMenu({ title: 'Subtitles', value: sp.mode, style: 'right:48px;top:120px;width:440px', rows: [{ v: 'always', l: 'Always' }, { v: 'foreign', l: 'Only when the sound isn\'t in your language' }, { v: 'off', l: 'Off' }],
      extra: '<div class="t-cap" style="padding:8px 8px 2px">Off still lists them in the player: press ▼ in a movie.</div>', onPick: (v) => { saveSubSettings({ subMode: v }); draw(); } });
  } else if (a === 'sublangs') tickSheet('Subtitle languages', subSettings().langs, (subLangs) => { saveSubSettings({ subLangs }); draw(); }, 'In the order you tick them. The first one found shows');
  else if (a === 'subsounds') radioMenu({ title: 'Subtitles with sounds', value: subSettings().sounds ? 'prefer' : 'leave', style: 'right:48px;top:120px;width:440px', rows: [{ v: 'leave', l: 'Leave out' }, { v: 'prefer', l: 'Prefer them' }],
    extra: '<div class="t-cap" style="padding:8px 8px 2px">Lines like [door slams] and who is speaking. Leave out picks plain subtitles when there are both.</div>', onPick: (v) => { saveSubSettings({ subSounds: v }); draw(); } });
  else if (a === 'subonline') radioMenu({ title: 'Subtitles from OpenSubtitles', value: subSettings().online ? 'on' : 'off', style: 'right:48px;top:120px;width:440px', rows: [{ v: 'on', l: 'On' }, { v: 'off', l: 'Off', sub: 'The file\'s own only' }],
    extra: '<div class="t-cap" style="padding:8px 8px 2px">Rapt sends the film\'s IMDb id and the copy\'s fingerprint to OpenSubtitles through Stremio\'s add-on.</div>', onPick: (v) => { saveSubSettings({ subOnline: v === 'on' }); draw(); } });
  else if (a === 'hero') { saveSettings({ heroGame: s.heroGame === false }); flip(s.heroGame === false); draw(); }
  else if (a === 'alert') { saveSettings({ liveAlert: s.liveAlert === false }); flip(s.liveAlert === false); draw(); }
  else if (a === 'tmdb') {
    const has = !!TMDB.tmdbKey();
    radioMenu({ title: 'TMDB key', value: null, style: 'right:48px;top:120px;width:440px', rows: [
      ...(phoneKeyReady() ? [{ v: 'phone', l: 'Send it from your phone', sub: 'Easiest' }] : []),
      { v: 'type', l: 'Type it on the TV' }, ...(has ? [{ v: 'remove', l: 'Remove the key', sub: TMDB.keyLabel() }] : []),
    ], extra: '<div class="t-cap" style="padding:8px 8px 2px">Free from themoviedb.org: Settings, API, the API Read Access Token. It stays on this TV.</div>', onPick: (v) => {
      if (v === 'phone') tmdbKeyScreen(draw); else if (v === 'type') tmdbTypeKey(draw);
      else if (v === 'remove') { TMDB.clearKey(); toast('TMDB key removed · the rows use Cinemeta\'s lists'); draw(); }
    } });
  } else if (a?.startsWith('rk:')) { const k = a.slice(3), on = !!R.rowsOff()[k]; R.setRowOn(k, on); flip(on); draw(); }
  else if (a?.startsWith('rh:')) {
    // focus stays among the hidden rows: the next one, else the one above, else where the pane starts
    const rows = [...el.querySelectorAll('[data-act^="rh:"]')], i = rows.findIndex((x) => x.dataset.act === a), next = (rows[i + 1] || rows[i - 1])?.dataset.act;
    R.unhideRow(a.slice(3)); toast('The row comes back on Home'); draw();
    const to = next && el.querySelector(`[data-act="${CSS.escape(next)}"]`);
    if (to) focus(to);
  }
  else if (a === 'picks') import('./home.js').then((H) => H.pickSheet(() => draw()));
  else if (a === 'hints') { R.resetHints(); toast('The hints show again on Home'); }
  else if (a === 'rowsrefresh') { toast('Home rows are being worked out again'); R.buildPage({ force: true }).catch(() => {}).finally(() => { if (group === 'home') draw(); }); draw(); }
  else if (a === 'rowsreset') { R.resetRows(); toast('Home rows are reset'); draw(); }
  else if (a === 'forget') confirmMenu({ title: 'Forget what you like?', text: 'Your rows start again from popular titles. Continue watching and History stay.', yes: 'Forget', onYes: () => { R.forgetTaste(); toast('Forgotten · your rows start again'); draw(); } });
  else if (a === 'install') native?.updates.install();
  else if (a === 'check') native?.updates.check();
}

export default {
  name: 'account',
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const g = e.target.closest('[data-g]'); if (g) { group = g.dataset.g; scroll = 0; draw(); if (group === 'addons') addonsEnter(draw); focus((group === 'addons' && el.querySelector('.ad-row')) || el.querySelector('.arow')); return; }
      const r = e.target.closest('.arow, .ad-row'); if (!r) return;
      if (r.dataset.act?.startsWith('ad:')) addonsAct(r.dataset.act, r, draw); else act(r.dataset.act);
    });
    root.addEventListener('tvhold', (e) => { const r = e.target.closest('.ad-row'); if (r) addonsHold(r, draw); });
    // Moving along the groups shows each one's rows.
    root.addEventListener('tvfocus', (e) => {
      const g = e.target.dataset.g;
      if (g && g !== group) { group = g; scroll = 0; draw(); if (g === 'addons') addonsEnter(draw); return; }
      const r = e.target.closest('.arow, .ad-row'); const inner = el.querySelector('.inner');
      if (r && inner) { const y = r.offsetTop; if (y - scroll > 330) scroll = y - 330; else if (y < scroll) scroll = Math.max(0, y - 40); inner.style.transform = `translateY(${-scroll}px)`; }
    });
    native?.updates.onStatus(() => { if (current() === 'account') draw(); });
    on('info', () => { if (current() === 'account') draw(); });
    on('acct-sync', () => { if (current() === 'account' && group === 'acct') draw(); });
    on('acct', () => { if (current() === 'account') draw(); });
    on('rows', () => { if (current() === 'account' && (group === 'home' || group === 'provider')) draw(); });
  },
  enter(root, params) { freshReport(); if (params?.group && GROUPS.some(([k]) => k === params.group)) { group = params.group; scroll = 0; } draw(); if (group === 'addons') addonsEnter(draw); },
  entry: (root) => (group === 'addons' && root.querySelector('.ad-row')) || root.querySelector('.arow') || root.querySelector('.gl.sel'),
  // Back in a group's rows (the Add-ons list too) returns to that group on the left; from there, to the top bar
  back(root) {
    const a = document.activeElement, sel = root.querySelector('.gl.sel');
    if (!sel || !root.contains(a) || a.closest('.gl') || a === sel) return false;
    focus(sel);
    return true;
  },
};
