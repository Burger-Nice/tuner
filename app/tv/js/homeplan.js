// Home's decisions, apart from how Home draws them (design/ui-v1/home-final/SPEC.md 3, 4, 6): which lines the Marquee
// shows and in what order, which browsing rows have something to show and what they say, and the lineup's slow parts
// (what is new in his shows, the film for tonight) kept for the next start. Any look's Home draws from these.
// (Moved here unchanged from screens/home.js.)
import { hm } from './util.js';
import { S, on, store, scoped, settings, favList, continueRows, progressOf, inProgress } from './state.js';
import { catalog } from './catalog.js';
import { nba, myGame, heldLive } from './games.js';
import { morningGame, WINDOW } from './catchup.js';
import { anyStreamAddon } from './imdb.js';
import * as R from './rows.js';
import { noProvider, WORDS } from './noprov.js';
import * as SH from './shelves.js';
import * as TM from './tmdb.js';

export let lineData = { day: -1, film: null, cold: null, shows: [], hist: null };
export function resetLineData() { lineData = { day: -1, film: null, cold: null, shows: [], hist: null }; }
export const lastChannel = () => catalog.live?.byId.get(store.get(scoped('lastLive'), '')) || null;
export const homeHidden = () => new Set(store.get(scoped('homeHidden'), []));
// Continue watching, the same on all three apps: what he is part-way through (without what he removed from Home), then
// the next episode of the shows he follows (one entry per show).
export const startedNow = () => { const hide = homeHidden(); return continueRows().filter((p) => !hide.has(`${p.item.kind}:${p.item.id}`)); };
export function watchingNow(shows) {
  const cont = startedNow().slice(0, 12).map((p) => ({ cont: p }));
  const have = new Set(cont.map((c) => imdbOfItem(c.cont.item)).filter(Boolean));
  return [...cont, ...shows.filter((f) => f.next && f.count && !have.has(f.imdb)).map((f) => ({ show: f }))].slice(0, 16);
}
export function removeFromHome(it) { const s = homeHidden(); s.add(`${it.kind}:${it.id}`); store.set(scoped('homeHidden'), [...s].slice(-200)); }
// played again: back on Home, from where it stopped
on('vod-play', (it) => { const s = homeHidden(), k = `${it?.kind}:${it?.id}`; if (s.delete(k)) store.set(scoped('homeHidden'), [...s]); });
export const late = () => new Date().getHours() >= 23 || new Date().getHours() < 4;
export const imdbOfItem = (it) => (it.kind === 'episode' ? it.imdbSeries || (/^tt/.test(it.id) ? String(it.id).split(':')[0] : '') : /^tt\d+$/.test(it.id) ? it.id : '');

// ---------- the game (home-v2 3.2; catch-up 5.1) ----------
// Your team's game leads from 3 h before tip-off to 30 min after the final; then the morning after (a hidden game with
// a replay). Earlier on a game day it is the lineup's last line.
const finalAt = new Map();   // game id: when its final was first seen (the game's object is a new one at every refresh)
export function heroGame() {
  if (settings().heroGame === false) return null;
  const g = myGame();
  if (g) {
    if (g.state === 'in' || heldLive(g)) return g;
    if (g.state === 'pre' && g.date - Date.now() < 3 * 3600e3) return g;
    if (g.state === 'post' && Date.now() - g.date < WINDOW + 3600e3 && Date.now() - (finalAt.get(g.id) || Date.now()) < 30 * 60e3) { if (!finalAt.has(g.id)) finalAt.set(g.id, Date.now()); return g; }
  }
  return morningGame();
}
export const gameDayGame = () => (settings().heroGame === false ? null : heroGame() || myGame());

// ---------- the lineup (SPEC 3, 4) ----------
export function buildLines() {
  const out = [];
  const g = gameDayGame(), lead = !!heroGame();
  const cont = startedNow()[0];
  const films = anyStreamAddon();
  const cold = lineData.hist === false && !cont;
  if (cold) {
    if (films && lineData.cold) out.push({ kind: 'film', it: lineData.cold, cold: true });
    const ch = lastChannel();
    if (ch) out.push({ kind: 'ch', ch });
    out.push({ kind: films || !noProvider() ? 'pick' : 'setup', g: !!g });   // (genres fill no rows before there is an add-on)
  } else {
    if (cont) out.push({ kind: 'cont', p: cont });
    const contShow = cont?.item.kind === 'episode' ? imdbOfItem(cont.item) : '';
    const nw = lineData.shows.find((f) => f.fresh && f.count && f.next && f.imdb !== contShow);
    if (nw) out.push({ kind: 'new', f: nw });
    const shortEp = late() ? lineData.shows.find((f) => f.next && f.imdb !== contShow && f !== nw && (f.meta?.runtime || 99) < 45) : null;
    if (shortEp) out.push({ kind: 'short', f: shortEp });
    else if (films && lineData.film) out.push({ kind: 'film', it: lineData.film });
    if (out.length < 3) { const ch = lastChannel(); if (ch) out.push({ kind: 'ch', ch }); }
    if (out.length < (films ? 2 : 1) && !g) out.push({ kind: films || !noProvider() ? 'pick' : 'setup', g: !!g });   // (always a line to land on)
  }
  const base = out.slice(0, 3);
  if (g) { if (lead) base.unshift({ kind: 'game', g }); else base.push({ kind: 'game', g }); }
  return base;
}

