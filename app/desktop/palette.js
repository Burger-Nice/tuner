// The one box: search and commands (desktop SPEC 0.3, 5.6, mock 10). Ctrl K anywhere, or a click in the title bar's
// box: a 760 px sheet over a dim. Groups in this order, each at most 3 rows: Actions (verbs on what the query matches),
// Teams, Channels, Films and series, Actors and directors (first of all when the name is theirs), Games, Settings, Pages. Each row has one verb at its right and Enter does it; Shift
// Enter plays now; digits alone tune (the TV's digit rule). Under the shield no row prints a score or a result.
import { hm, esc } from '../tv/js/util.js';
import { S, settings, emit } from '../tv/js/state.js';
import { noProvider, WORDS } from '../tv/js/noprov.js';
import { searchAll, catalog } from '../tv/js/catalog.js';
import { guideNow, onNow } from '../tv/js/guide.js';
import { nba, show, bestChannel, isMine, favTeam } from '../tv/js/games.js';
import { programmeView, videoMask, canReplay } from '../tv/js/catchup.js';
import { playLive, playGame } from '../tv/js/player.js';
import { watchFromTipoff } from '../tv/js/replay.js';
import * as AD from '../tv/js/addons.js';
import { ic, go, push, tileOf, cleanCh, crestImg } from './ui.js';
import { floatRoot } from './float.js';
import { hasHighlights } from '../tv/js/highlights.js';
import { highlights } from './nbakit.js';
import { initials } from '../tv/js/people.js';
import * as rem from './reminders.js';
import { openWho, openFilm } from './search.js';
import * as F from '../tv/js/findpeople.js';

let el = null, q = '', rows = [], sel = 0, adT = 0, ads = null;
const people = F.finder(() => { if (isOpen()) draw(); }, 150);
let shown = { q: '', at: 0, late: false };   // when this text was typed; late: its films stood before the people came
const RECENT = 'tuner.dkRecentQ';
const recents = () => { try { return JSON.parse(localStorage.getItem(RECENT) || '[]'); } catch { return []; } };
const remember = (s) => { if (!s.trim()) return; try { localStorage.setItem(RECENT, JSON.stringify([s.trim(), ...recents().filter((x) => x !== s.trim())].slice(0, 5))); } catch { /* none */ } };
export const isOpen = () => !!el;
const gname = (g) => `${g.away.name} at ${g.home.name}`;
const ring = () => (catalog.live?.items || []).filter((c) => !c._sep);
const tune = (ch) => playLive(ch, ring(), 'All channels');

const PAGES = [['Home', 'home', 'Ctrl 1'], ['Live · the guide', 'live', 'Ctrl 2'], ['NBA', 'nba', 'Ctrl 3'], ['Movies', 'movie', 'Ctrl 4'], ['Series', 'series', 'Ctrl 5'], ['Saved', 'saved', 'Ctrl 6'], ['Search', 'search', '/'], ['Account', 'account', 'Ctrl ,'], ['Multiview', 'multiview', 'Ctrl Shift M'], ['Keyboard shortcuts', 'keys', '?']];
const SETTINGS = [['Spoiler shield', 'nba', () => `${{ off: 'Off', mine: 'My team', all: 'All games' }[settings().shield || 'off']}`], ['Your team', 'nba', () => window.NBA.team(favTeam())?.name || 'None'], ['Subtitles', 'languages', () => ''], ['Add-ons', 'films', () => ''], ['TMDB key', 'films', () => ''], ['Start with Windows', 'windows', () => ''], ['Close keeps Rapt in the tray', 'windows', () => ''], ['Hardware decoding', 'windows', () => ''], ['Audio device', 'windows', () => ''], ['Open mpv.conf', 'windows', () => ''], ['Updates', 'updates', () => ''], ['Check the connection', 'provider', () => ''], ['Home rows', 'rows', () => ''], ['Send a report now', 'about', () => '']];
const goPage = (k) => { if (k === 'movie' || k === 'series') return go('lib', { seg: k }); if (k === 'multiview') return import('./multiview.js').then((m) => m.open()); if (k === 'keys') return import('./keys.js').then((m) => m.openSheet()); go(k); };

