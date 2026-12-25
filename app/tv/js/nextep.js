// What comes after an episode, for the title pages, the player's queue and Up next (tests/nextep-test.js). An episode is
// anything with season and ep: a provider's episode, a title page's stand-in for an add-on's, or a title's row
// ({ season, ep, prov, vid, soon }). Two entries with one season and number are one episode (a provider's second copy of
// it, or the provider's and the add-ons' under different names).
const soonOf = (x) => !!(x.soon || x._row?.soon);
const kindOf = (x) => (x.prov || (x.url && !x._row) ? 'prov' : 'vid');
export const sameEp = (a, b) => +a.season === +b.season && +a.ep === +b.ep;
// in watching order: the seasons, then Specials
const order = (a, b) => (+a.season === 0) - (+b.season === 0) || +a.season - +b.season || +a.ep - +b.ep;

// The one after at (its season and number are enough) in list, any order: null when it is the last one that is out
// (Specials follow only a special), undefined when the list doesn't have at.
export function episodeAfter(list, at) {
  if (!list.some((x) => sameEp(x, at))) return undefined;
  const rest = list.filter((x) => order(x, at) > 0 && (+x.season > 0 || +at.season === 0)).sort(order);
  const twins = rest.filter((x) => sameEp(x, rest[0])), out = twins.filter((x) => !soonOf(x));
  return out.find((x) => kindOf(x) === kindOf(at)) || out[0] || null;
}
// at and everything after it, each episode once
export function episodesFrom(list, at) {
  const out = [at];
  for (let x = at; (x = episodeAfter(list, x));) out.push(x);
  return out;
}
// The provider's episodes from row on that can be lined up at once: up to where the provider lacks one the add-ons have
export function providerRun(rows, row) {
  const out = [];
  for (const r of episodesFrom(rows, row)) {
    const p = r.prov || rows.find((x) => x.prov && sameEp(x, r))?.prov;
    if (!p) break;
    out.push(p);
  }
  return out;
}
