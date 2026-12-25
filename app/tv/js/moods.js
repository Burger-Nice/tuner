// The moods in Movies and Series (design/ui-v1/browse/SPEC.md): lists of films and series picked by hand
// (scripts/moods.txt), because genres and ratings can't tell a mood: "comedy, no drama" isn't Easy laughs, and "well rated,
// few votes" was next week's blockbuster, not a hidden gem. The lists have names, years, IMDb ratings and genres; the
// picture, length and story of a title are Cinemeta's, asked for a page at a time.
import * as AD from './addons.js';

export const MOODS = {
  movie: [
    ['laugh', 'Easy laughs', 'Comedies that are just funny'],
    ['edge', 'Edge of your seat', 'Tense from start to end'],
    ['mind', 'Mind-benders', 'You\'ll be talking about it after'],
    ['epic', 'Big adventures', 'Made for the big screen'],
    ['date', 'Date night', 'Romantic, and fun for two'],
    ['feel', 'Feel-good', 'You\'ll end it in a better mood'],
    ['scary', 'Scare me', 'Horror that really scares'],
    ['quick', 'Short and good', 'Over in about an hour and a half'],
    ['gem', 'Hidden gems', 'Very good, and few have seen them'],
    ['real', 'Documentaries', 'True stories worth your evening'],
    ['family', 'Family night', 'For everyone on the sofa'],
  ],
  series: [
    ['laugh', 'Easy laughs', 'Comedies that are just funny'],
    ['feel', 'Comfort shows', 'Warm, and easy to come back to'],
    ['dark', 'Dark and gripping', 'Crime, secrets and bad choices'],
    ['who', 'Whodunnits', 'A mystery to solve'],
    ['world', 'Other worlds', 'Sci-fi and fantasy'],
    ['anime', 'Anime night', 'The great ones, old and new'],
    ['gem', 'Hidden gems', 'Very good, and few have seen them'],
    ['real', 'Documentaries', 'True stories, a part at a time'],
    ['family', 'Family night', 'For everyone on the sofa'],
  ],
};
export const labelOf = (kind, key) => MOODS[kind].find(([k]) => k === key)?.[1] || '';
export const subOf = (kind, key) => MOODS[kind].find(([k]) => k === key)?.[2] || '';

let data = null;
const load = async () => (data ||= await import('./moods-data.js'));
const SHORT = 105;   // (Short and good: Cinemeta's length has the last word)
// Every title of a mood, without pictures yet, in the day's order (a new one each day, the same all day), or the best
// rated or the newest first
export async function list(kind, key, order = 'popular') {
  const { data: d, genres } = await load(), day = new Date().toDateString();
  const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822519); return (h ^ (h >>> 13)) >>> 0; };
  const l = (d[kind].moods[key] || []).map((i) => {
    const [n, name, year, r10, gs] = d[kind].titles[i], id = `tt${String(n).padStart(7, '0')}`;
    return { kind, id, imdb: id, tmdb: 0, name, year, poster: '', background: '', logo: '', genres: gs.map((g) => genres[g]), rating: r10 / 10, overview: '', country: '', lang: '', runtime: 0, director: [], cast: [], anime: key === 'anime', src: 'mood', mood: key };
  });
  if (order === 'top') return l.sort((a, b) => b.rating - a.rating);
  if (order === 'new') return l.sort((a, b) => b.year - a.year);
  return l.map((it) => [hash(day + it.id), it]).sort((a, b) => a[0] - b[0]).map(([, it]) => it);
}
// The same titles with Cinemeta's picture, length and story; fromMeta: shelves.js's reading of a Cinemeta title. Throws when
// nothing answers.
export async function fillIn(items, fromMeta) {
  let answered = 0;
  const out = await Promise.all(items.map(async (it) => {
    const m = await AD.meta(it.kind, it.id).catch(() => null);
    if (!m) return it;
    answered++;
    const x = fromMeta(m, it.kind);
    return { ...x, kind: it.kind, id: it.id, imdb: it.imdb, name: it.name, year: it.year, rating: it.rating, genres: [...new Set([...it.genres, ...x.genres])], anime: it.anime, src: 'mood', mood: it.mood };
  }));
  if (items.length && !answered) throw new Error('no details');
  return out.filter((it) => !(it.mood === 'quick' && it.runtime > SHORT));
}
