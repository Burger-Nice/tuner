// What every film and series is like, worked out by Rapt itself once a week (scripts/moods/, design/ui-v1/browse/SPEC.md
// "How Rapt knows a mood"): the titles of each mood, how much of each mood a title has, and the titles most like it. One
// file from the ratings release, kept on the device; until it's here the moods fall back to the lists that came with the app.
import { store } from './state.js';

// (beside the ratings file, wherever that is: the tests point it at the fake provider)
const fileUrl = () => store.get('ratingsUrl', 'https://github.com/Burger-Nice/tuner/releases/download/ratings/ratings.json').replace('ratings.json', 'titles.json');
const WEEK = 7 * 86400e3;
let data = null, asking = null, failed = 0;

const bytes = (b64) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
// { genres, movie: { t: [[IMDb number, name, year, rating x10, genres]], keys, feel, k, near, moods }, series }: near and feel
// are one line of numbers per title, packed (k neighbours of two bytes, 65535 = none; one byte per mood)
function read(d) {
  if (d?.v !== 1 || !d.movie?.t || !d.series?.t) return null;
  const out = { genres: d.genres, at: d.fetched || 0 };
  for (const kind of ['movie', 'series']) {
    const x = d[kind], n = bytes(x.near), near = new Uint16Array(n.length >> 1);
    for (let i = 0; i < near.length; i++) near[i] = n[2 * i] | (n[2 * i + 1] << 8);
    if (near.length !== x.t.length * x.k) return null;
    out[kind] = { t: x.t, keys: x.keys, feel: bytes(x.feel), k: x.k, near, moods: x.moods, at: new Map(x.t.map((r, i) => [r[0], i])) };
  }
  return out;
}
async function download() {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 180000);
  try {
    const r = await fetch(fileUrl(), { cache: 'no-store', signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const got = { ...(await r.json()), fetched: Date.now() }, x = read(got);
    if (!x) throw new Error('not the file');
    data = x;
    window.Core.cache.set('titles', got);
  } catch { failed = Date.now(); } finally { clearTimeout(timer); }
  return data;
}
// The file: the kept one at once, a new one behind it once a week. ms: how long to wait for the very first download.
export async function load(ms = 0) {
  if (!data && !asking) {
    asking = (async () => { try { data = read(await window.Core.cache.get('titles')); } catch { /* none kept */ } })();
    await asking; asking = null;
  } else if (!data && asking) await asking;
  if ((!data || Date.now() - data.at > WEEK) && !asking && Date.now() - failed > 600e3) asking = download().finally(() => { asking = null; });
  if (!data && ms && asking) await Promise.race([asking, new Promise((r) => setTimeout(r, ms))]);
  return data;
}

const num = (imdb) => +String(imdb || '').replace(/^tt/, '').split(':')[0] || 0;
// A title of the file as the app's item, without its picture yet (moods.js fillIn asks Cinemeta)
export function item(kind, [n, name, year, r10, gs], genres, more = {}) {
  const id = `tt${String(n).padStart(7, '0')}`;
  return { kind, id, imdb: id, tmdb: 0, name, year, poster: '', background: '', logo: '', genres: gs.map((g) => genres[g]), rating: r10 / 10, overview: '', country: '', lang: '', runtime: 0, director: [], cast: [], anime: false, src: 'mood', ...more };
}
// The titles most like this one, the closest first ([] when it isn't in the file, or there is no file)
export async function like(kind, imdb, ms = 0) {
  const d = await load(ms), x = d?.[kind], i = x?.at.get(num(imdb));
  if (i == null) return [];
  return [...x.near.subarray(i * x.k, (i + 1) * x.k)].filter((j) => x.t[j]).map((j) => item(kind, x.t[j], d.genres, { src: 'alike' }));
}
// How much of each mood a title has, 0 to 1 ({} when unknown): { laugh: 0.9, edge: 0.1, … }
export async function feel(kind, imdb) {
  const x = (await load())?.[kind], i = x?.at.get(num(imdb));
  return i == null ? {} : Object.fromEntries(x.keys.map((k, j) => [k, x.feel[i * x.keys.length + j] / 255]));
}
// Two lists of the same thing, the titles both have first (by how high each stands in both): what Rapt finds alike and
// what TMDB's viewers went on to like
export function blend(a, b, same) {
  const l = a.map((it, i) => ({ it, s: 1 / (8 + i) }));
  b.forEach((it, i) => { const h = l.find((x) => same(x.it, it)); if (h) { h.s += 1 / (8 + i); if (!h.it.poster) h.it = { ...it, imdb: h.it.imdb || it.imdb }; } else l.push({ it, s: 0.9 / (8 + i) }); });
  return l.sort((x, y) => y.s - x.s).map((x) => x.it);
}