// ---------- the rows ----------
// What a row shows now: its items (kept in the page) or, for the live rows, what the app has
export function rowItems(r) {
  if (r.live === 'yourshows') {
    return watchingNow(lineData.shows);
  }
  if (r.live === 'nba') return nba.today.slice(0, 15);
  if (r.live === 'saved') {
    const started = (it) => { const p = progressOf({ kind: 'movie', id: it.imdb }); return p && (p.done || inProgress(p)); };
    return [...SH.savedItems('movie'), ...SH.savedItems('series')].filter((it) => it.poster && !started(it));
  }
  if (r.live === 'library') return doors();
  if (r.live === 'channels') {
    const live = catalog.live; if (!live) return [];
    const out = [], seen = new Set(), add = (ch) => { if (ch && !seen.has(ch.id) && !ch._sep) { seen.add(ch.id); out.push(ch); } };
    favList('live').forEach((f) => add(live.byId.get(f.id)));
    S.recents.forEach((id) => add(live.byId.get(id)));
    return out.slice(0, 16);
  }
  if (r.live === 'noaddons') return noProvider() ? [] : [{ note: true }];   // (without a provider: a line above, buildLines)
  return r.items || [];
}
// Browse your library: the doors to the Movies and Series shelves (home-v2 4.4)
export function doors() {
  const p = R.pageNow(), key = TM.hasKey();
  const gs = [...new Set((p?.rows || []).filter((r) => r.kind === 'genre' && r.genre && r.genre !== 'Anime').map((r) => r.genre))].slice(0, 3);
  return [
    { label: 'Popular films', kind: 'movie', shelf: 'popular' }, { label: 'Popular series', kind: 'series', shelf: 'popular' },
    ...(key ? [{ label: 'Top rated films', kind: 'movie', shelf: 'top' }] : []),
    ...gs.map((g) => ({ label: SH.Plural(g), kind: 'movie', shelf: `g:${g}` })),
    { label: 'Anime', kind: 'series', shelf: 'anime' }, ...(key ? [{ label: 'In Icelandic', kind: 'movie', shelf: 'iceland' }] : []),
    { label: 'New this year', kind: 'movie', shelf: 'new' },
  ];
}
export function liveReason(r, items) {
  if (r.live === 'yourshows') return `Where you are, and what is new · ${items.length} show${items.length === 1 ? '' : 's'}`;
  if (r.live === 'nba') {
    const gs = items, n = gs.length, lv = gs.filter((g) => g.state === 'in' || heldLive(g)).length, fin = gs.filter((g) => g.state === 'post').length, pre = gs.filter((g) => g.state === 'pre');
    if (!lv && !fin && pre.length) { const t0 = Math.min(...pre.map((g) => g.date)), first = pre.filter((g) => g.date === t0).length; return `${n} game${n > 1 ? 's' : ''} · ${first} at ${hm(t0)} · ${n - first} later · none started`; }
    return [`${n} game${n > 1 ? 's' : ''}`, lv ? `${lv} live` : '', fin ? `${fin} final` : '', pre.length ? `${pre.length} later` : ''].filter(Boolean).join(' · ');
  }
  if (r.live === 'saved') return `${items.length} title${items.length === 1 ? '' : 's'} you have not started`;
  if (r.live === 'library') return 'OK opens the shelf';
  if (r.live === 'channels') return 'Saved and recent';
  if (r.live === 'noaddons') return noProvider() ? WORDS.home[1] : 'Add a Stremio add-on for films and series';
  return r.reason || '';
}
export const NAMES = { yourshows: 'Continue watching', nba: 'Tonight in the NBA', saved: 'Saved', library: 'Browse your library', channels: 'Channels', get noaddons() { return noProvider() ? 'Get set up' : 'Films and series'; } };
// The rows on the page now: the engine's, the live ones that have something; an empty row is absent
export function shownRows(page) {
  const p = page?.rows || [];
  return p.map((r) => {
    const items = rowItems(r);
    if (!items.length) return null;
    return { ...r, name: r.live ? NAMES[r.live] : r.name, reason: r.live ? liveReason(r, items) : r.reason, list: items, more: r.see && r.type === 'poster' };
  }).filter(Boolean);
}

// The lineup's slow parts (what is new in his shows, the film for tonight), kept for the next start
export async function loadLineData(done) {
  if (!S.acc) return;
  const acc = S.acc.id, day = R.dayNo();
  const saved = store.get(scoped('hfLine'), null);
  if (saved && saved.day === day && lineData.day !== day) { lineData = { ...lineData, ...saved, hist: lineData.hist ?? saved.hist }; }
  const hist = await R.hasHistory();
  if (S.acc?.id !== acc) return;
  lineData.hist = hist;
  const [shows, film, cold] = await Promise.all([R.followed().catch(() => []), hist ? R.filmTonight().catch(() => null) : null, hist ? null : R.coldPick().catch(() => null)]);
  if (S.acc?.id !== acc) return;
  const slimF = (f) => ({ imdb: f.imdb, name: f.name, at: f.at, next: f.next, count: f.count, fresh: f.fresh, meta: f.meta && { name: f.meta.name, logo: f.meta.logo, background: f.meta.background, poster: f.meta.poster, runtime: f.meta.runtime, year: f.meta.year, description: f.meta.description, genres: f.meta.genres } });
  lineData = { day, shows: shows.map(slimF), film, cold, hist };
  store.set(scoped('hfLine'), lineData);
  done?.();
}
