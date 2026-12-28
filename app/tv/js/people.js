// Who made a title and who is in it, and what else they did (design/ui-v1/people/SPEC.md), one rule for the three apps:
// the title page's row of people, and a person's page. From TMDB with the owner's key; without one the names come from
// the title's own details and a person's films from Cinemeta's search. Nothing here is matched or guessed from faces.
import * as TM from './tmdb.js';
import * as AD from './addons.js';
import * as SH from './shelves.js';
import { loadRatings, imdbScore } from './catalog.js';
import { on } from './state.js';
import { esc } from './util.js';

const WEEK = 7 * 864e5;
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const face = (path) => TM.img(path, 185);
const keep = (m, k, v, n) => { m.delete(k); m.set(k, v); while (m.size > n) m.delete(m.keys().next().value); return v; };
export const personKey = (p) => (p.tmdb ? `p:${p.tmdb}` : p.imdb ? `p:${p.imdb}` : `p:${norm(p.name)}`);
// up to two letters for someone without a photo
export const initials = (n) => String(n || '').split(/\s+/).filter(Boolean).filter((w, i, a) => i === 0 || i === a.length - 1).map((w) => [...w][0]).join('').toUpperCase();

// ---------- a title's people ----------
// { name, role, photo, tmdb }: who directed (or created) it first, then the cast in its billing order
const names = (v) => (Array.isArray(v) ? v : String(v || '').split(/\s*,\s*(?!(?:jr|sr)\b)/i)).map((s) => String(s).trim()).filter((s) => s && !/^n\/?a$/i.test(s));
export function fromInfo(info) {
  const out = new Map();
  for (const n of names(info?.director).slice(0, 3)) out.set(norm(n), { name: n, role: 'Director', photo: '', tmdb: 0 });
  for (const n of names(info?.cast).slice(0, 12)) if (!out.has(norm(n))) out.set(norm(n), { name: n, role: '', photo: '', tmdb: 0 });
  return [...out.values()];
}
async function credits(kind, id) {
  const series = kind === 'series';
  const d = await TM.get(series ? `/tv/${id}` : `/movie/${id}/credits`, series ? { append_to_response: 'aggregate_credits', language: 'en-US' } : { language: 'en-US' }, { ttl: WEEK });
  const c = (series ? d?.aggregate_credits : d) || {}, out = new Map();
  const put = (p, role) => {
    const was = out.get(p.id);
    if (was) { if (role && !was.role.includes(role)) was.role = [was.role, role].filter(Boolean).join(' · '); return; }
    out.set(p.id, { name: window.Titles.latinName(p.name || ''), role, photo: face(p.profile_path), tmdb: p.id });
  };
  if (series) for (const p of (d?.created_by || []).slice(0, 3)) put(p, 'Creator');
  else for (const p of (c.crew || []).filter((x) => x.job === 'Director').slice(0, 3)) put(p, 'Director');
  const played = (p) => String(series ? (p.roles || []).map((r) => r.character).filter(Boolean)[0] || '' : p.character || '').replace(/\s*\((?:voice|uncredited)\)/gi, '').split(' / ')[0].trim();
  for (const p of [...(c.cast || [])].sort((a, b) => (a.order ?? 999) - (b.order ?? 999)).slice(0, 20)) put(p, played(p));
  return [...out.values()].filter((p) => p.name);
}
const casts = new Map();   // title -> { list, at }, the last 40
// What is known right now. The names from the title's details come first; TMDB's photos and roles are asked for once and
// then changed() is called. ids: { imdb, tmdb }
export function castOf(kind, { imdb = '', tmdb = 0 } = {}, info, changed) {
  if (!info) return [];
  const plain = fromInfo(info), id = tmdb || (/^tt\d+$/.test(imdb) ? imdb : '');
  if (!id || !TM.hasKey()) return plain;
  const k = `${kind}:${id}`, hit = casts.get(k);
  if (hit && (hit.list || Date.now() - hit.at < 60e3)) return hit.list || plain;
  const rec = keep(casts, k, { list: null, at: Date.now() }, 40);
  (async () => {
    const n = +tmdb || (await TM.findByImdb(imdb))?.tmdb;
    const list = n ? await credits(kind, n) : [];
    if (list.length) { rec.list = list; changed?.(); }
  })().catch(() => {});   // (no answer: the names stay, and it is asked again a minute later)
  return plain;
}

