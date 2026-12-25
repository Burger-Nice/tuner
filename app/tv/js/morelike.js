// "More like this", one rule for the three apps: the titles Rapt itself found alike (alike.js), with TMDB's
// recommendations mixed in when there is a key (the ones both name go first); without either, Cinemeta's best of the
// same genre. Never the title itself. -> shelves.js items with their pictures
import * as A from './alike.js';
import * as M from './moods.js';
import * as SH from './shelves.js';
import * as TM from './tmdb.js';

// Items that came without a picture, with Cinemeta's; what has none is left out
export async function pictured(list) {
  const bare = list.filter((x) => !x.poster);
  if (!bare.length) return list;
  const by = new Map((await M.fillIn(bare, SH.fromCinemeta).catch(() => [])).map((x) => [x.imdb, x]));
  return list.map((x) => (x.poster ? x : by.get(x.imdb) || x)).filter((x) => x.poster);
}
// Alike without pictures yet, the closest first
export async function alikeTo(kind, { imdb = '', tmdb = 0 } = {}, ms = 0) {
  const theirs = async () => {
    if (!TM.hasKey()) return [];
    const id = tmdb || (imdb && (await TM.findByImdb(imdb).catch(() => null))?.tmdb);
    return id ? TM.recommendations(kind, id).catch(() => []) : [];
  };
  const [mine, rec] = await Promise.all([A.like(kind, imdb, ms).catch(() => []), theirs()]);
  return A.blend(mine, rec, SH.sameTitle);
}
export async function moreLike(t, { imdb = '', tmdb = 0, genres = [], n = 16 } = {}) {
  const kind = t.kind === 'series' ? 'series' : 'movie';
  let list = await pictured((await alikeTo(kind, { imdb, tmdb }, 8000)).slice(0, n + 4));
  if (!list.length && genres[0]) list = await SH.cinemeta(kind, 'top', { genre: SH.canon(genres[0]) }).catch(() => []);
  return list.filter((x) => x?.poster && (x.imdb || x.id) !== imdb && x.name !== t.name).slice(0, n);
}