// ---------- the results ----------
function build() {
  const s = q.trim(), n = s.toLowerCase(), out = [];
  const add = (group, r) => { if (out.filter((x) => x.group === group).length < 3) out.push({ group, ...r }); };
  if (!s) {
    for (const x of recents()) add('Recent', { icon: ic('search'), title: x, sub: '', verb: 'Search', stay: true, run: () => type(x) });
    const mine = nba.today.find(isMine);
    if (mine) gameRows(mine, add);
    for (const [t, k, key] of PAGES.slice(0, 6)) add('Pages', { icon: ic('chevR'), title: t, sub: '', verb: 'Open', key, run: () => goPage(k) });
    return out;
  }
  // digits alone: the channel with that number (Enter tunes)
  if (/^\d{1,4}$/.test(s)) {
    const ch = ring().find((c) => +c.num === +s);
    if (ch) add('Actions', { icon: tileOf(ch), title: `Watch channel ${s} · ${cleanCh(ch.name)}`, sub: nowLine(ch), verb: 'Watch', run: () => tune(ch), play: () => tune(ch) });
  }
  const games = nba.today.filter((g) => [g.home, g.away].some((t) => `${t.name} ${window.NBA.team(t.abbr)?.city || ''} ${t.abbr}`.toLowerCase().includes(n)));
  for (const g of games.slice(0, 1)) gameRows(g, add);
  for (const t of window.NBA.TEAMS.filter((x) => `${x.abbr} ${x.city} ${x.name}`.toLowerCase().includes(n) || x.nameRe.test(s)).slice(0, 3)) {
    add('Teams', { icon: crestImg({ abbr: t.abbr }, 26), title: `${t.city} ${t.name}`, sub: t.abbr === favTeam() ? 'Your team' : 'Team page', verb: 'Open', run: () => push('team', { abbr: t.abbr }) });
  }
  const r = searchAll(s, 12), found = ads?.q === s ? F.byName(s, ads.items) : [];
  // The films wait a moment for the people, who may go first; those who come later still go under them, so that Enter never opens another row
  const who = people.now(q, found), ppl = who.list;
  if (shown.q !== s) shown = { q: s, at: Date.now(), late: false };
  const hold = who.asking && found.length > 0 && Date.now() - shown.at < 900;
  if (who.asking && found.length && !hold) shown.late = true;
  if (hold) setTimeout(() => { if (isOpen() && q.trim() === s) draw(); }, 920 - (Date.now() - shown.at));
  const at = shown.late ? 'last' : F.place(s, ppl, [...found.map((m) => m.name), ...r.live.map((c) => cleanCh(c.name)), ...games.flatMap((g) => [g.home.name, g.away.name])]);
  const addPeople = () => { for (const x of ppl.slice(0, 3)) add(F.title(ppl), { icon: `<span class="who"><i>${esc(initials(x.name))}</i>${x.photo ? `<img src="${esc(x.photo)}" alt="" onerror="this.remove()">` : ''}</span>`, id: x.tmdb, title: x.name, sub: F.line(x), verb: 'Open', run: () => openWho(x) }); };
  if (at === 'first') addPeople();
  for (const ch of r.live.slice(0, 3)) add('Channels', { icon: tileOf(ch), title: `${ch.num ? `${ch.num} · ` : ''}${cleanCh(ch.name)}`, sub: nowLine(ch), verb: 'Watch', run: () => tune(ch), play: () => tune(ch), alt: { verb: 'Guide', run: () => go('live', { ch: ch.id }) } });
  // (a film called exactly what he typed goes before them, as on the page)
  const films = hold ? [] : found, exact = at === 'mid' && films.find((m) => F.fold(m.name) === F.fold(s));
  const addFilm = (group, m) => add(group, { id: m.id, icon: m.poster ? `<img class="pp" src="${esc(m.poster)}" alt="">` : ic('film'), title: m.name, sub: [m.type === 'series' ? 'Series' : 'Movie', m.releaseInfo || m.year || '', m.genres?.slice?.(0, 2).join(' · ') || '', m.imdbRating ? `IMDb ${m.imdbRating}` : ''].filter(Boolean).join(' · '), verb: 'Open', run: () => openFilm(m) });
  if (exact) addFilm('Top result', exact);
  if (at === 'mid') addPeople();
  for (const m of films.filter((x) => x !== exact).slice(0, 3)) addFilm('Movies and series', m);
  if ((ads?.q === s && ads.asking) || hold) add('Movies and series', { icon: '<span class="spin"></span>', title: 'Asking your add-ons…', sub: '', verb: '', info: true });
  if (at === 'last') addPeople();
  const why = F.trouble(who), other = out.some((x) => x.group && x.group !== 'Pages' && !x.info);
  if (F.fold(s).length >= F.MIN && !/^\d+$/.test(s) && (why === 'failed' || (why === 'key' && !other && !noProvider() && !ads?.asking))) add('Actors and directors', { icon: ic('user'), id: 'why', title: why === 'failed' ? (who.asking ? 'Looking again…' : 'Couldn’t look up actors and directors') : F.why(s, who)[0], sub: why === 'failed' ? (who.asking ? 'Asking TMDB' : who.again ? 'Still no answer from TMDB' : 'TMDB didn’t answer') : F.why(s, who)[1], verb: F.why(s, who)[2], stay: why === 'failed', run: () => (why === 'failed' ? (people.ask(q, true), draw()) : go('account', { open: 'tmdb' })) });
  for (const g of games.slice(1, 4)) add('Games', gameRow(g));
  for (const [t, grp, v] of SETTINGS.filter(([t]) => t.toLowerCase().includes(n))) add('Settings', { icon: ic('gear'), title: t, sub: v(), verb: 'Set', run: () => go('account', { open: grp }) });
  for (const [t, k, key] of PAGES.filter(([t]) => t.toLowerCase().includes(n))) add('Pages', { icon: ic('chevR'), title: t, sub: '', verb: 'Open', key, run: () => goPage(k) });
  if (s.length >= 2) add('', { id: 'all', icon: ic('search'), title: `${out.some((x) => !x.info && !x.stay && !/^(Pages|Settings)$/.test(x.group)) ? 'See all results' : 'Search'} for “${s}”`, sub: ppl.length > 3 ? [`${ppl.length} actors and directors`, found.length ? found.length > 1 ? `${found.length} movies and series` : `1 ${found[0].type === 'series' ? 'series' : 'movie'}` : ''].filter(Boolean).join(' · ') : '', verb: 'Open', key: '/', run: () => { go('search'); setTimeout(() => { const i = document.getElementById('sr-q'); if (i) { i.value = s; i.dispatchEvent(new Event('input', { bubbles: true })); } }, 60); } });
  return out;
}
const nowLine = (ch) => { const p = onNow(guideNow(ch)); return p ? `${programmeView(ch, p).title} · until ${hm(p.end)}` : 'Channel'; };
// a game's actions: Watch (live) or Remind me (later), Add to multiview, From tip-off; never a score under the shield
function gameRows(g, add) {
  const ch = bestChannel(g), v = show(g);
  const watch = () => playGame(g);
  if (g.state === 'in' && noProvider()) add('Actions', { icon: ic('plus'), title: WORDS.addWatch, sub: gname(g), verb: 'Add', run: () => emit('add-provider') });
  else if (g.state === 'in') add('Actions', { icon: ic('play'), title: `Watch ${gname(g)}`, sub: `${ch ? `${cleanCh(ch.name)} · ` : ''}${v.hidden ? 'Score hidden' : 'Live'}`, verb: 'Watch', key: 'Enter', run: watch, play: watch });
  if (g.state === 'pre') add('Actions', { icon: ic('bell'), title: rem.isSet(g) ? `No reminder for ${gname(g)}` : `Remind me 10 min before tip-off`, sub: `${gname(g)} · ${hm(g.date)} · a Windows notification`, verb: 'Set', key: 'Ctrl R', run: () => rem.toggle(g) });
  if (g.state !== 'post' && !noProvider()) add('Actions', { icon: ic('grid'), title: `Add ${gname(g)} to multiview`, sub: g.state === 'pre' ? `Tunes by itself at ${hm(g.date)}` : 'The next free slot', verb: 'Add', key: 'Ctrl M', run: () => import('./multiview.js').then((m) => m.addGame(g)) });
  if (hasHighlights(g)) add('Actions', { icon: ic('play'), title: `Highlights of ${gname(g)}`, sub: 'On YouTube', verb: 'Open', run: () => highlights(g, 'open') });
  if (!noProvider() && (g.state === 'in' || (g.state === 'post' && canReplay(g)))) add('Actions', { icon: ic('tipoff'), title: `Watch ${gname(g)} from tip-off`, sub: 'The replay from the start', verb: 'Watch', run: () => watchFromTipoff(g) });
  add('Games', gameRow(g));
}
function gameRow(g) {
  const v = show(g);
  const st = g.state === 'pre' ? `Tonight ${hm(g.date)}` : g.state === 'in' ? (v.hidden ? 'Live · Score hidden' : `Live · ${v.g.away.score}–${v.g.home.score}`) : v.hidden ? 'Ended · Score hidden' : `Final · ${v.g.away.score}–${v.g.home.score}`;
  return { icon: `${crestImg(g.away, 22)}`, title: gname(g), sub: st, verb: 'Open', run: () => push('game', { id: g.id }) };
}
function type(x) { q = x; sel = 0; rows = []; const i = el?.querySelector('input'); if (i && i.value !== x) i.value = x; askAddons(); people.ask(q); draw(); }
function askAddons() {
  clearTimeout(adT);
  const s = q.trim();
  if (s.length < 3 || /^\d+$/.test(s)) { ads = null; return; }
  if (ads?.q === s) return;
  adT = setTimeout(async () => {
    const st = { q: s, asking: true, items: [] };
    ads = st; draw();
    const cats = AD.searchCatalogs();
    const lists = cats.length ? await Promise.all(cats.slice(0, 4).map((x) => AD.catalogPage(x.a, x.c, { search: s }).catch(() => []))) : [await AD.cinemetaSearch('movie', s).catch(() => []), await AD.cinemetaSearch('series', s).catch(() => [])];
    if (ads !== st) return;
    const seen = new Set();
    for (const m of lists.flat()) { if (!m?.id || seen.has(m.id) || videoMask({ kind: 'movie', id: m.id, name: m.name })) continue; seen.add(m.id); st.items.push(m); }
    st.asking = false;
    if (isOpen()) draw();
  }, 150);
}

