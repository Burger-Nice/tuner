// Rapt's Home (design/brand-v7/rapt/final/home*.png, batch4/home-*, state-*; batch1/KEYMAP.md "Screens made of shelves").
// The focused item's picture is the screen; over it its title block (what it is, the title, tonight's fact, the actions
// row) and one shelf at a time, the neighbours named at the right. The content is Classic Home's, from the same shared
// decisions (homeplan.js: the lineup, the rows and their reasons; rows.js; shelves.js), so both looks show the same
// things: the first shelf, Tonight, is Classic's lineup (the game first on a game day, Continue watching, new episodes,
// the film for tonight, the last channel, Pick what you like); the shelves under it are Classic's rows, in its order;
// the last, Hidden, is there only when something is hidden.
// Performance (stage 0, BUILD-PLAN 2): one shelf in the page at a time; its posters' pictures only near the focus, and
// dropped far from it; the picture follows the focus after a 250 ms rest with a 300 ms fade (canvas.js), dimmed by a
// black layer's opacity; only transform and opacity animate.
import { esc, hm, leftText, initials, setHtml, whenIdle } from '../util.js';
import { S, on, store, scoped, settings, continueRows, toggleFav, isFav, markWatched } from '../state.js';
import { catalog, ensure } from '../catalog.js';
import { guideNow, onNow } from '../guide.js';
import { nba, myGame, favTeam, bestChannel, show, heldLive, recordFor, gameById, findFeeds, isMine } from '../games.js';
import { playLive, watching } from '../player.js';
import { push, go, current, setBar, focusTab } from '../router.js';
import { focus } from '../focus.js';
import { openOverlay, toast } from '../ui.js';
import { chName, cleanCh } from '../names.js';
import { resumeItem, openTitle } from '../actions.js';
import { launchDone } from '../launch.js';
import { ringFor, ringName } from '../ring.js';
import { tipsIn } from '../nba/common.js';
import { replaysOf, programmeView, heroRow, videoMask } from '../catchup.js';
import { heroAct, resumeGame, watchFromTipoff, playProgramme } from '../replay.js';
import { resumeAddonItem } from '../titlecopies.js';
import { liveShown } from '../games.js';
import * as R from '../rows.js';
import { lineData, resetLineData, loadLineData, buildLines, shownRows, lastChannel, homeHidden, imdbOfItem, gameDayGame } from '../homeplan.js';
import * as SH from '../shelves.js';
import * as AD from '../addons.js';
import { createPicture, posterUrl, bgUrl } from '../canvas.js';
import { itemMenu, whySheet, pickSheet, menuOf } from './sheets.js';

const REST = 250;          // the picture waits this long after focus stops (SYSTEM-NOTES "Motion")
const NEAR = [2, 14];      // pictures loaded before / after the focused item
const FAR = 30;            // and dropped beyond this
const UNDO_MS = 6000;      // Put it back (batch4 KEYMAP-NOTES "Not interested, Hide this row")

let el, pic, blockEl, shelfEl, mapEl, stateEl;
let shelves = [], cur = 0, idx = {}, page = null, pageErr = false, loaded = false;
let undo = null;           // { kind: 'title' | 'row', sid, key, it, row, until, timer }
const CALM = 700;          // after Put it back, OK on the item it lands on waits this long (a second press of Put it back; main.js's OK window)
let calm = 0;
let mapT = 0, behind = false, forced = null;   // forced: (tests) a state drawn whatever Home has

