// Session state shared by every screen, plus a tiny event bus.
// Storage keys are the same as the previous app's, so accounts, favourites and Continue watching carry over.
import { keyOf } from './util.js';

const { store, settings, saveSettings } = window.Core;
export { store, settings, saveSettings };

const subs = new Map();
export const on = (ev, f) => { if (!subs.has(ev)) subs.set(ev, new Set()); subs.get(ev).add(f); return () => subs.get(ev).delete(f); };
export const emit = (ev, data) => subs.get(ev)?.forEach((f) => { try { f(data); } catch (e) { console.error(e); } });

export const S = {
  accounts: store.get('accounts', []),
  acc: null, src: null, info: null, epoch: 0,
  favs: {}, favOrder: [], progress: {}, recents: [],
};
// airglow accounts (design/ui-v1/accounts-v1/SPEC.md 4.2a): when signed in, the per-person stores live under the
// account (u:<accountId>:key) and follow it across providers and devices; the per-provider ones stay a:<acc.id>:key.
// Without a provider (noprov.js) they are x:key.
export const PERSON = new Set(['addons', 'stremio', 'picks', 'hiddenRows', 'rowsOff', 'finishes', 'playsFrom', 'notInterested', 'rowStats', 'imdb', 'skipShows', 'plays', 'homePage']);
S.user = store.get('acct', null)?.id || null;
export const scoped = (k) => (S.user && PERSON.has(k) ? `u:${S.user}:${k}` : S.acc && S.acc.type !== 'none' ? `a:${S.acc.id}:${k}` : `x:${k}`);

export function startSession(acc, src, info) {
  S.epoch++;
  S.acc = acc; S.src = src; S.info = info;
  S.favs = store.get(scoped('favs'), {});
  S.favOrder = store.get(scoped('favOrder'), []);
  S.progress = store.get(scoped('progress'), {});
  S.recents = store.get(scoped('recents'), []);
  tidyNames();
  emit('session');
}
// Names saved before 9 Dec can carry a second name in another script ("The Batman باتمان", titles.js latinName):
// the Latin-script name, in memory (the next save keeps it)
function tidyNames() {
  const fix = globalThis.Titles?.latinName;
  if (!fix) return;
  for (const p of Object.values(S.progress || {})) {
    const it = p?.item;
    if (!it || it.kind === 'rp') continue;
    if (it._title) it._title = fix(it._title);
    if (it.seriesName) it.seriesName = fix(it.seriesName);
    if (it.kind === 'movie' && it.name && !it._title) it.name = fix(it.name);
    if (it.copy?.title) it.copy.title = fix(it.copy.title);
  }
  for (const f of Object.values(S.favs || {})) {
    if (!f || (f.kind !== 'movie' && f.kind !== 'series')) continue;
    if (f._title) f._title = fix(f._title);
    if (f.addon && f.name) f.name = fix(f.name);   // (a provider title's own name stays: it is what the provider calls it)
  }
}
export function endSession() { S.epoch++; S.acc = S.src = S.info = null; emit('session'); }

// ---------- favourites (Saved) ----------
export const isFav = (it) => !!S.favs[keyOf(it)];
export function toggleFav(it, on) {
  const k = keyOf(it);
  const want = on ?? !S.favs[k];
  if (want) { const { _s, ...snap } = it; S.favs[k] = snap; if (!S.favOrder.includes(k)) S.favOrder.push(k); }
  else { delete S.favs[k]; S.favOrder = S.favOrder.filter((x) => x !== k); }
  store.set(scoped('favs'), S.favs);
  store.set(scoped('favOrder'), S.favOrder);
  emit('favs');
  return want;
}
// Favourites in the order set on Saved > Channels (older favourites without an order come last).
export function favList(kind) {
  const all = Object.entries(S.favs).filter(([, f]) => f.kind === kind);
  const pos = (k) => { const i = S.favOrder.indexOf(k); return i < 0 ? 1e9 : i; };
  return all.sort((a, b) => pos(a[0]) - pos(b[0])).map(([, f]) => f);
}
export function setFavOrder(keys) { S.favOrder = keys; store.set(scoped('favOrder'), keys); emit('favs'); }

// ---------- watching progress ----------
let lastSave = 0;
export function recordProgress(it, t, d, force) {
  if (!it || !d || !isFinite(d) || t == null) return;
  const now = Date.now();
  const { _s, ...snap } = it;
  S.progress[keyOf(it)] = { t, d, at: now, item: snap };
  emit('play-pos', { it: snap, t, d });   // (Home's play log: rows.js)
  if (!force && now - lastSave < 5000) return;
  lastSave = now;
  const keys = Object.keys(S.progress);
  if (keys.length > 400) keys.sort((a, b) => S.progress[a].at - S.progress[b].at).slice(0, keys.length - 400).forEach((k) => delete S.progress[k]);
  store.set(scoped('progress'), S.progress);
  emit('progress');
}
export const progressOf = (it) => S.progress[keyOf(it)];
export const inProgress = (p) => p && p.t > 30 && p.t < p.d * 0.94;
// opened and left within half a minute (Up next moved on by itself, say): not watched, so it is still the next one
export const justOpened = (p) => !!p && !p.done && p.t <= 30 && p.t < p.d * 0.94;
export function markWatched(it) {
  S.progress[keyOf(it)] = { t: 1, d: 1, at: Date.now(), item: it, done: true };
  store.set(scoped('progress'), S.progress);
  emit('watched-item', it);
  emit('progress');
}
// Continue watching: part-way titles, newest first, one entry per series.
export function continueRows() {
  const rows = Object.values(S.progress).filter(inProgress).sort((a, b) => b.at - a.at);
  const seen = new Set(), out = [];
  for (const p of rows) {
    if (p.item.kind === 'episode') { if (seen.has(p.item.seriesId)) continue; seen.add(p.item.seriesId); }
    out.push(p);
  }
  return out;
}

export function addRecent(ch) {
  S.recents = [ch.id, ...S.recents.filter((id) => id !== ch.id)].slice(0, 50);
  store.set(scoped('recents'), S.recents);
  store.set(scoped('lastLive'), ch.id);
}
