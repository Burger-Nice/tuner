// Finding something to watch in Movies and Series (design/ui-v1/browse/SPEC.md), shared by the TV, Windows and iPhone:
// the filter (several genres, genres left out, all or any of them, new to me …), the list it makes, how many titles
// that is, the quick picks and Surprise me. Each app draws its own sheet; what a press means is decided here.
// With a TMDB key the whole filter is TMDB's (discover), so a count is the real count and nothing is thrown away on
// the TV. Without one, and on lists TMDB doesn't have (an add-on's, Saved, History), it goes over what has loaded.
import { S, store, scoped } from './state.js';
import { esc } from './util.js';
import { videoMask } from './catchup.js';
import * as TM from './tmdb.js';
import * as SH from './shelves.js';
import * as R from './rows.js';

// ---------- the choices ----------
// Series: TMDB files Action with Adventure and Sci-Fi with Fantasy, so each pair is one choice there.
export const GENRES = {
  movie: ['Action', 'Adventure', 'Animation', 'Anime', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Music', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War', 'Western'],
  series: ['Action', 'Animation', 'Anime', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Mystery', 'Reality', 'Sci-Fi', 'Soap', 'Talk shows', 'War', 'Western'],
};
const LONG = { series: { Action: 'Action & Adventure', 'Sci-Fi': 'Sci-Fi & Fantasy' } };
export const genreLabel = (kind, g) => LONG[kind]?.[g] || g;
const TV_ONLY = { Reality: 10764, Soap: 10766, 'Talk shows': 10767 };
const TWIN = { Adventure: 'Action', Fantasy: 'Sci-Fi' };   // (series)
const OTHER = { 'Reality-TV': 'Reality', 'Talk-Show': 'Talk shows', Talk: 'Talk shows' };   // (Cinemeta's names)
const canon = (kind, g) => { const c = OTHER[g] || SH.canon(g); return kind === 'series' ? TWIN[c] || c : c; };
// Is a title's genre (by any source's name) the choice g?
export const isGenre = (kind, name, g) => canon(kind, name) === g;
const gid = (kind, g) => (kind === 'series' && TV_ONLY[g]) || TM.genreId(kind, g);

export const DECADES = [['2020s', 2020, 2099], ['2010s', 2010, 2019], ['2000s', 2000, 2009], ['1990s', 1990, 1999], ['Older', 0, 1989]];
// (a floor of 40 minutes keeps shorts out of the films)
export const RUNTIMES = { movie: [['short', 'Under 1h 30m', 40, 90], ['mid', 'Under 2 hours', 40, 120], ['long', 'Over 2 hours', 121, 999]], series: [['short', 'Under 30 min', 1, 29], ['mid', '30 to 50 min', 30, 50], ['long', 'Over 50 min', 51, 999]] };
export const LANGS = [['en', 'English', 'United States|United Kingdom|Canada|Australia|Ireland|New Zealand'], ['is', 'Icelandic', 'Iceland'], ['ja', 'Japanese', 'Japan'], ['ko', 'Korean', 'Korea'], ['fr', 'French', 'France'], ['es', 'Spanish', 'Spain|Mexico|Argentina']];
export const RATINGS = [['6', '6+'], ['7', '7+'], ['8', '8+']];
// The sheet's sections after the genres: one choice each (a second press takes it off again)
export function sections(kind) {
  return [
    ['Decade', 'decade', DECADES.map(([l]) => [l, l])],
    ['Rating', 'rating', RATINGS],
    ['Length', 'runtime', RUNTIMES[kind].map(([k, l]) => [k, l])],
    ...(TM.hasKey() ? [['Streaming on', 'svc', TM.SERVICES.map((s) => [s.key, s.name])]] : []),
    ['Language', 'lang', LANGS.map(([k, l]) => [k, l])],
  ];
}

// ---------- the filter ----------
// { inc: genres wanted, exc: genres left out, moodExc: those of exc a mood put there (the next mood takes them off again),
//   always: those of exc that Clear all, a mood and Home's See all leave alone (put back when a wanted one goes),
//   any: any of inc instead of all, unseen, gem, decade, rating, runtime, svc, lang }
export const blank = () => ({ inc: [], exc: [], moodExc: [], always: [], any: false, unseen: false, gem: false, decade: '', rating: '', runtime: '', svc: '', lang: '' });
// Clear all: everything goes but what he always leaves out
export const cleared = (f) => ({ ...blank(), exc: [...f.always], always: [...f.always] });
export const clearable = (f) => !same(cleared(f), f);
// What was stored (or an older version's { genre, imdb }), with only choices that exist
export function clean(f, kind) {
  const o = blank(), v = f && typeof f === 'object' ? f : {};
  const gs = (l) => [...new Set((Array.isArray(l) ? l : []).map((g) => canon(kind, g)))].filter((g) => GENRES[kind].includes(g));
  o.inc = gs(v.inc || (v.genre ? [v.genre] : []));
  o.always = gs(v.always);
  o.exc = [...new Set([...gs(v.exc), ...o.always])].filter((g) => !o.inc.includes(g));
  o.any = !!v.any; o.unseen = !!v.unseen; o.gem = !!v.gem;
  const one = (k, val, list) => { if (list.some(([x]) => x === val)) o[k] = val; };
  one('decade', v.decade, DECADES); one('rating', v.rating || v.imdb, RATINGS); one('runtime', v.runtime, RUNTIMES[kind]); one('lang', v.lang, LANGS);
  one('svc', v.svc, TM.SERVICES.map((s) => [s.key]));
  o.moodExc = gs(v.moodExc).filter((g) => o.exc.includes(g));
  if (!TM.hasKey()) { o.svc = ''; o.gem = false; }
  return tidy(o);
}
// Anime isn't one of an "any" (see words), so all or any is a question from the second other genre on
export const several = (f) => f.inc.filter((g) => g !== 'Anime').length > 1;
const tidy = (f) => (f.any && !several(f) ? { ...f, any: false } : f);
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const count = (f) => f.inc.length + f.exc.length + ['unseen', 'gem', 'decade', 'rating', 'runtime', 'svc', 'lang'].filter((k) => f[k]).length;
export const stateOf = (f, g) => (f.inc.includes(g) ? 'in' : f.exc.includes(g) ? 'out' : '');
const drop = (f, g) => ({ ...f, inc: f.inc.filter((x) => x !== g), exc: f.exc.filter((x) => x !== g), moodExc: f.moodExc.filter((x) => x !== g) });
const noLonger = (f, g) => ({ ...drop(f, g), always: f.always.filter((x) => x !== g) });
// (one he always leaves out and wanted just now goes back to left out)
const off = (f, g) => (f.inc.includes(g) && f.always.includes(g) ? { ...drop(f, g), exc: [...f.exc, g] } : noLonger(f, g));
const leaveOut = (f, g) => { const n = drop(f, g); return { ...n, exc: [...n.exc, g], always: n.always.length && !n.always.includes(g) ? [...n.always, g] : n.always }; };
// A press on a genre in the sheet: yes, then no, then off again
export function cycle(f, g) {
  const s = stateOf(f, g);
  if (!s) { const n = drop(f, g); return tidy({ ...n, inc: [...n.inc, g] }); }
  return tidy(s === 'in' && g !== 'Talk shows' ? leaveOut(f, g) : off(f, g));   // (they're out until he picks them)
}
// Held (a right-click on Windows): left out at once, or off again when it was
export const hold = (f, g) => tidy(stateOf(f, g) === 'out' ? noLonger(f, g) : g === 'Talk shows' ? off(f, g) : leaveOut(f, g));
// "Always leave these out": on for all he leaves out himself, or off
const own = (f) => f.exc.filter((g) => !f.moodExc.includes(g));
export const isAlways = (f) => own(f).length > 0 && own(f).every((g) => f.always.includes(g));
// A press on a genre outside the sheet: on or off
export const toggle = (f, g) => { if (stateOf(f, g) === 'in') return tidy(off(f, g)); const n = drop(f, g); return tidy({ ...n, inc: [...n.inc, g] }); };
export const setOne = (f, k, v) => ({ ...f, [k]: typeof f[k] === 'boolean' ? !f[k] : f[k] === v ? '' : v });
// What is on, as small removable tags: [{ k, v, label, out, flip }] (flip: All of / Any of, a press changes it)
export function tags(f, kind) {
  const lab = (list, v) => list.find(([x]) => x === v)?.[1];
  return [
    several(f) && { k: 'any', label: f.any ? 'Any of' : 'All of', flip: true },
    ...f.inc.map((g) => ({ k: 'g', v: g, label: genreLabel(kind, g) })), ...f.exc.map((g) => ({ k: 'g', v: g, label: genreLabel(kind, g), out: true })),
    f.unseen && { k: 'unseen', label: 'New to me' }, f.gem && { k: 'gem', label: 'Hidden gems' },
    f.decade && { k: 'decade', label: f.decade === 'Older' ? 'Before 1990' : f.decade }, f.rating && { k: 'rating', label: `Rated ${f.rating}+` }, f.runtime && { k: 'runtime', label: lab(RUNTIMES[kind], f.runtime) },
    f.svc && { k: 'svc', label: TM.SERVICES.find((s) => s.key === f.svc)?.name }, f.lang && { k: 'lang', label: `In ${lab(LANGS, f.lang)}` },
  ].filter(Boolean);
}
export function without(f, k, v) {
  if (k === 'g') return tidy(off(f, v));
  if (k === 'any') return { ...f, any: !f.any };
  return { ...f, [k]: typeof f[k] === 'boolean' ? false : '' };
}
// "Comedy + Crime, no Horror, 2010s". Anime can't be one of an "any" (TMDB has it as a keyword): it's always needed.
export function words(f, kind) {
  const L = (g) => genreLabel(kind, g);
  const rest = f.any ? f.inc.filter((g) => g !== 'Anime') : f.inc;
  const inc = [...(f.any && f.inc.includes('Anime') ? ['Anime'] : []), ...(rest.length ? [rest.map(L).join(f.any ? ' or ' : ' + ')] : [])].join(' + ');
  return [inc, ...f.exc.map((g) => `no ${L(g)}`), ...tags(f, kind).filter((t) => t.k !== 'g' && !t.flip).map((t) => t.label)].filter(Boolean).join(', ');
}

// ---------- what he picked last, per kind ----------
const vkey = (kind) => scoped(`${kind}Shelf`);
const isFixed = (k) => ['popular', 'new', 'top'].includes(k);
export function loadView(kind) { return fixView(kind, store.get(vkey(kind), {})); }
export const saveView = (kind, v) => store.set(vkey(kind), v);
// A genre was a shelf of its own (and Home's See all still names one, 'g:Comedy'): it's Popular with that genre now
export function fixView(kind, v) {
  let shelf = v.shelf || 'popular', f = v.f || {};
  if (shelf.startsWith('g:')) {
    const g = shelf.slice(2); shelf = isFixed(v.order) ? v.order : 'popular';
    f = { ...f, inc: [...new Set([g, ...(f.inc || (f.genre ? [f.genre] : []))])], genre: '' };
  }
  if (!SH.shelves(kind).some((s) => s.key === shelf)) shelf = 'popular';
  f = clean(f, kind);
  // (these lists already say it)
  if (shelf === 'iceland') f = { ...f, lang: '' };
  if (shelf === 'anime') f = drop(f, 'Anime');
  return { shelf, order: v.order === 'az' ? 'az' : isFixed(shelf) ? shelf : v.order || 'popular', f };
}

// ---------- the list ----------
const today = () => new Date().toISOString().slice(0, 10);
// (New to me alone needs nothing from TMDB: it only leaves titles out)
const asks = (f) => count({ ...f, unseen: false }) > 0;
const base = (kind, shelf) => SH.shelves(kind).find((s) => s.key === shelf) || SH.shelves(kind)[0];
// TMDB's question for a list and a filter
function params(kind, src, order, f) {
  const series = kind === 'series', D = series ? 'first_air_date' : 'primary_release_date';
  const anime = src === 'anime' || f.inc.includes('Anime'), noAnime = !anime && f.exc.includes('Anime');
  const inc = f.inc.filter((g) => g !== 'Anime'), ids = [...new Set(inc.map((g) => gid(kind, g)).filter(Boolean))];
  const not = new Set(f.exc.filter((g) => g !== 'Anime').map((g) => gid(kind, g)).filter(Boolean));
  const p = { sort_by: 'popularity.desc' };
  // (nothing is left out behind his back, but for this, which the sheet says: daily talk shows and the news top every
  // popular list of series)
  if (series && !anime && !inc.includes('Talk shows')) { not.add(TV_ONLY['Talk shows']); not.add(10763); }
  ids.forEach((x) => not.delete(x));
  if (anime) { p.with_keywords = TM.ANIME_KW; p.with_original_language = 'ja'; not.delete(16); }
  if (noAnime) p.without_keywords = TM.ANIME_KW;
  if (ids.length) p.with_genres = f.any && ids.length > 1 ? ids.join('|') : ids.join(',');
  if (not.size) p.without_genres = [...not].join(',');
  const lang = src === 'iceland' ? 'is' : f.lang;
  if (lang) p.with_original_language = lang;
  if (lang === 'is') p.language = 'is-IS';
  let votes = lang === 'is' ? 5 : 50, since = '', until = '';
  if (order === 'top') { p.sort_by = 'vote_average.desc'; votes = lang === 'is' ? 30 : series ? 150 : 300; }
  if (order === 'new') { p.sort_by = `${D}.desc`; votes = lang === 'is' ? 1 : 20; until = today(); }
  if (src === 'anime' && order === 'popular' && series) p.sort_by = 'vote_average.desc';
  if (f.rating) { p['vote_average.gte'] = f.rating; votes = Math.max(votes, lang === 'is' ? 10 : 100); }
  if (f.gem) { p['vote_average.gte'] = Math.max(7.2, +f.rating || 0); p['vote_count.lte'] = series ? 600 : 1500; votes = lang === 'is' ? 10 : 100; }
  p['vote_count.gte'] = votes;
  if (f.decade) { const d = DECADES.find(([l]) => l === f.decade); if (d[1]) since = `${d[1]}-01-01`; const end = `${d[2]}-12-31`; until = until && until < end ? until : end; }
  if (since) p[`${D}.gte`] = since;
  if (until) p[`${D}.lte`] = until;
  if (f.runtime) { const r = RUNTIMES[kind].find(([k]) => k === f.runtime); p['with_runtime.gte'] = r[2]; if (r[3] < 999) p['with_runtime.lte'] = r[3]; }
  if (f.svc) { p.with_watch_providers = TM.SERVICES.find((s) => s.key === f.svc).id; p.watch_region = 'US'; p.with_watch_monetization_types = 'flatrate'; }
  return p;
}
const TMDB_SRC = ['popular', 'new', 'top', 'anime', 'iceland'];
const orderOf = (v) => (isFixed(v.shelf) ? v.shelf : v.order === 'az' ? 'popular' : v.order);
// The view's list, as a Pager. Popular and New without a filter stay Cinemeta's.
export function open(kind, v) {
  const s = base(kind, v.shelf), order = orderOf(v);
  if (TM.hasKey() && TMDB_SRC.includes(s.src) && (asks(v.f) || !['popular', 'new'].includes(s.src))) return new SH.Pager({ ...s, src: 'mix', params: params(kind, s.src, order, v.f) });
  // no key: a wanted genre's own Cinemeta catalog is where its titles are
  const g = v.f.inc.find((x) => SH.GENRES[kind].includes(x));
  if (s.src === 'popular' && g && (!v.f.any || v.f.inc.length === 1)) return new SH.Pager(SH.genreShelf(kind, g));
  return new SH.Pager(s);
}
// Is part of the filter worked out here, over what has loaded?
export const local = (pager, f) => (pager.shelf.src === 'mix' ? f.unseen : count(f) > 0);

// ---------- what he has seen ----------
let seenSet = null;
export async function loadSeen() { await R.loadPlays().catch(() => {}); seenSet = null; }
// A film he watched most of, a series he has started
function seen() {
  if (seenSet && seenSet.p === S.progress && seenSet.at > Date.now() - 5000) return seenSet.s;
  const s = new Set();
  const add = (id, name, year, kind, done) => { if (kind === 'series' || done >= 0.7) { if (id) s.add(id); if (name) s.add(SH.dkey({ kind, name, year })); } };
  for (const p of R.playsNow() || []) add(p.imdb, p.name, p.year, p.type === 'series' ? 'series' : 'movie', p.completion);
  for (const p of Object.values(S.progress || {})) { const x = R.idOf(p.item); if (x) add(x.imdb, x.name, x.year, x.type === 'series' ? 'series' : 'movie', p.done ? 1 : p.d ? p.t / p.d : 0); }
  seenSet = { s, p: S.progress, at: Date.now() };
  return s;
}
export const isSeen = (it) => { const s = seen(); return s.has(it.imdb || it.id) || s.has(SH.dkey(it)); };

// ---------- the filter over loaded titles ----------
export function passes(it, f, kind, mix) {
  if (f.unseen && isSeen(it)) return false;
  if (mix) return true;   // (TMDB answered the rest)
  const gs = new Set((it.genres || []).map((g) => canon(kind, g)));
  if (it.anime === true || SH.animeByMeta(it)) gs.add('Anime');
  if (f.any && f.inc.length > 1) {
    const rest = f.inc.filter((g) => g !== 'Anime');
    if (f.inc.includes('Anime') && !gs.has('Anime')) return false;
    if (rest.length && !rest.some((g) => gs.has(g))) return false;
  } else if (!f.inc.every((g) => gs.has(g))) return false;
  if (f.exc.some((g) => gs.has(g) && !(g === 'Animation' && f.inc.includes('Anime')))) return false;   // (anime is animation: wanting it wins, as in params)
  if (f.decade) { const d = DECADES.find(([l]) => l === f.decade); if (!(it.year >= d[1] && it.year <= d[2]) || !it.year) return false; }
  if (f.rating && !(it.rating >= +f.rating)) return false;
  if (f.runtime) { const r = RUNTIMES[kind].find(([k]) => k === f.runtime), m = it.runtime || it._d?.runtime || 0; if (!(m && m >= r[2] && m <= r[3])) return false; }
  if (f.lang) { const l = LANGS.find(([k]) => k === f.lang); if (!(it.lang === l[0] || (!it.lang && new RegExp(`^(${l[2]})`).test(SH.firstCountry(it.country))))) return false; }
  return true;
}
export const visible = (pager, f, kind) => (local(pager, f) ? pager.items.filter((it) => passes(it, f, kind, pager.shelf.src === 'mix')) : pager.items);
// Reads pages until there are `need` titles to show (a filter worked out here can leave a page empty)
export async function fill(pager, f, kind, need = 1) {
  const had = visible(pager, f, kind).length;
  for (let i = 0; i < 10 && !pager.end; i++) { await pager.more(); if (visible(pager, f, kind).length >= had + need) break; }
}
export const noun = (kind, n) => (kind === 'series' ? 'series' : n === 1 ? 'film' : 'films');
// "1,243 films", "62 films so far"
export function countText(pager, f, kind) {
  if (!pager || (!pager.items.length && !pager.end)) return '';
  const n = visible(pager, f, kind).length, num = (x) => x.toLocaleString('en-GB');
  if (pager.end) return `${num(n)} ${noun(kind, n)}`;
  if (local(pager, f)) return `${num(n)} ${noun(kind, n)} so far`;
  return `${pager.totalLabel()} ${noun(kind, pager.total)}`;
}
// How many a filter would show, while he is still choosing: { n, sure } (sure: the whole list, not what has loaded)
export async function howMany(kind, v, pager) {
  const p = open(kind, v);
  if (p.shelf.src === 'mix') { const r = await TM.discover(kind, p.shelf.params, 1); return { n: r.total, sure: true, most: v.f.unseen && r.total > 0 }; }
  // (only when the list that has loaded is the one this filter would show: not yet known otherwise)
  const own = pager && pager.shelf.src !== 'mix' ? pager : null;
  return { n: own ? own.items.filter((it) => passes(it, v.f, kind, false)).length : 0, sure: !!own?.end };
}
export function showText(kind, c) {
  if (!c) return `Show ${noun(kind, 2)}`;
  if (!c.n) return c.sure ? `No ${noun(kind, 2)} match` : `Show ${noun(kind, 2)}`;
  return `Show ${c.most ? 'up to ' : ''}${c.n.toLocaleString('en-GB')} ${noun(kind, c.n)}${c.sure ? '' : ' so far'}`;
}
// "Any of these" says how many it would give when all of them find little
export const anyText = (kind, c) => (c?.alt > (c?.n || 0) ? `Any of these: ${c.alt.toLocaleString('en-GB')} ${noun(kind, c.alt)}` : 'Any of these');
// Keeps the sheet's button and that chip up to date: the last choice wins, and fast presses ask once
export function counter(kind, view, pager, onText) {
  let t = 0, my = 0;
  return (f) => {
    const id = ++my; clearTimeout(t);
    t = setTimeout(async () => { const c = await howMany(kind, { ...view, f }, pager).catch(() => null); if (id === my) onText(showText(kind, c), c);
      if (id !== my || !c || c.n >= 10 || f.any || !several(f)) return;
      const alt = await howMany(kind, { ...view, f: { ...f, any: true } }, pager).catch(() => null); if (id === my && alt?.sure) onText(showText(kind, c), { ...c, alt: alt.n });
    }, 250);
  };
}

// ---------- quick picks: a mood in one press (a filter like any other, so it can be changed after) ----------
const PICKS = {
  movie: [
    ['laugh', 'Easy laughs', 'Comedies under 2 hours, no drama', { inc: ['Comedy'], exc: ['Drama', 'Horror'], runtime: 'mid' }],
    ['edge', 'Edge of your seat', 'Thrillers rated 7+, no horror', { inc: ['Thriller'], exc: ['Horror'], rating: '7' }],
    ['mind', 'Mind-benders', 'Sci-fi with a mystery in it', { inc: ['Sci-Fi', 'Mystery'] }],
    ['epic', 'Big adventures', 'Action, adventure, no cartoons', { inc: ['Action', 'Adventure'], exc: ['Animation'], rating: '7' }],
    ['date', 'Date night', 'Romantic comedies', { inc: ['Comedy', 'Romance'], rating: '6' }],
    ['scary', 'Scare me', 'Horror that takes itself seriously', { inc: ['Horror'], exc: ['Comedy'], rating: '6' }],
    ['quick', 'Short and good', 'Under 1h 30m, rated 7+', { runtime: 'short', rating: '7' }],
    ['gem', 'Hidden gems', 'Very good, few have seen them', { gem: true }],
    ['real', 'Documentaries', 'Rated 7 and up', { inc: ['Documentary'], rating: '7' }],
    ['family', 'Family night', 'For everyone on the sofa', { inc: ['Family'], exc: ['Horror'] }],
  ],
  series: [
    ['laugh', 'Easy laughs', 'Comedies, no drama', { inc: ['Comedy'], exc: ['Drama', 'Reality', 'Talk shows'] }],
    ['dark', 'Dark and gripping', 'Crime dramas rated 8 and up', { inc: ['Crime', 'Drama'], rating: '8' }],
    ['who', 'Whodunnits', 'Crime with a mystery to solve', { inc: ['Crime', 'Mystery'] }],
    ['world', 'Other worlds', 'Sci-fi and fantasy, no cartoons', { inc: ['Sci-Fi'], exc: ['Animation'], rating: '7' }],
    ['anime', 'Anime night', 'Anime rated 8 and up', { inc: ['Anime'], rating: '8' }],
    ['gem', 'Hidden gems', 'Very good, few have seen them', { gem: true }],
    ['real', 'Documentaries', 'Rated 7 and up', { inc: ['Documentary'], rating: '7' }],
    ['family', 'Family night', 'For everyone on the sofa', { inc: ['Family'] }],
  ],
};
export const picks = (kind) => PICKS[kind].filter(([, , , f]) => TM.hasKey() || !f.gem).map(([key, label, sub, f]) => ({ key, label, sub, f }));
// The pick's filter. What he leaves out himself, and New to me, stay as he had them; what the last mood left out goes.
export function pickFilter(kind, key, now) {
  const p = PICKS[kind].find(([k]) => k === key)[3];
  const mine = [...new Set([...own(now), ...now.always])].filter((g) => !(p.inc || []).includes(g)), mood = (p.exc || []).filter((g) => !mine.includes(g));
  return clean({ ...p, exc: [...mine, ...mood], moodExc: mood, always: now.always, unseen: now.unseen }, kind);
}
export const isPick = (kind, key, f) => { const p = clean(PICKS[kind].find(([k]) => k === key)[3], kind); const bare = (x) => ({ ...x, exc: [], moodExc: [], always: [], unseen: false }); return same(bare(p), bare(f)) && p.exc.every((g) => f.exc.includes(g)); };

// ---------- Surprise me: one title from the list he is looking at ----------
// Never one he has seen or said he isn't interested in; one offered before only when the rest of the list has been.
const offered = [];
export async function surprise(kind, v, pager) {
  let it = await draw(kind, v, pager);
  if (!it && offered.length) { const last = offered.pop(); offered.length = 0; offered.push(last); it = await draw(kind, v, pager); }
  // how long it is (a TMDB list doesn't say), and its IMDb id for Open
  if (it?.tmdb && !it.runtime) { const d = await Promise.race([TM.details(kind, it.tmdb).catch(() => null), new Promise((r) => setTimeout(r, 1500))]); if (d) { it.runtime = d.runtime; it.imdb ||= d.imdb; } }
  return it;
}
async function draw(kind, v, pager) {
  await loadSeen();
  const no = SH.notInterested(), now = Date.now();
  const ok = (it) => it.poster && !offered.includes(SH.dkey(it)) && !isSeen(it) && !(no[it.imdb || SH.dkey(it)] > now) && !(no[SH.dkey(it)] > now) && !videoMask({ kind: 'movie', id: it.id, name: it.name });
  const take = (l) => { const c = l.filter(ok); if (!c.length) return null; const it = c[Math.floor(Math.random() * c.length)]; offered.push(SH.dkey(it)); if (offered.length > 60) offered.shift(); return it; };
  const s = base(kind, v.shelf);
  if (TM.hasKey() && TMDB_SRC.includes(s.src)) {
    // anywhere in the list's first 15 pages; with no filter, only titles people liked
    const p = params(kind, s.src, orderOf(v), asks(v.f) ? v.f : { ...v.f, rating: '7' });
    const first = await TM.discover(kind, p, 1);
    const pages = Math.min(first.pages, 15);
    for (let i = 0; i < 4 && pages; i++) {
      const n = i === 3 ? 1 : 1 + Math.floor(Math.random() * pages);
      const it = take(n === 1 ? first.items : (await TM.discover(kind, p, n)).items);
      if (it) return it;
    }
    return null;
  }
  let it = take(visible(pager, v.f, kind));
  if (!it && !pager.end) { await fill(pager, v.f, kind, 10); it = take(visible(pager, v.f, kind)); }
  return it;
}

// ---------- markup the three apps share ----------
export const TICK = '<svg class="bw-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
export const NO = '<svg class="bw-i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/></svg>';
export const X = '<svg class="bw-i x" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
export const DICE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3.5"/><g fill="currentColor" stroke="none"><circle cx="8.6" cy="8.6" r="1.5"/><circle cx="15.4" cy="8.6" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="8.6" cy="15.4" r="1.5"/><circle cx="15.4" cy="15.4" r="1.5"/></g></svg>';
const SAYS = { in: 'wanted', out: 'left out', '': 'not chosen' };
// The sheet's inside. tv: the D-pad's focus classes and containers (its genres in a grid: films four across, series' longer names three).
// how: the quick way to leave a genre out on this device
export function sheetBody(kind, f, { tv = false, how = 'hold' } = {}) {
  const el = tv ? 'span' : 'button', at = tv ? ' tabindex="-1"' : '', fx = tv ? ' fx' : '', row = tv ? ' data-row' : '';
  const sel = (on) => (on ? ' sel' : ''), pr = (on) => (tv ? '' : ` aria-pressed="${!!on}"`);
  const g = GENRES[kind].map((x) => { const s = stateOf(f, x); return `<${el} class="bw-g${fx}${s ? ` ${s}` : ''}"${at} ${tv ? ' data-hold' : ''} data-act="genre" data-g="${esc(x)}" aria-label="${esc(genreLabel(kind, x))}, ${SAYS[s]}">${s === 'in' ? TICK : s === 'out' ? NO : ''}<b>${esc(genreLabel(kind, x))}</b></${el}>`; }).join('');
  const chip = (act, k, v, l, on) => `<${el} class="chip${fx}${sel(on)}"${at}${pr(on)} data-act="${act}" data-k="${k}" data-v="${esc(v)}">${esc(l)}</${el}>`;
  return `<div class="sec bw-gh"><span>Genres</span><span class="bw-key">${TICK} once: want it<i></i>${NO} twice or ${how}: leave it out</span></div>
    <div class="bw-gs ${kind}"${tv ? ` data-grid data-cols="${kind === 'movie' ? 4 : 3}"` : ''}>${g}</div>
    ${kind === 'series' && TM.hasKey() ? '<div class="bw-note">Filtered lists skip talk shows and the news, unless you pick Talk shows</div>' : ''}
    ${several(f) ? `<div class="bw-m"${row}><span class="bw-ml">A title needs</span>${chip('match', 'any', '', 'All of these', !f.any)}${chip('match', 'any', '1', 'Any of these', f.any)}${f.any && f.inc.includes('Anime') ? '<span class="bw-ml">and it has to be anime</span>' : ''}</div>` : ''}
    ${own(f).length ? `<div class="bw-m"${row}>${chip('always', 'always', '', 'Always leave these out', isAlways(f))}<span class="bw-ml">Even after Clear all</span></div>` : ''}
    <div class="sec">Only show</div><div class="chips"${row}>${chip('one', 'unseen', '', 'New to me', f.unseen)}${TM.hasKey() ? chip('one', 'gem', '', 'Hidden gems', f.gem) : ''}</div>
    ${sections(kind).map(([t, k, opts]) => `<div class="sec">${t}</div><div class="chips"${row}>${opts.map(([v, l]) => chip('one', k, v, l, f[k] === v)).join('')}</div>`).join('')}`;
}
// A press in the sheet -> the new filter (or null when it wasn't one)
export function press(f, act, d) {
  if (act === 'genre') return cycle(f, d.g);
  if (act === 'always') return { ...f, always: isAlways(f) ? [] : own(f) };
  if (act === 'match') return { ...f, any: !!d.v };
  if (act === 'one') return setOne(f, d.k, d.v);
  return null;
}
// The title Surprise me offers
export function facts(it) {
  const m = it.runtime || 0;
  return [it.year ? String(it.year) : '', m ? (m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`) : '', (it.genres || []).slice(0, 3).join(', '), it.rating ? `Rated ${it.rating.toFixed(1)}` : ''].filter(Boolean);
}
