// A title's trailer (design/ui-v1/trailers/SPEC.md), one rule for the three apps: which video it is, and opening it in
// YouTube. TMDB's list first (with the owner's key: it says what is a trailer, in which language, and of which season),
// then Cinemeta's and the add-ons', then the provider's own.
import * as TM from './tmdb.js';
import * as AD from './addons.js';
import { toast } from './ui.js';
import { on } from './state.js';
import { videoUrl, searchFor, openYoutube } from './youtube.js';

const isId = (id) => /^[\w-]{11}$/.test(id);
// a provider sends the id alone or a whole link
export const idIn = (s) => { const v = String(s || '').trim(); return isId(v) ? v : v.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts)\/)([\w-]{11})(?![\w-])/)?.[1] || ''; };

// ---------- which one ----------
// What TMDB files under Trailer without being the film's own trailer
const ODD = /\bspot\b|\bclip\b|featurette|behind the|announce|re-?release|anniversary|remaster|\bimax\b|sing.?along|sign language|\basl\b|audio descri|described|recap|tickets|reaction|red band/i;
// "Season 5 Official Trailer", "S2 Trailer": it can give away what came before it. 0: the show's own, or its first season's
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export function seasonIn(name) {
  const m = String(name || '').match(/\b(?:(?:season|series)\s*|s)0?(\d{1,2})\b|\b(?:season|series)\s+(two|three|four|five|six|seven|eight|nine|ten)\b/i), n = m ? +m[1] || WORDS.indexOf(String(m[2] || '').toLowerCase()) : 0;
  return n > 1 ? n : /\bfinal season\b/i.test(name || '') ? 99 : 0;
}
// TMDB's videos -> the ones worth opening, the best first: { id, season }. English first (the owner's rule), then the
// title's own language; a trailer before a teaser, the main one before a later one (the later, the more it gives away).
export function rankVideos(list, lang = 'en', series = true) {
  const later = (v) => (series ? seasonIn(v.name) : 0);   // ("Series 7: The Contenders" is a film)
  const tongue = (v) => (v.iso_639_1 === 'en' ? 0 : v.iso_639_1 === lang ? 1 : !v.iso_639_1 || v.iso_639_1 === 'xx' ? 2 : 9);
  const key = (v) => [Math.min(later(v), 1), tongue(v), v.type === 'Trailer' ? 0 : 1, ODD.test(v.name || '') ? 1 : 0, v.official ? 0 : 1, +v.size >= 720 ? 0 : 1, Date.parse(v.published_at) || 0];
  return (list || []).filter((v) => v?.site === 'YouTube' && isId(v.key) && (v.type === 'Trailer' || v.type === 'Teaser') && tongue(v) < 9)
    .map((v) => ({ v, k: key(v) })).sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return a.k[i] - b.k[i]; return 0; })
    .map(({ v }) => ({ id: v.key, season: later(v) }));
}
const once = (l) => l.filter((x, i) => l.findIndex((y) => y.id === x.id) === i);
// Later seasons' go last, whoever named them
const inOrder = (l) => { const o = once(l); return [...o.filter((x) => !x.season), ...o.filter((x) => x.season)]; };

// ---------- finding them ----------
const LANGS = 'en,null,xx,is,da,sv,no,fi,de,fr,es,it,pt,nl,pl,ru,tr,ja,ko,zh,hi';   // (without this TMDB sends the English ones alone; rankVideos keeps English and the title's own)
async function fromTmdb(kind, { imdb, tmdb }) {
  if (!TM.hasKey()) return [];
  const id = +tmdb || (imdb && (await TM.findByImdb(imdb))?.tmdb);
  if (!id) return [];
  const series = kind === 'series';
  const d = await TM.get(`/${series ? 'tv' : 'movie'}/${id}`, { append_to_response: series ? 'videos,season/1/videos' : 'videos', include_video_language: LANGS, language: 'en-US' }, { ttl: 7 * 864e5 });
  return rankVideos([...(d?.videos?.results || []), ...(d?.['season/1/videos']?.results || [])], d?.original_language, series);
}
const fromCinemeta = async (kind, { imdb }) => (imdb ? ((await AD.meta(kind, imdb))?.trailers || []).filter((x) => isId(x.ytId)).map((x) => ({ id: x.ytId, season: kind === 'series' ? seasonIn(x.title) : 0 })) : []);

