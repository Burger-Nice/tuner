// Searching for actors and directors (design/ui-v1/people/SPEC.md "In Search"), one rule for the three apps' Search and
// the Windows box (Ctrl K): who is found, in what order, and where they stand among the films and channels.
// TMDB's people search with the owner's key; without one, whoever the film search's own answers name.
import * as TM from './tmdb.js';
import { DEPT } from './people.js';
import { on } from './state.js';

const DAY = 864e5;
export const MIN = 3;   // letters before anyone is looked up (as for the add-ons)
// Letters a remote's keyboard doesn't have count as the ones it does: "olafur" finds Ólafur, "thor" Þór, "soren" Søren
const SAME = { þ: 'th', ð: 'd', đ: 'd', ø: 'o', æ: 'ae', œ: 'oe', ł: 'l', ß: 'ss', ı: 'i' };
export const fold = (s) => String(s || '').toLowerCase().replace(/[þðđøæœłßı]/g, (c) => SAME[c]).normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Every word typed begins a word of the name ("tom han"), or the name typed without its spaces ("obrien", "dicaprio"). */
export function matches(q, name) {
  const want = fold(q).split(' ').filter(Boolean), has = fold(name).split(' ').filter(Boolean), run = want.join('');
  return !!run && (want.every((w) => has.some((h) => h.startsWith(w))) || (run.length >= MIN && has.some((_, i) => has.slice(i).join('').startsWith(run))));
}
const twoWords = (q) => fold(q).includes(' ');
const FAMOUS = 5000, KNOWN = 1000;   // ratings on the titles someone is known for, together
// TMDB's answer -> { tmdb, name, photo, job, known: [titles], votes }, the best known first. TMDB's own order isn't by how
// known they are ("russell c" gives Russell Crowe 17th), so it is made here. Found by another name ("the rock"): one, if famous, and only
// when nobody has the name itself (beside those it would look like a mistake).
function read(results) {
  const seen = new Set(), out = [];
  for (const r of results || []) {
    if (!r?.id || !r.name || r.adult || seen.has(r.id)) continue;
    seen.add(r.id);
    const kf = (r.known_for || []).filter((k) => !k.adult && (k.title || k.name));
    if (!kf.length && !r.profile_path) continue;   // (nothing to tell them by)
    const p = { tmdb: r.id, name: window.Titles.latinName(r.name), photo: TM.img(r.profile_path, 185), job: DEPT[r.known_for_department] || '',
      known: [...new Set(kf.map((k) => window.Titles.latinName(k.title || k.name)))].slice(0, 3), votes: kf.reduce((n, k) => n + (+k.vote_count || 0), 0), pop: +r.popularity || 0 };
    out.push([p, r]);
  }
  return out;
}
export function rank(q, results) {
  const named = [], other = [];
  for (const [p, r] of read(results)) (matches(q, r.name) || matches(q, r.original_name) ? named : other).push(p);
  const whole = (p) => (twoWords(q) && fold(p.name) === fold(q) ? 1 : 0), order = (a, b) => whole(b) - whole(a) || b.pop - a.pop || b.votes - a.votes;
  return (named.length ? named.sort(order) : other.filter((p) => twoWords(q) && p.votes >= FAMOUS).sort(order).slice(0, 1).map((p) => ({ ...p, alias: true }))).slice(0, 40);
}
// Letters wrong, missing, extra or swapped between two words (stops counting at 3)
function apart(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let p2 = [], p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
    }
    p2 = p; p = c;
  }
  return p[b.length];
}
/** Is it this name, misspelt? Every word typed is a word of it (or its beginning) but for a letter, two in a long one. */
export function near(q, name) {
  const has = fold(name).split(' ').filter(Boolean), want = fold(q).split(' ').filter(Boolean);
  return want.length > 0 && want.every((w) => { const may = w.length >= 7 ? 2 : w.length >= 4 ? 1 : 0; return has.some((h) => h.startsWith(w) || apart(w, h) <= may || (h.length > w.length && w.length >= 5 && apart(w, h.slice(0, w.length)) <= may)); });
}
/** What to ask instead when nobody is called that: a word that may be right, and the beginning of the longest */
export function instead(q) {
  const w = fold(q).split(' ').filter((x) => x && !/^(the|and)$/.test(x)), long = [...w].sort((a, b) => b.length - a.length)[0] || '';
  return [...new Set([...(w.length > 1 ? [w[0], w[w.length - 1]].filter((x) => x.length >= MIN) : []), ...(long.length >= 6 ? [long.slice(0, 5)] : [])])];
}
/** Without TMDB: those the found titles name (when they say who is in them), the most often named first. */
export function fromTitles(q, titles) {
  const by = new Map();
  for (const t of titles || []) for (const [names, job] of [[t.director, 'Director'], [t.cast, 'Actor']]) for (const n of [].concat(names || [])) {
    if (!matches(q, n)) continue;
    const k = fold(n), p = by.get(k) || { tmdb: 0, name: n, photo: '', job, known: [], votes: 0, pop: 0 };
    if (!p.known.includes(t.name)) p.known.push(t.name);
    by.set(k, p);
  }
  return [...by.values()].sort((a, b) => b.known.length - a.known.length).map((p) => ({ ...p, known: p.known.slice(0, 3) })).slice(0, 12);
}
// Where they stand: 'first' (it is them he means), 'mid' (over the lists of films), 'last' (a title is called exactly that,
// or nobody known has the name). names: every title, channel and programme the search found.
export function place(q, list, names) {
  const p = list[0], f = fold(q);
  if (!p) return '';
  if (p.near) return names.some((n) => matches(q, n)) ? 'last' : 'mid';   // (only a guess: never over what has the name)
  if (names.some((n) => fold(n) === f)) return twoWords(q) && fold(p.name) === f && !(p.votes < KNOWN) ? 'mid' : 'last';   // (a film by someone's whole name: the film, then them, then the rest)
  if (twoWords(q) && fold(p.name) === f) return 'first';
  if (!p.alias && !names.some((n) => matches(q, n))) return 'first';
  return p.tmdb && p.votes < KNOWN ? 'last' : 'mid';
}
/** Titles with the words typed in their name before those a search found some other way */
export const byName = (q, l) => [...l.filter((m) => matches(q, m.name)), ...l.filter((m) => !matches(q, m.name))];
/** What someone is known for, in whole titles: as many as have room (letters), one at least */
export const titles = (p, room = 99) => p.known.filter((_, i) => !i || p.known.slice(0, i + 1).join(', ').length <= room).join(', ');
/** "Actor · Heat, The Departed" */
export const line = (p, room) => [p.job, titles(p, room)].filter(Boolean).join(' · ');
/** The people in a few words, for where there is only one line: "Ida Holt and 3 more" when one stands out, else how many */
/** The heading over them. more: the best one stands over it already */
export const title = (l, more) => (l[0]?.near ? 'Did you mean' : more ? 'More actors and directors' : 'Actors and directors');
export const summary = (l, one) => (l.length === 1 ? l[0].name : one ? `${l[0].name} and ${l.length - 1} more` : `${l.length} actors and directors`);
export const toPerson = (p) => ({ tmdb: p.tmdb, name: p.name, photo: p.photo });
async function ask(q) {
  const page = (n) => TM.get('/search/person', { query: q, include_adult: false, language: 'en-US', page: n }, { ttl: DAY });
  const a = await page(1), more = +a?.total_pages > 1 ? await page(2).catch(() => null) : null;
  const list = rank(q, [...(a?.results || []), ...(more?.results || [])]);
  if (list.length) return list;
  // misspelt, maybe: "Did you mean", known people only
  const got = (await Promise.all(instead(q).map((w) => TM.get('/search/person', { query: w, include_adult: false, language: 'en-US', page: 1 }, { ttl: DAY }).catch(() => null)))).flatMap((x) => x?.results || []);
  return read(got).map(([p]) => p).filter((p) => p.votes >= KNOWN && near(q, p.name)).sort((a, b) => b.pop - a.pop).slice(0, 3).map((p) => ({ ...p, near: true }));
}
// One search box's people. ask(q) at every letter; changed() when there is something new to draw.
export function finder(changed, rest = 450) {
  let st = { q: '', list: [], asking: false, failed: false }, t = 0;
  const same = (q) => st.q === q.trim();
  const look = (q, again) => {
    const mine = st = { q, list: st.list.filter((p) => matches(q, p.name)), asking: true, failed: again && st.failed, again };   // (while the next answer comes, those of the last one that still fit)
    const go = async () => {
      try { mine.list = await ask(q); mine.failed = false; } catch { mine.failed = true; }
      mine.asking = false;
      if (st === mine) changed();
    };
    clearTimeout(t); t = setTimeout(go, rest);
  };
  on('tmdb', () => { if (!st.q) return; const q = st.q; me.ask(q, true); changed(); });   // (a key set or taken away: asked again)
  const me = {
    ask(text, again = false) {
      const q = text.trim();
      if (same(q) && !again) return;
      if (fold(q).length < MIN || /^\d+$/.test(q) || !TM.hasKey()) { clearTimeout(t); st = { q, list: [], asking: false, failed: false }; return; }
      look(q, again);
    },
    /** What is known for this text. titles: the film search's answers, for when there is no key. */
    now: (text, titles) => (!same(text) ? { q: text, list: [], asking: false, failed: false } : !TM.hasKey() && fold(text).length >= MIN ? { ...st, list: fromTitles(text, titles) } : st),
  };
  return me;
}
/** What kept people from being looked up: 'failed' (TMDB didn't answer), 'key' (none, or a refused one), or '' */
export const trouble = (st) => (st.failed ? 'failed' : !TM.hasKey() ? 'key' : '');
const refused = () => !!TM.tmdbKey() && !TM.hasKey();
export const short = (q) => (q.length > 24 ? `${q.slice(0, 23)}…` : q);
/** Why nobody is there, in words: [heading, text, the button]. all: nothing else was found either. */
export function why(q, st, all = false) {
  const tr = trouble(st);
  if (tr === 'failed') return ['Couldn’t look up actors', st.asking ? 'Looking again for actors and directors…' : `${st.again ? 'Still no answer from TMDB' : 'TMDB didn’t answer'}${all ? `. No movies, series or channels match “${short(q)}”.` : ', so actors and directors weren’t searched.'}`, 'Try again'];
  if (tr === 'key' && refused()) return ['TMDB refused the key', 'Actors and directors are looked up there. Set the key again.', 'Set the key'];
  if (tr === 'key') return [all ? `Nothing found for “${short(q)}”` : 'Finding actors needs a key', all ? 'Actors and directors weren’t searched. That needs a free key from TMDB, the movie database.' : 'With a free key from TMDB, the movie database, you can search actors and directors.', 'Add a key'];
  return fold(q).length < MIN ? ['Type a few more letters', `People are looked up from ${MIN} letters.`, ''] : [`Nobody called “${q}”`, 'Check the spelling, or try fewer letters.', ''];
}
/** One quiet line where they would stand, when something else was found: [the line, the button]. Without a key only when nothing found
 *  has the name (he may mean a person), so that it doesn't stand over every search for a film. */
export const note = (q, st, names) => (st.failed ? [failedLine(st), 'Try again'] : trouble(st) === 'key' && !st.list.length && fold(q).length >= MIN && !names.some((n) => matches(q, n)) ? ['Finding actors and directors needs a free TMDB key.', 'Add a key'] : null);
const failedLine = (st) => (st.asking ? 'Looking again…' : st.again ? 'Still no answer from TMDB.' : 'Couldn’t look up actors and directors.');