// ---------- small helpers ----------
const dur = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`);
const endsAt = (min) => hm(Date.now() + min * 60e3);
const pct = (p) => (p?.d ? Math.min(100, (p.t / p.d) * 100) : 0);
const tune = (ch) => ch && playLive(ch, ringFor(ch), ringName(ch));
// a channel's name short enough for a line of facts ("US: ESPN HD" -> ESPN HD; as Classic Home's)
const chShort = (n) => { let s = cleanCh(n); const m = s.match(/^([^:]{2,10}):\s/); if (m && s.length > 22) s = m[1]; return s.length > 24 ? `${s.slice(0, 22).replace(/\s+\S*$/, '')}…` : s; };
const short = (n) => ({ 'Trail Blazers': 'Blazers', Timberwolves: 'Wolves', Mavericks: 'Mavs', Cavaliers: 'Cavs' }[n] || n);
// The details Home keeps for what it draws (Continue watching's episodes): the newest META_MAX, the oldest dropped
// (addons.js keeps its own copies, so a dropped one comes back cheaply). The TV has killed the page for memory before.
const META_MAX = 100;
const metas = new Map();
function metaOf(type, imdb) {
  if (!imdb) return null;
  const k = `${type}:${imdb}`;
  if (metas.has(k)) return metas.get(k) instanceof Promise ? null : metas.get(k) || null;
  const keep = (v) => { if (metas.has(k)) metas.set(k, v); };   // (not when the session has cleared it meanwhile)
  metas.set(k, AD.meta(type, imdb).then((m) => { keep(m || false); soon(); return m; }, () => keep(false)));
  while (metas.size > META_MAX) metas.delete(metas.keys().next().value);
  return null;
}
// the lookups asking now (a title's details land on the title itself, as x._d)
const enriched = new Map();
let enrichT = 0;
let lookups = 0;           // (tests) how many details lookups Home has started
function enrich(x) {
  if (!x || x._d || enriched.has(x)) return;
  const imdb = x.imdb || (/^tt/.test(x.id) ? x.id : '');
  if (!imdb) { x._d = {}; return; }
  lookups++;
  enriched.set(x, AD.meta(x.kind, imdb).then((m) => {
    x._d = m ? { runtime: m.runtime, genres: m.genres, rating: parseFloat(m.imdbRating) || 0, background: m.background, releaseInfo: m.releaseInfo } : {};
    if (!x.overview && m?.description) x.overview = m.description;
    if (focused()?.x === x) { drawBlock(); answerPicture(true); }
  }, () => { x._d = {}; }).finally(() => enriched.delete(x)));
}

// ---------- the items: what each says and does ----------
// An item: { t, key, ... }. view(item): { kicker, title, fact: [bold, ...rest], acts: [{ a, l }], picture, bar }
const gameTitle = (g) => `${g.away.name} at ${g.home.name}`;
function gameView(it) {
  const g = gameById(it.g.id) || it.g, sv = show(g), hid = sv?.hidden, sg = sv?.g || g, row = heroRow(g);
  const ch = bestChannel(g), chn = chShort(ch ? ch.name : g.tv?.[0] || '');
  const live = g.state === 'in' || heldLive(g);
  const v = { kicker: ['NBA', g.venue || '', chn].filter(Boolean).join(' · '), title: gameTitle(g), game: g };
  if (row?.kind === 'behind' || row?.kind === 'resume') {
    v.fact = ['Replay', row.pos?.chapter ? `you stopped in ${row.pos.chapter}` : 'you started it'];
    v.acts = [{ a: 'resume', l: 'Resume' }, { a: row.kind === 'behind' ? 'golive' : 'tipoff', l: row.kind === 'behind' ? 'Back to live' : 'From tip-off' }, { a: 'game', l: 'Game page' }];
  } else if (g.state === 'pre') {
    v.fact = [`Tip-off ${hm(g.date)}`, tipsIn(g.date).replace(/^Tips off in/, 'in')]; v.gold = true;
    v.acts = [...(ch && g.date - Date.now() < 3 * 3600e3 ? [{ a: 'watch', l: 'Watch pre-game' }] : []), { a: 'game', l: 'Game page' }];
  } else if (live) {
    v.fact = ['Live', hid ? 'Score hidden' : (g.detail || '').replace(/^(\d)(st|nd|rd|th)\b/, '$1$2 quarter')]; v.live = true;
    v.acts = [{ a: 'watch', l: 'Watch live' }, ...(replaysOf(g)?.length || row?.kind === 'live-tipoff' ? [{ a: 'tipoff', l: 'From tip-off' }] : []), { a: 'game', l: 'Game page' }];
  } else if (row?.kind === 'morning' || row?.kind === 'looking') {
    v.fact = ['Last night', row.kind === 'looking' ? 'looking for a replay' : 'the replay is ready'];
    v.acts = [...(row.kind === 'morning' ? [{ a: 'tipoff', l: 'Watch from tip-off' }] : []), { a: 'game', l: 'Game page' }];
  } else {
    v.fact = ['Final', hid ? 'Score hidden' : `${short(g.away.name)} ${sg.away.score}, ${short(g.home.name)} ${sg.home.score}`];
    v.acts = [...(replaysOf(g)?.length ? [{ a: 'tipoff', l: 'Watch the replay' }] : []), { a: 'game', l: 'Game page' }];
  }
  if (!hid && g.state !== 'pre' && !(row?.kind === 'behind' || row?.kind === 'resume')) v.score = [sg.away.score, sg.home.score];
  v.picture = { kind: 'game', g, key: `g:${g.id}:${g.state}` };
  return v;
}
function view(it) {
  if (!it) return null;
  if (it.t === 'game') return gameView(it);
  if (it.t === 'cont') {
    const p = it.p, x = p.item, ep = x.kind === 'episode', mk = x.kind === 'movie' ? videoMask(x) : null;
    if (x.kind === 'rp' || mk) {
      const g = x.game;
      return { kicker: g ? 'NBA · Replay' : `${x.channel || 'Live'} · Replay`, title: mk ? mk.title : g ? gameTitle(g) : x.title || x.name, fact: [x.pos?.chapter ? `Stopped in ${x.pos.chapter}` : 'Started'],
        acts: [{ a: 'resume', l: 'Resume' }, ...(g ? [{ a: 'tipoff', l: 'From tip-off' }] : [])], bar: pct(p), picture: g ? { kind: 'game', g: gameById(g.id) || g, key: `rp:${x.id}` } : { kind: 'flat', key: 'flat' } };
    }
    const imdb = imdbOfItem(x), m = metaOf(ep ? 'series' : 'movie', imdb), left = (p.d - p.t) / 60;
    const name = ep ? x.seriesName || x._title || m?.name || '' : x._title || x.name;
    return { kicker: ep ? `Series · Season ${x.season}, episode ${x.ep}` : ['Film', x.year].filter(Boolean).join(' · '), title: name,
      fact: [leftText(p.d - p.t), `ends ${endsAt(Math.round(left))}`], acts: [{ a: 'resume', l: ep ? `Resume episode ${x.ep}` : 'Resume' }, { a: 'details', l: 'Details' }],
      bar: pct(p), picture: m?.background ? { kind: 'img', url: bgUrl(m.background), key: `m:${imdb}` } : x.poster ? { kind: 'glow', url: x.poster, key: `gl:${x.poster}` } : { kind: 'flat', key: 'flat' } };
  }
  if (it.t === 'show') {
    const f = it.f, n = f.next, m = f.meta;
    return { kicker: `Series · Season ${n.season}, episode ${n.episode}`, title: f.name,
      fact: [f.fresh ? (f.count > 1 ? `${f.count} new episodes` : 'New episode') : 'Up next', ...(m?.runtime ? [`${m.runtime} min`, `ends ${endsAt(m.runtime)}`] : [])],
      acts: [{ a: 'playep', l: `Play episode ${n.episode}` }, { a: 'details', l: 'Details' }, { a: 'save', l: saveLabel(it) }],
      picture: m?.background ? { kind: 'img', url: bgUrl(m.background), key: `m:${f.imdb}` } : m?.poster ? { kind: 'glow', url: m.poster, key: `gl:${m.poster}` } : { kind: 'flat', key: 'flat' } };
  }
  if (it.t === 'title') {
    const x = it.x, d = x._d || {}, series = x.kind === 'series', rt = d.runtime || x.runtime;
    const genres = (d.genres || x.genres || []).slice(0, 2).map((g, i) => (i ? g.toLowerCase() : g)).join(', ');
    const fact = it.why ? [it.why] : series ? [String(d.releaseInfo || x.year || '').replace(/[–-]\s*$/, '') || 'Series', rt ? `about ${rt} min each` : ''] : rt ? [`Ends ${endsAt(rt)}`, dur(rt)] : [x.year ? String(x.year) : 'Film'];
    if (!series && (d.rating || x.rating)) fact.push(`IMDb ${(d.rating || x.rating).toFixed(1)}`);
    return { kicker: [series ? 'Series' : 'Film', x.year, genres].filter(Boolean).join(' · '), title: x.name, fact: fact.filter(Boolean),
      acts: [{ a: 'open', l: 'Open' }, { a: 'playnow', l: series ? 'Play episode 1' : 'Play' }, { a: 'save', l: saveLabel(it) }],
      picture: (d.background || x.background) ? { kind: 'img', url: bgUrl(d.background || x.background), key: `i:${x.id}` } : x.poster ? { kind: 'poster', url: x.poster, key: `p:${x.id}` } : { kind: 'flat', key: 'flat' } };
  }
  if (it.t === 'ch') {
    const ch = it.ch, pr = onNow(guideNow(ch)), pv = pr ? programmeView(ch, pr) : null;
    return { kicker: `Live · ${chName(ch)} · channel ${ch.num}`, title: pv?.title || chName(ch), fact: pr ? ['On now', `until ${hm(pr.end)}`] : ['Live'],
      acts: [{ a: 'tune', l: 'Watch live' }, { a: 'guide', l: 'Guide' }], picture: { kind: 'flat', logo: ch.logo, name: chName(ch), key: `c:${ch.id}` } };
  }
  if (it.t === 'pick') return { kicker: 'Your rows', title: 'Pick what you like', fact: ['Three genres start your rows', R.picked().length ? `you picked ${R.picked().join(', ')}` : 'Rapt learns the rest from what you watch'], acts: [{ a: 'pick', l: 'Pick genres' }], picture: null };
  if (it.t === 'door') return { kicker: 'Browse your library', title: it.d.label, fact: [it.d.kind === 'movie' ? 'Films' : 'Series', 'a long shelf to browse'], acts: [{ a: 'door', l: 'Open the shelf' }], picture: { kind: 'flat', key: 'flat' } };
  if (it.t === 'note') return { kicker: 'Films and series', title: 'Add an add-on', fact: ['Films and series come from Stremio add-ons', 'your provider stays your live TV'], acts: [{ a: 'addons', l: 'Add an add-on' }], picture: { kind: 'flat', key: 'flat' } };
  if (it.t === 'all') return { kicker: it.r.name, title: 'See all', fact: [it.r.see?.kind === 'series' ? 'The whole shelf in Series' : 'The whole shelf in Films'], acts: [{ a: 'all', l: 'See all' }], picture: null };
  if (it.t === 'hrow') return { kicker: `A row you hid on ${new Date(it.h.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`, title: it.h.name || 'A row', fact: ['Hidden', 'OK shows it on Home again'], acts: [{ a: 'unhide', l: 'Show it again' }], picture: { kind: 'flat', key: 'flat' } };
  if (it.t === 'htitle') return { kicker: `${it.x.kind === 'series' ? 'Series' : 'Film'} · not interested`, title: it.x.name, fact: ['Out of every row', `until ${new Date(it.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`], acts: [{ a: 'suggest', l: 'Suggest it again' }], picture: it.x.poster ? { kind: 'poster', url: it.x.poster, key: `p:${it.x.id}` } : null };
  return null;
}
const favOf = (it) => {
  const x = it.x || (it.f ? { kind: 'series', id: it.f.imdb, imdb: it.f.imdb, name: it.f.name, poster: it.f.meta?.poster || '', year: it.f.meta?.year } : null);
  return x ? { kind: x.kind, id: x.imdb || x.id, key: x.imdb || x.id, name: x.name, poster: x.poster, year: x.year ? String(x.year) : '', addon: { type: x.kind }, _genres: x.genres } : null;
};
const saveLabel = (it) => { const f = favOf(it); return f && isFav(f) ? 'Remove from Saved' : 'Save'; };

// What an action does
async function playEpisode(imdb, name, n, m) {
  return resumeAddonItem({ kind: 'episode', id: n.id || `${imdb}:${n.season}:${n.episode}`, name: n.name || `Episode ${n.episode}`, season: n.season, ep: n.episode, seriesId: imdb, seriesName: name, imdbSeries: imdb, poster: m?.poster || '', year: m?.year || '',
    copy: { source: '', key: '', binge: '', kind: 'series', tkey: imdb, tid: imdb, title: name, runtime: (m?.runtime || 0) * 60 } });
}
async function playNow(x) {
  const imdb = await SH.imdbOfItem(x);
  if (!imdb) return toast(`Rapt couldn't find ${x.name}'s details right now`, 3500);
  if (x.kind === 'series') {
    const m = await AD.meta('series', imdb).catch(() => null);
    const v = (m?.videos || []).filter((e) => e.season > 0).sort((a, b) => a.season - b.season || a.episode - b.episode)[0];
    if (!v) return toast('No episodes listed for this series yet', 3500);
    return playEpisode(imdb, m.name || x.name, v, m);
  }
  return resumeAddonItem({ kind: 'movie', id: imdb, name: x.name, _title: x.name, poster: x.poster, year: x.year || '', copy: { source: '', key: '', binge: '', kind: 'movie', tkey: imdb, tid: imdb, title: x.name, runtime: (x.runtime || x._d?.runtime || 0) * 60 } });
}
async function save(it) {
  const f = favOf(it); if (!f) return;
  const x = it.x || f;
  if (!/^tt/.test(f.id)) { const id = await SH.imdbOfItem(x); if (!id) return toast('Saved · Rapt couldn\'t find this title\'s details'); f.id = f.key = id; }
  toast(toggleFav(f) ? `Saved · ${f.name} is in Saved` : `Removed · ${f.name} is out of Saved`);
  drawBlock();
}
export function act(it, a) {
  if (!it) return;
  const g = it.g && (gameById(it.g.id) || it.g);
  switch (a) {
    case 'watch': { const ch = bestChannel(g); return ch ? tune(ch) : push('game', { id: g.id }); }
    case 'tipoff': return it.t === 'cont' && it.p.item.game ? watchFromTipoff(gameById(it.p.item.game.id) || it.p.item.game) : watchFromTipoff(g);
    case 'golive': return heroAct(g, 'behind', 'golive');
    case 'game': return push('game', { id: (g || it.p?.item.game).id });
    case 'resume': {
      if (it.t === 'game') return resumeGame(g);
      const x = it.p.item;
      if (x.kind === 'rp' && !x.game) { const ch = catalog.live?.byId.get(x.ch); return ch && playProgramme(ch, { title: x.title, start: x.start, end: x.end }); }
      return resumeItem(x);
    }
    case 'restart': return resumeItem(it.p.item, { restart: true });
    case 'details': return it.t === 'cont' ? openTitle(it.p.item) : it.t === 'show' ? SH.openItem({ kind: 'series', id: it.f.imdb, imdb: it.f.imdb, name: it.f.name, year: it.f.meta?.year || 0, poster: it.f.meta?.poster || '', genres: it.f.meta?.genres || [] }) : SH.openItem(it.x);
    case 'playep': return playEpisode(it.f.imdb, it.f.name, it.f.next, it.f.meta);
    case 'open': return SH.openItem(it.x);
    case 'playnow': return playNow(it.x);
    case 'save': return save(it);
    case 'tune': return tune(it.ch);
    case 'guide': return go('live', { ch: it.ch.id });
    case 'savech': return toast(toggleFav(it.ch) ? `Saved · ${chName(it.ch)} is in Saved` : `Removed · ${chName(it.ch)} is out of Saved`);
    case 'pick': return pickSheet(() => refreshRows(true));
    case 'door': return go(it.d.kind, { shelf: it.d.shelf });
    case 'addons': return go('account', { group: 'addons' });
    case 'all': return go(it.r.see.kind, { shelf: it.r.see.shelf });
    case 'unhide': R.unhideRow(it.id); toast(`Back on Home · ${it.h.name || 'the row'}`); return refreshRows(true);
    case 'suggest': return suggest(it);
    case 'watched': markWatched(it.p.item); return redraw(true);
    case 'remove': { const s = homeHidden(); s.add(`${it.p.item.kind}:${it.p.item.id}`); store.set(scoped('homeHidden'), [...s].slice(-200)); return redraw(true); }
    case 'notwanted': return notWanted(it);
    case 'hiderow': return hideRow(it);
    case 'why': return whySheet(it.r, () => hideRow(it));
    case 'more': return itemMenu(it, menuOf(it, shelves[cur]), document.activeElement);
    default: return null;
  }
}

// ---------- Not interested and Hide this row, with Put it back (batch4 home-notinterested, home-rowhidden) ----------
// The title's own record, so the Hidden shelf can show it (rows.js keeps only its keys)
const NW = () => scoped('raptNotWanted');
function notWanted(it) {
  const x = it.x;
  R.notWanted(x);
  const keys = [x.imdb || SH.dkey(x), SH.dkey(x)];
  // (with the row it was in and its place there, so Suggest it again can put it back at once)
  const m = store.get(NW(), {}); m[keys[0]] = { kind: x.kind, id: x.id, imdb: x.imdb || '', name: x.name, poster: x.poster || '', year: x.year || '', genres: x.genres || [], keys, row: it.r?.id || '', at: idx[shelves[cur]?.id] || 0 }; store.set(NW(), m);
  startUndo({ kind: 'title', it, keys });
}
function unwant(x, keys) {
  const m = SH.notInterested(); for (const k of keys || [x.imdb || SH.dkey(x), SH.dkey(x)]) delete m[k]; store.set(SH.hiddenKey(), m);
  const r = store.get(NW(), {}); for (const k of keys || []) delete r[k]; store.set(NW(), r);
}
// Suggest it again: a page built since Not interested left the title out of its row, so it goes back into that row now
// (where it was), and the page is built again so the next start has it too
function suggest(it) {
  const x = it.x;
  unwant(x, it.keys);
  const r = page?.rows?.find((w) => w.id === x.row && Array.isArray(w.items));
  const same = (y) => (x.imdb && y.imdb === x.imdb) || SH.dkey(y) === SH.dkey(x);
  if (r && !r.items.some(same)) r.items.splice(Math.min(x.at || 0, r.items.length), 0, { kind: x.kind, id: x.id, imdb: x.imdb || undefined, name: x.name, poster: x.poster, year: x.year, genres: x.genres || [] });
  toast(`Suggested again · ${x.name}`);
  redraw(true);
  refreshRows(true);
}
// the titles he said Not interested to, left out of the rows as Home draws them (the page may be older than that)
function unwantedNow() {
  const m = SH.notInterested(), now = Date.now();
  return (x) => [x.imdb, SH.dkey(x)].some((k) => k && m[k] > now);
}
function hideRow(it) {
  const r = it.r; if (!r) return;
  R.hideRow(r);
  startUndo({ kind: 'row', it, row: r });
}
function startUndo(u) {
  endUndo(false);
  undo = { ...u, sid: shelves[cur]?.id, timer: setTimeout(() => endUndo(false), UNDO_MS) };
  draw();
  focus(blockEl.querySelector('[data-a="putback"]'));
}
// back: true puts it back; false lets it go (the gap closes, focus stays at that place). Focus moves to the shelf only
// when it was on Home's block or shelf: the timer can end it while he is in the menu or a sheet, and leaves him there.
function endUndo(back) {
  if (!undo) return false;
  const u = undo; undo = null; clearTimeout(u.timer);
  const a = document.activeElement, here = !a || a === document.body || !a.isConnected || blockEl.contains(a) || shelfEl.contains(a);
  if (back) {
    if (u.kind === 'title') unwant(u.it.x, u.keys); else R.unhideRow(u.row.id);
    toast(u.kind === 'title' ? `Put back · ${u.it.x.name}` : `Put back · ${u.row.name}`);
    calm = Date.now() + CALM;
  }
  const at = idx[shelves[cur]?.id] || 0;
  if (!back && u.kind === 'title') shelves.forEach((s) => { s.items = s.items.filter((x) => !(x.t === 'title' && x.x === u.it.x)); });
  if (!back && u.kind === 'row') { const i = shelves.findIndex((s) => s.id === u.row.id); if (i >= 0) { shelves.splice(i, 1); if (cur >= shelves.length) cur = Math.max(0, shelves.length - 1); } }
  else if (shelves[cur]) idx[shelves[cur].id] = Math.min(at, Math.max(0, shelves[cur].items.length - 1));
  addHidden();
  draw();
  if (here) focusItem();
  return true;
}

// ---------- the shelves ----------
function lineupItems() {
  const L = buildLines();
  // A game day: the game first, whatever the hour, unless "Your team first" is off (homeplan's gameDayGame is null then)
  const gi = L.findIndex((l) => l.kind === 'game');
  if (gi > 0) L.unshift(...L.splice(gi, 1));
  return L.map((l) => {
    if (l.kind === 'game') return { t: 'game', g: l.g, key: `g:${l.g.id}`, mine: true };
    if (l.kind === 'cont') return { t: 'cont', p: l.p, key: `c:${l.p.item.kind}:${l.p.item.id}` };
    if (l.kind === 'new' || l.kind === 'short') return { t: 'show', f: l.f, key: `n:${l.f.imdb}` };
    if (l.kind === 'film') return { t: 'title', x: l.it, key: `t:${l.it.kind}:${l.it.id}`, why: l.cold ? 'Popular now' : 'A film for tonight' };
    if (l.kind === 'ch') return { t: 'ch', ch: l.ch, key: `ch:${l.ch.id}` };
    return { t: 'pick', key: 'pick' };
  });
}
function rowShelf(r, unw) {
  const items = r.list.filter((x) => !(r.type === 'poster' && unw?.(x))).map((x) => {
    if (r.type === 'poster') return { t: 'title', x, key: `t:${x.kind}:${x.id}`, r };
    if (r.type === 'game') return { t: 'game', g: x, key: `g:${x.id}`, r };
    if (r.type === 'channel') return { t: 'ch', ch: x, key: `ch:${x.id}`, r };
    if (r.type === 'door') return { t: 'door', d: x, key: `door:${x.kind}:${x.shelf}`, r };
    if (r.type === 'note') return { t: 'note', key: 'note', r };
    if (x.cont) return { t: 'cont', p: x.cont, key: `c:${x.cont.item.kind}:${x.cont.item.id}`, r };
    if (x.show) return { t: 'show', f: x.show, key: `n:${x.show.imdb}`, r };
    return null;
  }).filter(Boolean);
  if (r.more && r.see) items.push({ t: 'all', key: `all:${r.id}`, r });
  return { id: r.id, name: r.name, reason: r.reason, items, row: r };
}
function addHidden() {
  shelves = shelves.filter((s) => s.id !== 'hidden');
  if (!S.acc) return;
  const rows = Object.entries(R.hiddenRows()).map(([id, h]) => ({ t: 'hrow', id, h, key: `hr:${id}` }));
  const now = Date.now(), m = SH.notInterested(), recs = store.get(NW(), {});
  const titles = Object.entries(recs).filter(([k]) => m[k] > now && !(undo?.kind === 'title' && undo.keys.includes(k))).map(([k, x]) => ({ t: 'htitle', x, keys: x.keys, until: m[k], key: `ht:${k}` }));
  const items = [...rows.filter((r) => !(undo?.kind === 'row' && undo.row.id === r.id)), ...titles];
  if (items.length) shelves.push({ id: 'hidden', name: 'Hidden', reason: `${rows.length} row${rows.length === 1 ? '' : 's'} · ${titles.length} title${titles.length === 1 ? '' : 's'}`, items });
}
function buildShelves() {
  const keepId = shelves[cur]?.id;
  const out = [];
  const L = S.acc ? lineupItems() : [];
  if (L.length) out.push({ id: 'tonight', name: 'Tonight', reason: '', items: L });
  const unw = unwantedNow();
  for (const r of shownRows(page)) { if (undo?.kind === 'row' && undo.row.id === r.id) continue; const s = rowShelf(r, unw); if (s.items.length) out.push(s); }
  // (a title he has just said Not interested to stays greyed in its place until Put it back has gone)
  if (undo?.kind === 'title') { const sh = out.find((s) => s.id === undo.sid); if (sh && !sh.items.some((x) => x.x === undo.it.x)) sh.items.splice(Math.min(idx[sh.id] || 0, sh.items.length), 0, undo.it); }
  if (undo?.kind === 'row') { const at = Math.min(shelves.findIndex((s) => s.id === undo.row.id), out.length); if (at >= 0) out.splice(at, 0, shelves.find((s) => s.id === undo.row.id) || rowShelf({ ...undo.row, list: [] })); }
  shelves = out;
  addHidden();
  const i = shelves.findIndex((s) => s.id === keepId);
  cur = i >= 0 ? i : Math.min(cur, Math.max(0, shelves.length - 1));
}

// ---------- drawing ----------
const shelf = () => shelves[cur] || null;
function focused() {
  const s = shelf(); if (!s) return null;
  const j = Math.min(idx[s.id] || 0, s.items.length - 1);
  return s.items[j] ? { s, j, x: s.items[j].x, it: s.items[j] } : null;
}
function cardHtml(it, j) {
  const hold = ' data-hold';
  const gone = undo?.kind === 'title' && it === undo.it ? ' r-gone' : '';
  const base = `tabindex="-1" data-i="${j}" data-key="${esc(it.key)}"`;
  if (it.t === 'game') {
    const g = gameById(it.g.id) || it.g, sv = show(g), sg = sv?.g || g, hid = sv?.hidden;
    const live = g.state === 'in' || heldLive(g), sc = (t) => (g.state === 'pre' || hid ? '' : `<b>${esc(t.score)}</b>`);
    const mineA = g.away.abbr === favTeam(), mineH = g.home.abbr === favTeam(), any = mineA || mineH;
    const st = g.state === 'pre' ? `${hm(g.date)}${bestChannel(g) || g.tv?.[0] ? ` · ${esc(bestChannel(g) ? chName(bestChannel(g)) : g.tv[0])}` : ''}` : live ? `<span class="r-livew">Live</span>${hid ? ' · Score hidden' : g.detail ? ` · ${esc(g.detail)}` : ''}` : hid ? 'Ended · Score hidden' : 'Final';
    return `<div class="r-card r-sb fx${isMine(g) ? ' mine' : ''}${gone}" ${base}${hold}><div class="r-tm${any && !mineA ? ' r-them' : ''}"><img src="${esc(g.away.logo || '')}" alt="">${esc(g.away.name)}${sc(sg.away)}</div><div class="r-tm${any && !mineH ? ' r-them' : ''}"><img src="${esc(g.home.logo || '')}" alt="">${esc(g.home.name)}${sc(sg.home)}</div><div class="r-st">${st}</div></div>`;
  }
  if (it.t === 'ch') {
    const pr = onNow(guideNow(it.ch)), pv = pr ? programmeView(it.ch, pr) : null;
    return `<div class="r-card r-chc fx${gone}" ${base}${hold}><div class="r-cr">${it.ch.logo ? `<img src="${esc(it.ch.logo)}" alt="">` : ''}<span>${esc(it.ch.num)}</span></div><div class="r-t">${esc(pv?.title || chName(it.ch))}<small>${pr ? `until ${hm(pr.end)}` : esc(chName(it.ch))}</small></div></div>`;
  }
  if (it.t === 'door' || it.t === 'note' || it.t === 'pick' || it.t === 'hrow') {
    const t = it.t === 'door' ? it.d.label : it.t === 'note' ? 'Add an add-on' : it.t === 'pick' ? 'Pick what you like' : it.h.name || 'A row';
    const s = it.t === 'door' ? (it.d.kind === 'movie' ? 'Films' : 'Series') : it.t === 'note' ? 'For films and series' : it.t === 'pick' ? 'Three genres' : 'Hidden row';
    return `<div class="r-card r-tx fx${gone}" ${base}${it.t === 'hrow' ? '' : ''}><div class="r-t">${esc(t)}<small>${esc(s)}</small></div></div>`;
  }
  if (it.t === 'all') return `<div class="r-p r-all fx" ${base}><span class="r-ini">See all</span></div>`;
  // a poster: a title, something he is in, a new episode, a hidden title
  let poster = '', name = '', bar = null;
  if (it.t === 'title' || it.t === 'htitle') { poster = it.x.poster; name = it.x.name; }
  else if (it.t === 'cont') { const x = it.p.item; poster = x.kind === 'episode' ? metaOf('series', imdbOfItem(x))?.poster || x.poster : x.poster; name = x.seriesName || x._title || x.name || x.title; bar = pct(it.p); }
  else if (it.t === 'show') { poster = it.f.meta?.poster; name = it.f.name; }
  return `<div class="r-p fx${gone}" ${base}${it.t === 'htitle' ? '' : hold}><span class="r-ini">${esc(initials(name || ''))}</span>${poster ? `<img data-src="${esc(posterUrl(poster))}" alt="" decoding="async">` : ''}${bar != null ? `<i class="r-bar"><i style="width:${bar}%"></i></i>` : ''}</div>`;
}
function drawShelf() {
  const s = shelf();
  if (!s) { setHtml(shelfEl, ''); return; }
  const prev = shelves[cur - 1], next = shelves[cur + 1];
  const nb = [prev ? `▲ ${esc(prev.name)}` : '', next ? `▼ ${esc(next.name)}` : ''].filter(Boolean).join(' · ');
  const off = S.offline && page ? ` · as it was at ${hm(page.at || Date.now())}` : '';
  setHtml(shelfEl, `<div class="r-name">${esc(s.name)}<span class="r-of"></span>${off ? `<span>${esc(off)}</span>` : ''}</div><div class="r-next">${nb}</div><div class="r-clip"><div class="r-row" data-row data-sid="${esc(s.id)}">${s.items.map(cardHtml).join('')}</div></div>`);
  const row = shelfEl.querySelector('.r-row');
  row.navHook = (dir) => {
    if (dir === 'down') { if (cur < shelves.length - 1) { toShelf(cur + 1); return true; } return true; }
    if (dir === 'up' && cur > 0) { toShelf(cur - 1); return true; }
    return undefined;   // Left / Right along the shelf; Up from the first shelf to the actions
  };
  place();
}
function place() {
  const s = shelf(); if (!s) return;
  const j = Math.min(idx[s.id] || 0, s.items.length - 1);
  const row = shelfEl.querySelector('.r-row'); if (!row) return;
  const kids = row.children;
  const prev = kids[j - 1];
  row.style.transform = `translateX(${prev ? -prev.offsetLeft : 0}px)`;
  const of = shelfEl.querySelector('.r-of'); if (of) of.textContent = s.items.length > 1 ? `${j + 1} of ${s.items.length}` : '';
  // pictures near the focus only; far ones dropped (memory: BUILD-PLAN 2)
  for (let i = 0; i < kids.length; i++) {
    const im = kids[i].querySelector('img[data-src]'); if (!im) continue;
    if (i >= j - NEAR[0] && i <= j + NEAR[1]) { if (!im.getAttribute('src')) { im.src = im.dataset.src; im.onerror = () => im.remove(); } }
    else if ((i < j - FAR || i > j + FAR) && im.getAttribute('src')) im.removeAttribute('src');
  }
}
function factHtml(v) {
  const [b, ...rest] = v.fact || [];
  const lead = v.live ? `<span class="r-livew">${esc(b)}</span>` : `<b${v.gold ? ' class="r-gold"' : ''}>${esc(b || '')}</b>`;
  return `${lead}${rest.filter(Boolean).map((x) => ` · ${esc(x)}`).join('')}`;
}
function drawBlock() {
  const f = forced ? null : focused();
  if (undo) {
    const u = undo, isT = u.kind === 'title';
    setHtml(blockEl, `<div class="r-k">${esc(isT ? `${u.it.x.kind === 'series' ? 'Series' : 'Film'} · out of every row for 30 days` : 'Row · hidden from Home')}</div><h1>${esc(isT ? u.it.x.name : u.row.name)}</h1>
      <div class="r-m"><b>${isT ? 'Not interested' : 'Hidden'}</b> · it stays under Hidden, at the end of Home</div>
      <div class="r-act" data-row><span class="r-pill r-undo fx" tabindex="-1" data-a="putback"><i class="r-wipe" style="animation-duration:${UNDO_MS}ms"></i><span>Put it back</span></span><span class="r-hint">or press Back</span></div>`);
    return;
  }
  if (!f) return drawState();
  const v = view(f.it); if (!v) { setHtml(blockEl, ''); return; }
  const first = cur === 0;   // rule 5: the whole actions row only where Up reaches it
  const acts = v.acts || [];
  const pills = (first ? [...acts, ...(f.it.t !== 'all' && f.it.t !== 'note' && f.it.t !== 'door' && f.it.t !== 'pick' ? [{ a: 'more', l: 'More' }] : [])] : acts.slice(0, 1))
    .map((p, i) => `<span class="r-pill${first ? ' fx' : ''}${i ? '' : ' first'}" tabindex="-1" data-a="${p.a}">${esc(p.l)}</span>`).join('');
  const hint = !first && menuOf(f.it, f.s).length ? '<span class="r-hold">Hold <i class="r-key">OK</i> · more</span>' : '';
  const title = v.score
    ? `<div class="r-duel"><h1>${esc(v.game.away.name)}&nbsp;</h1><h1>at ${esc(v.game.home.name)}</h1><b class="${v.game.away.abbr === favTeam() ? 'us' : 'them'}">${esc(v.score[0])}</b><b class="${v.game.home.abbr === favTeam() ? 'us' : 'them'}">${esc(v.score[1])}</b></div>`
    : `<h1${String(v.title).length > 22 ? ' class="long"' : ''}>${esc(v.title)}</h1>`;
  const off = S.offline ? '<div class="r-m"><b>Needs a connection to play</b> · Rapt tries again every 30 s</div>' : `<div class="r-m">${factHtml(v)}</div>`;
  setHtml(blockEl, `<div class="r-k">${esc(v.kicker)}</div>${title}${off}<div class="r-act"${first ? ' data-row' : ''}><i class="r-key r-ok">OK</i>${pills}${hint}</div>`);
  blockEl.classList.toggle('r-game', f.it.t === 'game');
}
// the states with nothing to show (batch4 state-loading, state-empty, state-offline-cold, state-error-shelf)
function drawState() {
  let k, t, m, pills;
  const st = forced || (!loaded ? 'loading' : S.offline ? 'offline' : pageErr ? 'error' : 'empty');
  if (st === 'loading') { k = 'Home'; t = 'Getting your Home'; m = '<b>Asking your add-ons</b> · your rows come in a moment'; pills = []; }
  else if (st === 'offline') { k = 'No connection'; t = 'Your TV is offline'; m = '<b>The provider isn\'t answering</b> · Rapt carries on by itself when it\'s back'; pills = [['retry', 'Try again now'], ['live', 'Open Live']]; }
  else if (st === 'error') { k = 'Home'; t = 'Your rows didn\'t come'; m = '<b>The add-ons aren\'t answering</b> · what loaded stays'; pills = [['retry', 'Try again'], ['live', 'Open Live']]; }
  else { k = 'Home · nothing to show yet'; t = 'No films or series yet'; m = 'Films and series come from Stremio add-ons. Add one to fill this page.'; pills = [['addons', 'Add an add-on'], ['live', 'Open Live']]; }
  setHtml(blockEl, `<div class="r-k">${esc(k)}</div><h1>${esc(t)}</h1><div class="r-m">${m}</div>${pills.length ? `<div class="r-act" data-row>${pills.map(([a, l], i) => `<span class="r-pill fx${i ? '' : ' first'}" tabindex="-1" data-a="st:${a}">${esc(l)}</span>`).join('')}</div>` : ''}`);
  setHtml(shelfEl, st === 'loading' ? `<div class="r-name">Tonight<span>getting your rows</span></div><div class="r-clip"><div class="r-row">${'<div class="r-p r-sk"></div>'.repeat(10)}</div></div>` : '');
  pic?.want({ kind: 'flat', key: 'flat' });
  mapEl?.classList.remove('vis');
}
function drawMap() {
  const from = Math.max(0, Math.min(cur - 2, shelves.length - 6));   // (six names at most: the map stays under the menu)
  setHtml(mapEl, shelves.slice(from, from + 6).map((s, k) => { const i = from + k; return `<span${i === cur ? ' class="on"' : ''}>${esc(s.name)}</span>`; }).join(''), false);
  mapEl.classList.add('vis');
  clearTimeout(mapT); mapT = setTimeout(() => mapEl.classList.remove('vis'), 1500);
}
function answerPicture(now) {
  const f = focused();
  if (!f || undo) return;
  const v = view(f.it);
  if (v?.picture) pic.want(v.picture, { now: !!now && false });
  // the details (runtime, genres, the backdrop) of the lit item and the next two, once focus rests as the picture does:
  // holding Right along a shelf asks for nothing on the way
  clearTimeout(enrichT);
  enrichT = setTimeout(() => {
    const g = focused(); if (!g || undo) return;
    if (g.it.t === 'title') enrich(g.it.x);
    for (const d of [1, 2]) { const n = g.s.items[g.j + d]; if (n?.t === 'title') enrich(n.x); }
  }, REST);
}
function draw() {
  if (!el || el.hidden) return;
  if (watching()) { behind = true; return; }
  const state = forced || (!focused() && !undo);
  el.classList.toggle('r-state', !!state);
  if (!state) { drawShelf(); drawBlock(); barPill(); return; }
  drawState();
  // (an empty, offline or error screen opens on its first pill: KEYMAP rule 3)
  const a = document.activeElement, pill = blockEl.querySelector('.r-pill.fx');
  if (pill && (!a || a === document.body || (el.contains(a) && !blockEl.contains(a)))) { el.classList.remove('r-item'); focus(pill); }
  barPill();
}
function focusItem() {
  const f = focused();
  const n = f ? shelfEl.querySelector(`.r-row > [data-i="${f.j}"]`) : blockEl.querySelector('.fx');
  if (n) focus(n);
}
function toShelf(i) {
  if (i < 0 || i >= shelves.length || i === cur) return;
  // (ending an undo can take a shelf out and add Hidden: the target is the shelf he asked for, found again after)
  if (undo) {
    const id = shelves[i].id, from = shelves[cur]?.id, down = i > cur;
    endUndo(false);
    i = shelves.findIndex((s) => s.id === id);
    if (i < 0) { const at = shelves.findIndex((s) => s.id === from); i = at < 0 ? cur : at + (down ? 1 : -1); }
    i = Math.max(0, Math.min(i, shelves.length - 1));
    if (!shelves[i]) return;
  }
  cur = i;
  drawShelf(); drawBlock(); drawMap();
  focusItem();
  answerPicture();
}
const soon = () => whenIdle(() => { if (el && !el.hidden && current() === 'home') draw(); });
function redraw(full) { if (full) buildShelves(); draw(); }

// ---------- data ----------
function refreshRows(force) {
  R.buildPage({ force }).then((p) => { if (!p) return; page = p; pageErr = false; loaded = true; buildShelves(); soon(); }).catch(() => { pageErr = true; loaded = true; soon(); });
}
export const gameLit = () => !!el && !el.hidden && focused()?.it.t === 'game' && focused()?.it.mine;
function barPill() { setBar({ live: liveShown(myGame()), liveQuiet: gameLit() }); }

export default {
  name: 'home',
  mount(root) {
    el = root;
    root.classList.add('rapt', 'r-home');
    root.innerHTML = `<div class="r-art"><div class="r-bd"><img alt=""></div><div class="r-bd"><img alt=""></div><div class="r-field"></div><div class="r-flat"></div><div class="r-cap"></div><div class="r-scrim"></div></div>
      <section class="r-block"></section><div class="r-map"></div><section class="r-shelf"></section>`;
    blockEl = root.querySelector('.r-block'); shelfEl = root.querySelector('.r-shelf'); mapEl = root.querySelector('.r-map');
    pic = createPicture(root.querySelector('.r-art'), { rest: REST, target: () => 0.28, fieldHtml: courtHtml, sel: { field: '.r-field', flat: '.r-flat', layers: '.r-bd' } });
    root.addEventListener('tvfocus', (e) => {
      const c = e.target.closest('.r-row > .fx');
      root.classList.toggle('r-item', !!c);
      if (c) {
        const s = shelf(); if (!s) return;
        const j = +c.dataset.i;
        if (undo && !(undo.kind === 'title' && s.items[j] === undo.it)) { endUndo(false); return; }
        idx[s.id] = j;
        place(); drawBlock(); answerPicture(); barPill();
      }
    });
    root.addEventListener('click', (e) => {
      const p = e.target.closest('[data-a]');
      if (p) {
        const a = p.dataset.a;
        if (a === 'putback') { endUndo(true); return; }
        if (a.startsWith('st:')) { const w = a.slice(3); if (w === 'retry') { pageErr = false; refreshRows(true); if (S.offline) S.src?.login().catch(() => {}); } else if (w === 'live') go('live'); else go('account', { group: 'addons' }); return; }
        return act(focused()?.it, a);
      }
      const c = e.target.closest('.r-row > .fx');
      if (c && Date.now() < calm) return;
      if (c) { const it = shelf()?.items[+c.dataset.i]; const v = view(it); if (it && v?.acts?.[0]) act(it, v.acts[0].a); }
    });
    root.addEventListener('tvhold', (e) => {
      const c = e.target.closest('.r-row > .fx'); if (!c) return;
      const it = shelf()?.items[+c.dataset.i]; if (!it) return;
      const rows = menuOf(it, shelf());
      if (rows.length) itemMenu(it, rows, c);
    });
    const later = () => whenIdle(() => { if (current() !== 'home' || el.hidden) return; buildShelves(); draw(); });
    on('nba', later); on('progress', later); on('favs', later); on('replays', later); on('feeds', later); on('summary', later);
    on('catalog', (k) => { if (k === 'live') later(); });
    on('rows', (p) => { page = p; loaded = true; pageErr = false; later(); });
    on('rows-stale', () => { if (current() !== 'home') refreshRows(); });
    on('tmdb', () => refreshRows(true));
    on('addons', () => refreshRows());
    on('online', later); on('offline', later);
    on('player-closed', () => { if (behind) { behind = false; buildShelves(); draw(); } });
    on('session', () => { page = null; shelves = []; idx = {}; cur = 0; loaded = false; resetLineData(); metas.clear(); });
    launchDone.then(later);
    setInterval(later, 30000);
  },
  async enter(root, params, { fresh }) {
    if (fresh && !undo) { cur = 0; idx[shelves[0]?.id] = 0; }
    buildShelves(); draw();
    if (!page) { const p = await R.cachedPage().catch(() => null); if (p && !page) { page = p; loaded = true; buildShelves(); draw(); } }
    loadLineData(() => { buildShelves(); soon(); }).catch(() => {});
    if (R.pageStale()) refreshRows(); else loaded = true;
    if (!page && !R.isBuilding()) setTimeout(() => { if (!page) { loaded = true; soon(); } }, 20000);
    ensure('live').then(() => { buildShelves(); soon(); }).catch(() => {});
    const g = myGame(); if (g) findFeeds(g);
    answerPicture();
  },
  entry: (root) => { const f = focused(); return (f && root.querySelector(`.r-row > [data-i="${f.j}"]`)) || root.querySelector('.r-block .fx') || null; },
  key(k) {
    if (k === 'chdown') { toShelf(cur + 1); return true; }
    if (k === 'chup') { toShelf(cur - 1); return true; }
    return false;
  },
  // Back (KEYMAP): Put it back while it shows; on an action, the shelf; below the first shelf, the first shelf; there, the
  // menu. On the menu Back is the menu's own (Home: leave the app), whatever shelf is current or undo shows
  back() {
    const a = document.activeElement;
    if (document.getElementById('topbar')?.contains(a)) return false;
    if (undo) { endUndo(true); return true; }
    if (blockEl.contains(a) && focused()) { focusItem(); return true; }
    if (cur > 0) { toShelf(0); return true; }
    return false;
  },
  leave() { setBar({ live: liveShown(myGame()), liveQuiet: false }); if (undo) endUndo(false); },
  toTop() {},
  gameLit,
  // (tests) what Home has
  force(k) { forced = k || null; draw(); if (!forced) focusItem(); },
  state: () => ({ shelves: shelves.map((s) => ({ id: s.id, name: s.name, n: s.items.length, keys: s.items.slice(0, 3).map((x) => x.key), all: s.items.map((x) => x.key) })), cur, focused: focused()?.it.key || '', loaded, pageErr, undo: undo?.kind || '', lookups, enriching: enriched.size, metas: metas.size }),
};

// The court (final.css .court): navy, the arc, his team's crest large at the right, the other team's the badge
function courtHtml(g) {
  const mine = g.home.abbr === favTeam() ? g.home : g.away.abbr === favTeam() ? g.away : g.home;
  const other = mine === g.home ? g.away : g.home;
  return `<div class="r-court"><div class="r-arc"></div><img class="r-crest" src="${esc(mine.logo || '')}" alt=""><img class="r-badge" src="${esc(other.logo || '')}" alt=""><div class="r-csc"></div></div>`;
}
// (for the tests and the sheets)
export const homeFocused = focused;
export const homeKeys = { lastChannel };