const found = new Map();   // title -> { tmdb, cinemeta, asking, at }, the last 60
// What is known right now, the best first; the rest is asked for once and then changed() is called.
// ids: { imdb, tmdb }; more: { provider (its youtube_trailer), addons (titlecopies' trailers()) }
export function trailersOf(kind, { imdb = '', tmdb = 0 } = {}, more = {}, changed) {
  const type = kind === 'series' ? 'series' : 'movie', ids = { imdb: /^tt\d+$/.test(imdb) ? imdb : '', tmdb: +tmdb || 0 }, k = `${type}:${ids.imdb || ids.tmdb}`;
  let rec = found.get(k);
  if ((ids.imdb || ids.tmdb) && (!rec || (rec.failed && Date.now() - rec.at > 60e3))) {
    rec = { tmdb: [], cinemeta: [], failed: false, at: Date.now() };
    found.delete(k); found.set(k, rec);
    while (found.size > 60) found.delete(found.keys().next().value);
    const ask = (from, p) => p.then((l) => { rec[from] = l; if (l.length) changed?.(); }, () => { rec.failed = true; });   // (no answer: asked again a minute later)
    rec.asking = Promise.all([ask('tmdb', fromTmdb(type, ids)), ask('cinemeta', fromCinemeta(type, ids))]);
  }
  const theirs = [...(more.addons || []).map((x) => x.ytId).filter(isId), idIn(more.provider)].filter(Boolean).map((id) => ({ id, season: 0 }));
  const list = inOrder([...(rec?.tmdb || []), ...(rec?.cinemeta || []), ...theirs]);
  list.asking = rec?.asking || null;
  return list;
}
// A title page's: t the title, tc its copies (titlecopies.js), info its details. A guess at which film it is isn't enough
// for a trailer: while add-ons aren't sure, only the provider's own counts.
export function titleTrailers(t, { tc = null, info = null, imdb = '' } = {}, changed) {
  const sure = tc?.match?.level !== 'unsure';
  const id = (sure && tc?.match?.id) || imdb || info?.imdb || (/^tt\d+$/.test(String(t.id)) ? String(t.id) : '');
  return trailersOf(t.kind, sure || !tc?.match ? { imdb: id, tmdb: info?.tmdb || t.tmdb } : {}, { provider: info?.trailer, addons: sure && tc?.active ? tc.trailers() : [] }, changed);
}
export const forget = () => found.clear();   // (the tests)
// The button's word: only a later season's is known, and it says so
export const trailerLabel = (list) => { const s = list[0]?.season; return !s ? 'Trailer' : s === 99 ? 'Final season trailer' : `Season ${s} trailer`; };

// ---------- opening it ----------
// Is the video still up? For one that was taken down or made private YouTube sends its small grey picture (120 wide, not
// 320). Anything else, no answer included, counts as up.
const isUp = (id) => new Promise((ok) => {
  const im = new Image(), t = setTimeout(() => ok(true), 1500);
  im.onload = () => { clearTimeout(t); ok(im.naturalWidth !== 120); };
  im.onerror = () => { clearTimeout(t); ok(true); };
  im.referrerPolicy = 'no-referrer';
  im.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
});
let busy = false, last = 0, run = 0;
// Play pressed while a trailer is still opening: his last press wins. The pages call it from Play; a copy or an episode picked
// anywhere else tells it by 'vod-play'.
export function cancelTrailer() {
  if (!busy) return;
  run++; busy = false; toast('', 0);
}
on('vod-play', cancelTrailer);
// get(): the title's list as it is now; here(): is he still on its page
export async function openTrailer({ name, year, kind, get, here = () => true }) {
  if (busy || Date.now() - last < 800) return;   // (a double-click is one press)
  const mine = ++run, off = () => mine !== run;   // (off: Play was pressed since)
  busy = true;
  toast('Opening YouTube…', 6000);
  try {
    const asking = get().asking;
    if (asking) await Promise.race([asking, new Promise((r) => setTimeout(r, 2000))]);   // (pressed at once: TMDB's better answer may be on its way)
    const all = get(), season = all[0]?.season || 0;
    const list = all.filter((x) => (x.season || 0) === season).slice(0, 4);   // (never a later season's behind a button that doesn't say so)
    const up = await Promise.all(list.map((x) => isUp(x.id)));
    if (off()) return;
    if (!here()) { toast('', 0); return; }
    const x = list.find((_, i) => up[i]);
    if (x) { if (await openYoutube(videoUrl(x.id), 'Trailers')) toast('Opening YouTube…', 1500); return; }
    toast('The trailer was taken down. Searching YouTube…', 3500);
    await new Promise((r) => setTimeout(r, 1200));   // (time to read it)
    if (!off() && here()) await openYoutube(searchFor([name, kind !== 'series' ? year : !season ? 'series' : season === 99 ? 'final season' : `season ${season}`, 'official trailer'].filter(Boolean).join(' ')), 'Trailers');
  } finally { if (!off()) { busy = false; last = Date.now(); } }
}