// ---------- the sheet ----------
export function open(text = '') {
  if (el) { el.querySelector('input')?.focus(); return; }
  if (!S.acc) return;
  q = text; sel = 0;
  el = document.createElement('div');
  el.className = 'fl pal-ov';
  el.innerHTML = `<div class="scrim"></div><div class="pal"><div class="pal-f">${ic('search')}<input id="pal-q" type="text" placeholder="Type a title, an actor, a channel number, a team, a setting" spellcheck="false" autocomplete="off" value="${esc(q)}"><span class="k">Esc</span></div><div class="pal-res"></div><div class="pal-foot"><span><span class="k">↑</span><span class="k">↓</span> Move</span><span><span class="k">Enter</span> <span class="pal-v">Open</span></span><span class="pal-pn"><span class="k">Shift</span><span class="k">Enter</span> Play now</span><span><span class="k">Esc</span> Close</span><span class="sp"></span><span>Type a channel number to tune</span></div></div>`;
  floatRoot('main').appendChild(el);
  const inp = el.querySelector('input');
  inp.addEventListener('input', () => type(inp.value));
  el.querySelector('.scrim').addEventListener('mousedown', close);
  el.addEventListener('click', (e) => { const r = e.target.closest('[data-row]'); if (r) { sel = +r.dataset.row; go1(e.shiftKey ? 'play' : e.target.closest('[data-alt]') ? 'alt' : 'run'); } });
  let mx = -1, my = -1;
  el.addEventListener('mousemove', (e) => { const first = mx < 0, still = e.screenX === mx && e.screenY === my; mx = e.screenX; my = e.screenY; if (first || still) return;   // (rows that change under a resting mouse aren't his choice)
    const r = e.target.closest('[data-row]'); if (r && +r.dataset.row !== sel) { sel = +r.dataset.row; mark(); } });
  draw();
  setTimeout(() => inp.focus(), 0);
}
export function close() { if (!el) return; el.remove(); el = null; }
function draw() {
  if (!el) return;
  const now = rows[sel], was = now && !now.info && (sel > 0 || !['', 'Pages', 'Recent'].includes(now.group)) && now, same = (r) => r.group === was.group && (r.id ? r.id === was.id : r.title === was.title);   // (answers that come later never move his choice to another row)
  rows = build();
  if (was && rows.some(same)) sel = rows.findIndex(same);
  if (sel >= rows.length) sel = 0;
  let html = '', last = '';
  rows.forEach((r, i) => {
    if (r.group !== last) { html += r.group ? `<div class="pal-g">${esc(r.group)}</div>` : '<div class="pal-sep"></div>'; last = r.group; }
    html += `<button class="pal-r${i === sel ? ' sel' : ''}${r.info ? ' info' : ''}" data-row="${i}" tabindex="-1"><span class="ico">${r.icon || ''}</span><span class="col"><b>${esc(r.title)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span>${r.alt ? `<span class="alt" data-alt="1">${esc(r.alt.verb)}</span>` : ''}${r.key ? `<span class="k">${esc(r.key)}</span>` : ''}${r.verb ? `<span class="verb">${esc(r.verb)}</span>` : ''}</button>`;
  });
  el.querySelector('.pal-res').innerHTML = html || `<div class="pal-none">${q.trim() ? 'Nothing matches. Try part of a name, or a channel number.' : ''}</div>`;
  foot();
}
const foot = () => { el.querySelector('.pal-pn').classList.toggle('off', !rows[sel]?.play); el.querySelector('.pal-v').textContent = rows[sel]?.verb || 'Open'; };   // (only what can be played from here)
function mark() { if (el) foot(); el?.querySelectorAll('.pal-r').forEach((b) => b.classList.toggle('sel', +b.dataset.row === sel)); el?.querySelector('.pal-r.sel')?.scrollIntoView({ block: 'nearest' }); }
function go1(how) {
  const r = rows[sel];
  if (!r || r.info) return;
  if (r.stay) { r.run(); el?.querySelector('input')?.focus(); return; }
  remember(q);
  close();
  if (how === 'play' && r.play) return r.play();
  if (how === 'alt' && r.alt) return r.alt.run();
  r.run?.();
}
// the palette's keys (main.js asks first while it is open)
export function key(e) {
  if (!el) return false;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = rows.length; if (n) { do { sel = (sel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; } while (rows[sel]?.info && n > 1); } mark(); return true; }
  if (e.key === 'Enter') { e.preventDefault(); go1(e.shiftKey ? 'play' : 'run'); return true; }
  if (e.key === 'Escape') { e.preventDefault(); close(); return true; }
  if (e.ctrlKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); close(); return true; }
  return false;   // (everything else types)
}
// the number typed on Home / Live / the guide, shown in the one box (the TV's digit rule)
export function showDigits(d) {
  const o = document.querySelector('#dk-tbar .omni span');
  if (!o) return;
  if (d) { const ch = ring().find((c) => +c.num === +d); o.textContent = `Channel ${d}${ch ? ` · ${cleanCh(ch.name)}` : ''}`; o.parentElement.classList.add('digits'); }
  else { o.textContent = 'Search'; o.parentElement.classList.remove('digits'); }
}
