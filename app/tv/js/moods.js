// The moods in Movies and Series (design/ui-v1/browse/SPEC.md): lists Rapt works out once a week from what
// has been written about every film and series (scripts/moods/), taught by the ones picked by hand (scripts/moods.txt), which
// also come with the app. Genres and ratings alone can't tell a mood: "well rated, few votes" was next week's blockbuster,
// not a hidden gem. The lists have names, years, IMDb ratings and genres; the picture, length and story of a title are
// Cinemeta's, asked for a page at a time.
import * as AD from './addons.js';
import * as A from './alike.js';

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

// This week's lists (alike.js), or until they are on the device the ones that came with the app
let bundled = null;
async function lists(kind) {
  const d = await A.load();
  if (d) return { t: d[kind].t, moods: d[kind].moods, genres: d.genres };
  bundled ||= await import('./moods-data.js');
  return { t: bundled.data[kind].titles, moods: bundled.data[kind].moods, genres: bundled.genres };
}
const SHORT = 105;   // (Short and good: Cinemeta's length has the last word)
// Every title of a mood, without pictures yet, in the day's order (a new one each day, the same all day; the surest fits
// lean to the front), or the best rated or the newest first
export async function list(kind, key, order = 'popular') {
  const { t, moods, genres } = await lists(kind), day = new Date().toDateString();
  const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822519); return (h ^ (h >>> 13)) >>> 0; };
  const at = moods[key] || [], l = at.map((i) => A.item(kind, t[i], genres, { anime: key === 'anime', mood: key }));
  if (order === 'top') return l.sort((a, b) => b.rating - a.rating);
  if (order === 'new') return l.sort((a, b) => b.year - a.year);
  return l.map((it, i) => [hash(day + it.id) / 2 ** 32 + (0.6 * i) / l.length, it]).sort((a, b) => a[0] - b[0]).map(([, it]) => it);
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
    return { ...x, kind: it.kind, id: it.id, imdb: it.imdb, name: it.name, year: it.year, rating: it.rating, genres: [...new Set([...it.genres, ...x.genres])], anime: it.anime, src: it.src, mood: it.mood };
  }));
  if (items.length && !answered) throw new Error('no details');
  return out.filter((it) => !(it.mood === 'quick' && it.runtime > SHORT));
}