// ---------- a person ----------
const THEMSELVES = /^(self|himself|herself|themselves|themself)\b|archive footage/i;
const TALK = new Set([10763, 10764, 10767]);   // news, reality, talk
const WROTE = new Set(['Writer', 'Screenplay', 'Creator', 'Author']);
const today = () => new Date().toISOString().slice(0, 10);
const dateOf = (r) => r.release_date || r.first_air_date || '';
// How well known a credit is: how many people rated the title, how big the part was
function weight(r) {
  const seen = Math.log10((+r.vote_count || 0) + 1);
  if (r.job) return seen * (r.job === 'Director' ? 1 : 0.7);
  if (/uncredited/i.test(r.character || '')) return 0;
  if (r.media_type === 'tv') return seen * (+r.episode_count >= 10 ? 1 : +r.episode_count >= 4 ? 0.8 : 0.25);
  const o = r.order ?? 20;
  return seen * (o <= 2 ? 1 : o <= 5 ? 0.85 : o <= 10 ? 0.6 : 0.35);
}
// For Top rated: by the rating as the card shows it, the more rated first of two alike; those only a few have rated come last
const byRating = (r, n, known) => (n ? (known ? 100 : 0) + Math.round(r * 10) / 10 + Math.min(n, 1e6) / 1e8 : 0);
const rated = (r) => byRating(+r.vote_average || 0, +r.vote_count || 0, +r.vote_count >= 200);
// Credits -> items, one per title (two parts in it: both named), those with neither a poster nor a rating left out
function items(list, role) {
  const by = new Map();
  for (const r of list) {
    if (r.adult || !(r.title || r.name) || (!r.poster_path && (+r.vote_count || 0) < 5)) continue;
    const k = `${r.media_type}:${r.id}`, as = role(r), was = by.get(k);
    if (was) { if (as && !was.as.includes(as)) was.as.push(as); was.w = Math.max(was.w, weight(r)); continue; }
    by.set(k, { it: TM.item(r, r.media_type), as: as ? [as] : [], w: weight(r), top: rated(r), date: dateOf(r) });
  }
  return [...by.values()].map((x) => ({ ...x.it, as: x.as.slice(0, 2).join(' / '), w: x.w, top: x.top, date: x.date }));
}
// The rating a title's own page shows is IMDb's, so a person's page shows the same one: from the ratings file the app
// keeps. A title that isn't in it (few have rated it) keeps TMDB's, and comes after the others in Top rated.
export function imdbRatings(rows, score) {
  const seen = new Set(rows.flatMap((r) => r.items)), got = new Map([...seen].map((x) => [x, score(x.kind, x.name, +x.year || 0)]));
  if (![...got.values()].some(Boolean)) return false;
  for (const [x, e] of got) { if (e) { x.rating = e.r; x.top = byRating(e.r, e.n, true); } else x.top %= 100; }
  return true;
}
export function filmography(d) {
  const cr = d.combined_credits || {}, now = today();
  const ok = (r) => r.media_type === 'movie' || r.media_type === 'tv';
  const self = (r) => THEMSELVES.test(r.character || '') || (r.media_type === 'tv' && (/^(host|presenter)\b/i.test(r.character || '') || (r.genre_ids || []).some((g) => TALK.has(g))));
  const acted = (cr.cast || []).filter(ok), crew = (cr.crew || []).filter(ok);
  const part = (r) => String(r.character || '').replace(/\s*\((?:voice|uncredited)\)/gi, '').split(' / ')[0].trim();
  const parts = items(acted.filter((r) => !self(r)), part), as = items(acted.filter(self), () => '');
  const directed = items(crew.filter((r) => r.job === 'Director'), () => ''), wrote = items(crew.filter((r) => WROTE.has(r.job)), () => '');
  const newest = (l) => [...l].sort((a, b) => b.date.localeCompare(a.date));
  const out = (l) => newest(l.filter((x) => x.date && x.date <= now));
  const dept = d.known_for_department;
  const main = dept === 'Directing' ? directed : dept === 'Writing' ? [...wrote, ...directed] : dept === 'Acting' ? parts : [...directed, ...wrote, ...parts];
  const uniq = (l) => { const seen = new Set(); return l.filter((x) => !seen.has(`${x.kind}:${x.tmdb}`) && seen.add(`${x.kind}:${x.tmdb}`)); };
  const best = uniq([...main].filter((x) => x.date && x.date <= now && x.w > 0).sort((a, b) => b.w - a.w)).slice(0, 12);
  const acts = [['movies', 'Movies', out(parts.filter((x) => x.kind === 'movie'))], ['series', 'Series', out(parts.filter((x) => x.kind === 'series'))]];
  const made = [['directed', 'Directed', out(directed)], ['wrote', 'Wrote', out(wrote)]];
  const rest = dept === 'Directing' ? [...made, ...acts] : dept === 'Writing' ? [made[1], made[0], ...acts] : [...acts, ...made];
  const soon = uniq([...parts, ...directed, ...wrote].filter((x) => !x.date || x.date > now)).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  const rows = [...rest, ['soon', 'Coming up', soon]];
  if (!rows.some((r) => r[2].length)) rows.push(['self', 'As themselves', out(as)]);
  const n = new Set(rest.flatMap((r) => r[2].map((x) => `${x.kind}:${x.tmdb}`))).size;
  if (n > 10) rows.unshift(['known', 'Known for', best.slice(0, Math.min(12, Math.ceil(n / 2)))]);   // (over a shorter list it would only say the same titles twice)
  return rows.filter((r) => r[2].length).map(([key, title, list]) => ({ key, title, items: list }));
}
export const DEPT = { Acting: 'Actor', Directing: 'Director', Writing: 'Writer', Production: 'Producer', Creator: 'Creator', Sound: 'Composer', Camera: 'Cinematographer' };
const day = (s) => { const t = Date.parse(`${s}T12:00:00Z`); return isNaN(t) ? '' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); };
export function age(born, until = today()) {
  if (!/^\d{4}-\d\d-\d\d$/.test(born || '') || !/^\d{4}-\d\d-\d\d$/.test(until || '')) return 0;
  return +until.slice(0, 4) - +born.slice(0, 4) - (until.slice(5) < born.slice(5) ? 1 : 0);
}
export function facts(d) {
  const b = day(d.birthday), x = day(d.deathday);
  // (where from stands by the birth: after the death it would read as where they died)
  return [b ? `Born ${b}${!x && age(d.birthday) ? ` (age ${age(d.birthday)})` : ''}` : '', d.place_of_birth ? String(d.place_of_birth).trim() : '', x ? `Died ${x}${age(d.birthday, d.deathday) ? ` (age ${age(d.birthday, d.deathday)})` : ''}` : ''].filter(Boolean);
}
// The TMDB id: the one given, the IMDb person's, or the same name (never somebody whose name only looks like it)
async function tmdbOf(p) {
  if (p.tmdb) return p.tmdb;
  if (/^nm\d+$/.test(p.imdb || '')) { const id = (await TM.get(`/find/${p.imdb}`, { external_source: 'imdb_id' }, { ttl: 30 * 864e5 }))?.person_results?.[0]?.id; if (id) return id; }
  const n = norm(p.name);
  if (!n) return 0;
  const r = (await TM.get('/search/person', { query: p.name, include_adult: false, language: 'en-US' }, { ttl: WEEK }))?.results || [];
  return r.find((x) => norm(x.name) === n || norm(x.original_name) === n)?.id || 0;
}
// Without TMDB: what Cinemeta finds under the name (only titles that name the person, when it says who is in them)
async function byName(name) {
  const lists = await Promise.all(['movie', 'series'].map(async (kind) => {
    const l = await AD.cinemetaSearch(kind, name);
    if (!l) throw new Error('no answer');
    const n = norm(name), named = l.filter((m) => [...(m.cast || []), ...(m.director || [])].some((x) => norm(x) === n));
    return (named.length ? named : l.some((m) => m.cast?.length) ? [] : l).map((m) => ({ ...SH.fromCinemeta({ ...m, type: kind }, kind), as: '' })).sort((a, b) => b.year - a.year);
  }));
  return [{ key: 'movies', title: 'Movies', items: lists[0] }, { key: 'series', title: 'Series', items: lists[1] }].filter((r) => r.items.length);
}
const people = new Map();   // personKey -> the page, the last 30
export const personNow = (p) => people.get(personKey(p)) || null;
// p: { tmdb, imdb, name, photo }, any of them may be missing.
// -> { name, photo, job, facts: [], bio, rows: [{ key, title, items }], back (a picture), full (false: names only) }
export async function person(p) {
  const hit = personNow(p);
  if (hit) return hit;
  let id = 0, fault = null;
  if (TM.hasKey()) try { id = await tmdbOf(p); } catch (e) { fault = e; }
  if (id) try {
    const d = await TM.get(`/person/${id}`, { append_to_response: 'combined_credits', language: 'en-US' }, { ttl: WEEK });
    const rows = filmography(d);
    const inTime = await Promise.race([loadRatings().catch(() => false), new Promise((r) => setTimeout(() => r(false), 1500))]);   // (kept on the device: a moment, but for the very first time)
    if (inTime) imdbRatings(rows, imdbScore);
    const bio = String(d.biography || '').replace(/^\s*From Wikipedia, the free encyclopedia\.?\s*/i, '').trim();
    const out = { name: window.Titles.latinName(d.name || p.name || ''), photo: d.profile_path ? face(d.profile_path).replace('/w185/', '/h632/') : p.photo || '', job: DEPT[d.known_for_department] || '', facts: facts(d),
      bio: AD.looksEnglish(bio) ? bio : '', rows, back: rows[0]?.items.find((x) => x.background)?.background || '', full: true };
    return inTime ? keep(people, personKey(p), out, 30) : out;
  } catch (e) { fault = e; }
  const rows = p.name ? await byName(p.name).catch((e) => { fault ||= e; return []; }) : [];
  if (fault && !rows.length) throw fault;
  const out = { name: p.name || '', photo: p.photo || '', job: '', facts: [], bio: '', rows, back: '', full: false };
  return fault ? { ...out, fault: true } : keep(people, personKey(p), out, 30);
}
// (a key was set or taken away: everything is asked again)
on('tmdb', () => { casts.clear(); people.clear(); });
// (Coming up: the day, as far as TMDB knows it)
const when = (it, row) => (row !== 'soon' ? it.year || '' : /^\d{4}-\d\d-\d\d$/.test(it.date || '') ? new Date(`${it.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : it.year || 'No date yet');
// Under a poster on a person's page: who they played, and on a line of its own the year, which are series (outside Movies
// and Series, where both stand together; the TV's narrow cards say "TV") and the rating
/** Opened from the player without having asked who they play: this page doesn't say it either. */
export function hush(d, { film = '', role = '' }) {
  const n = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (!d?.rows || !film || role) return d;
  return { ...d, rows: d.rows.map((r) => ({ ...r, items: r.items.map((it) => (it.as && n(it.name) === n(film) ? { ...it, as: '' } : it)) })) };
}
export const under = (it, row, series = 'Series') => [it.as, [when(it, row), !['movies', 'series'].includes(row) && it.kind === 'series' ? series : '', +it.rating && row !== 'soon' ? `★ ${(+it.rating).toFixed(1)}` : ''].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
// A title's people in one line, for a page where their row is far down: "Creator Ava Lind · Ida Holt, Theo Vance +11" (n: how many of the cast by name)
export function castLine(list, n = 3) {
  const lead = list.filter((p) => LEAD.test(p.role)), rest = list.filter((p) => !lead.includes(p)), cast = rest.length ? `${rest.slice(0, n).map((p) => p.name).join(', ')}${rest.length > n ? ` +${rest.length - n}` : ''}` : '';
  return [lead.length ? `${lead[0].role.match(LEAD)[0]}${lead.length > 1 ? 's' : ''} ${lead.map((p) => p.name).join(', ')}` : '', cast].filter(Boolean).join(' · ');
}
// (as many whole names as the line has room for)
export function fitLine(x, list) { for (let n = 3; x && n; n--) { x.textContent = castLine(list, n); if (x.scrollWidth <= x.clientWidth) return; } }
export const facesHtml = (list) => list.filter((p) => p.photo).slice(0, 3).map((p) => `<img src="${esc(p.photo)}" alt="" onerror="this.remove()">`).join('');
// Why a page has only names, in words
// (the page could only be filled from the film search: TMDB may answer when he tries again)
export const half = (d) => !!d && !d.full && TM.hasKey() && d.fault;
export const HALF = 'TMDB didn\'t answer, so the biography and some titles are missing.';
export const noAnswer = () => (TM.hasKey() ? 'TMDB didn\'t answer.' : 'The film search didn\'t answer.');
export const notFound = () => (TM.hasKey() ? 'TMDB may not know them, or spells the name another way.' : 'Nothing was found under this name.');
/** Nothing to show of what they were in: without a key that is why. */
export const nothing = (name) => { const n = name.replace(/ /g, '\u00a0'); return (TM.hasKey() ? [`No movies or series found for ${n}`, notFound()] : [`${n}\'s other films need a TMDB key`, 'It is free. Add it in Account > Provider.']); };
export const whyFilms = () => (TM.hasKey() ? '' : 'Their other films show here with a free TMDB key (Account > Provider).');
export const whyPlain = () => (TM.hasKey() ? '' : 'Add your free TMDB key in Account > Provider to see photos and a biography here.');
// The row's heading says who is in it: "Director and cast", "Creators and cast", "Cast"
export function castTitle(list) {
  const lead = list.filter((p) => LEAD.test(p.role)), word = lead.length ? lead[0].role.match(LEAD)[0] + (lead.length > 1 ? 's' : '') : '';
  return word ? (lead.length < list.length ? `${word} and cast` : word) : 'Cast';
}
const LEAD = /^(?:Director|Creator)\b/;
// Someone in a title's row: a round photo (their initials under it, seen when there is none), the name, the part
export const cardHtml = (p, i, tv = false) => {
  const role = p.role && p.name !== p.role ? p.role : '';
  const inner = `<span class="ph"><i>${esc(initials(p.name))}</i>${p.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}</span><b>${esc(p.name).replace(/ (?=\S+(?: (?:Jr|Sr)\.?| I{2,3})?$)/, ' <br>')}</b><small${LEAD.test(role) ? ' class="ld"' : ''}>${esc(role)}</small>`;
  return tv ? `<div class="pp fx" tabindex="-1" data-pi="${i}" data-key="who:${esc(norm(p.name))}">${inner}</div>` : `<button class="pp" data-pi="${i}">${inner}</button>`;
};
