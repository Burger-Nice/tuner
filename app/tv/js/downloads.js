// Links that only start a download at the debrid service (design/ui-v1/copies/RANKING.md 2.2): the add-on answers with a
// short "downloading" clip until the service has the file. Kept here:
// - the copies that turned out to be the clip, for 15 minutes (then they may be ready: they are tried again);
// - the titles he is waiting for: Saved's Downloading list on the three apps. On this device only. It holds the title and
//   the copy's identity, never a link. A title leaves the list once it has played, or after two weeks.
import { S, store, scoped, emit, progressOf } from './state.js';
import * as AD from './addons.js';

const CLIP_MS = 15 * 60e3, KEEP_MS = 14 * 864e5;
const clips = new Map();   // copy key -> when it was the clip
export const markClip = (key) => { if (key) clips.set(key, Date.now()); };
export const isClip = (key) => Date.now() - (clips.get(key) || 0) < CLIP_MS;
// a copy that would only start (or wait for) a download: its name says so, or it just was the clip
export const downloads = (c) => !!c?.claim?.notReady || isClip(c?.key);

const KEY = () => scoped('downloading');
const read = () => { const v = S.acc ? store.get(KEY(), []) : []; return Array.isArray(v) ? v : []; };
const write = (l) => { store.set(KEY(), l.slice(0, 50)); emit('downloading'); };
const same = (r, id) => r.id === id;
// The list, newest first: without the ones that have played since (the clip never saves progress)
export function waitingFor() {
  return read().filter((r) => { const p = progressOf({ kind: r.ep ? 'episode' : 'movie', id: r.id }); return Date.now() - r.at < KEEP_MS && !(p && p.at > r.at); });
}
export const isWaiting = (id) => !!id && waitingFor().some((r) => same(r, id));
// rec: { id (the film's or the episode's IMDb id), kind, imdb (the title's), name, poster, year, ep, key, named, source }
export function add(rec) { if (S.acc && rec?.id) write([{ ...rec, at: Date.now() }, ...waitingFor().filter((r) => !same(r, rec.id))]); }
export function remove(id) { write(waitingFor().filter((r) => !same(r, id))); }
// a record as the title pages open it (shelves.js's item shape)
export const itemOf = (r) => ({ kind: r.kind, id: r.imdb, imdb: r.imdb, tmdb: 0, name: r.name, year: +r.year || 0, poster: r.poster || '', background: '', logo: '', genres: [], rating: 0, overview: '', country: '', lang: '', runtime: 0, director: [], cast: [], anime: false, src: 'saved' });

// Is it there yet? Asks the add-ons for the title's list again (at most once a minute each). No link is opened, so
// nothing is started. 'ready': a copy that plays now. 'waiting': still marked as a download. '': the add-on's names don't
// say, so only opening it tells.
const state = new Map();   // id -> { at, v }
export const stateOf = (id) => state.get(id)?.v || '';
export async function check() {
  for (const r of waitingFor().slice(0, 10)) {
    if (Date.now() - (state.get(r.id)?.at || 0) < 60e3) continue;
    state.set(r.id, { at: Date.now(), v: stateOf(r.id) });
    const type = r.ep ? 'series' : 'movie';
    AD.forgetDownloads(type, r.id);
    const q = AD.askStreams(type, r.id);
    await q.done;
    const cs = AD.copiesOf(q), mine = cs.find((c) => c.key === r.key);
    const ready = cs.some((c) => !downloads(c) && (r.named || c.key !== r.key));
    state.set(r.id, { at: Date.now(), v: ready ? 'ready' : mine?.claim.notReady ? 'waiting' : '' });
    emit('downloading');
  }
}
const ago = (t) => { const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };
export function lineOf(r) {
  const s = stateOf(r.id);
  return [r.ep ? `S${r.ep.season} · E${r.ep.ep}` : '', s === 'ready' ? 'Ready to play' : s === 'waiting' ? 'Still downloading' : 'Open it to see if it\'s ready', `started ${ago(r.at)}`].filter(Boolean).join(' · ');
}
