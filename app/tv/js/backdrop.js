// A backdrop for a title Cinemeta has none for (or that has no IMDb id: a provider copy): TMDB's (with the key), else
// Cinemeta's meta found by name. '' when there is none; null while it is being looked for (done() is called when it lands).
import * as TM from './tmdb.js';
import * as AD from './addons.js';

const backs = new Map();
export function findBackdrop(kind, imdb, name, year, tmdb, done) {
  const k = `${kind}:${imdb || `${name}|${year || ''}`}`;
  const v = backs.get(k);
  if (typeof v === 'string') return v;
  if (v) return null;
  backs.set(k, (async () => {
    let url = '';
    if (TM.hasKey()) {
      try {
        let id = tmdb, type = kind;
        if (!id && imdb) { const f = await TM.findByImdb(imdb); id = f?.tmdb; type = f?.kind || kind; }
        if (id) url = (await TM.details(type, id))?.backdrop || '';
      } catch { /* (the next source) */ }
    }
    if (!url && !imdb && name) {
      const n = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      const hits = await AD.cinemetaSearch(kind, name).catch(() => null);
      const h = (hits || []).find((x) => n(x.name) === n(name) && (!year || !x.year || Math.abs(x.year - year) <= 1));
      if (h) url = (await AD.meta(kind, h.id).catch(() => null))?.background || '';
    }
    backs.set(k, url);
    done?.();
  })().catch(() => backs.set(k, '')));
  return null;
}
