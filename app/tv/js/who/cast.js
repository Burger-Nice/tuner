// Who is that? who is in a film or an episode, and photos of them (design/ui-v1/who/SPEC.md). Films: Wikidata (its facts
// are free to use, CC0) with the photos of Wikimedia Commons. Series: TVmaze (CC BY-SA, credited on the sheet), which has
// each episode's guests and pictures in the part. Never TMDB: its terms keep its data out of anything that matches faces.
// Asked only when a title is paused or its cast is opened; only the title's IMDb id (or an actor's name) is sent.
// Results: { people: [{ key, name, role, about, imdb, tmdb, photos: [url], guest }], from: 'wikidata' | 'tvmaze' | '' }

const WD = 'https://query.wikidata.org/sparql', TM = 'https://api.tvmaze.com';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let get = async (url, o) => fetch(url, o);
export const useFetch = (f) => { get = f; };   // (the tests)

/** null: it could not be asked (offline, busy); a 404 is an answer: {} */
async function json(url, o = {}, tries = 2) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await get(url, { ...o, signal: AbortSignal.timeout(15000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return {};
      if (r.status !== 429 && r.status < 500) return null;
    } catch { /* again */ }
    if (i + 1 < tries) await wait(2500);
  }
  return null;
}

const QUERY = (tt) => `SELECT ?p ?name ?about ?img ?nm ?tmdb ?born ?died ?role ?part ?ord ?known WHERE {
  ?f wdt:P345 "${tt}" . ?f p:P161 ?s . ?s ps:P161 ?p .
  ?p rdfs:label ?name . FILTER(LANG(?name) IN ("en", "mul"))
  OPTIONAL { ?p schema:description ?about . FILTER(LANG(?about) = "en") }
  OPTIONAL { ?p wdt:P18 ?img } OPTIONAL { ?p wdt:P345 ?nm } OPTIONAL { ?p wdt:P4985 ?tmdb } OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P570 ?died }
  OPTIONAL { ?s pq:P4633 ?role } OPTIONAL { ?s pq:P453 ?c . ?c rdfs:label ?part . FILTER(LANG(?part) = "en") } OPTIONAL { ?s pq:P1545 ?ord } OPTIONAL { ?p wikibase:sitelinks ?known }
} LIMIT 2000`;
// a Commons file at a width Commons keeps ready (other widths are refused or slow)
export const commons = (file, w = 500) => `${String(file).replace(/^http:/, 'https:')}?width=${w}`;

// "American astronaut and lunar explorer (1930–2012)" -> "American astronaut and lunar explorer"
const bare = (s) => String(s || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
/** The same in a line of the list: "American astronaut", "President of the United States". */
export function shortAbout(s, most = 36) {
  let x = bare(s).replace(/\bof the United States(?: of America)?$/, 'of the US').replace(/,? (?:from|since|between|who|known|best known)\b.*$/, '');
  while (x.length > most && /, | and /.test(x)) x = x.replace(/(?:, (?:and )?| and )(?:(?!, | and ).)*$/, '');
  while (x.length > most && x.includes(' ')) x = x.replace(/\s+\S+$/, '');
  return x.replace(/(?:[,\s]+(?:of|the|and|for|in|a|an|to|from))+$/, '');
}
export const aboutOf = (s) => { const x = bare(s); return x && x[0].toUpperCase() + x.slice(1); };
export function wikidataPeople(j) {
  const by = new Map();
  for (const b of j?.results?.bindings || []) {
    const v = (k) => b[k]?.value || '', key = v('p').split('/').pop();
    if (!key || !v('name')) continue;
    if (!by.has(key)) by.set(key, { key, name: v('name'), role: '', imdb: '', tmdb: 0, born: '', photos: [], guest: false, ord: 999, known: 0, at: by.size });
    const p = by.get(key);
    p.role ||= v('role') || v('part');
    p.about ||= aboutOf(v('about'));
    if (/^nm\d+$/.test(v('nm'))) p.imdb ||= v('nm');
    p.tmdb ||= +v('tmdb') || 0;
    p.born ||= v('born').slice(0, 10);
    p.died ||= v('died').slice(0, 10);
    p.known = Math.max(p.known, +v('known') || 0);
    if (+v('ord')) p.ord = Math.min(p.ord, +v('ord'));
    if (v('img') && /\.(jpe?g|png|webp)$/i.test(v('img')) && !p.photos.includes(commons(v('img')))) p.photos.push(commons(v('img')));
  }
  // (few films have the billing order there; otherwise the best known come first: in how many Wikipedias they have a page)
  return [...by.values()].sort((a, b) => a.ord - b.ord || b.known - a.known || a.at - b.at);
}
const pic = (i) => i?.original || i?.medium || '';   // (medium is 210 px wide: too small for a face)
export function mazePeople(main, guests) {
  const by = new Map();
  for (const [l, guest] of [[guests, true], [main, false]]) for (const c of Array.isArray(l) ? l : []) {
    if (!c?.person?.name || c.voice) continue;
    const key = `m${c.person.id}`;
    if (!by.has(key)) by.set(key, { key, name: c.person.name, role: '', imdb: '', tmdb: 0, born: c.person.birthday || '', died: c.person.deathday || '', photos: [], guest });
    const p = by.get(key);
    if (!guest) p.guest = false;
    if (!c.self) p.role ||= c.character?.name || '';
    for (const u of [pic(c.person.image), pic(c.character?.image)]) if (u && !p.photos.includes(u)) p.photos.push(u);
  }
  return [...by.values()].sort((a, b) => a.guest - b.guest);
}

/** kind: 'movie' | 'series'; imdb: the film's or the show's id. null: nobody could be asked. */
export async function castOf({ kind, imdb, season, episode }) {
  if (!/^tt\d+$/.test(imdb || '')) return { people: [], from: '' };
  let missed = false;
  if (kind === 'series') {
    const show = await json(`${TM}/lookup/shows?imdb=${imdb}`);
    if (!show) missed = true;
    else if (show.id) {
      const [main, ep] = await Promise.all([json(`${TM}/shows/${show.id}/cast`), +season > 0 && +episode > 0 ? json(`${TM}/shows/${show.id}/episodebynumber?season=${+season}&number=${+episode}`) : {}]);
      const guests = ep?.id ? await json(`${TM}/episodes/${ep.id}/guestcast`) : [];
      const people = mazePeople(main, guests);
      if (people.length) return { people, from: 'tvmaze', part: !main || !ep || !guests };   // (part: some of it couldn't be asked)
      if (!main) missed = true;
    }
  }
  const j = await json(`${WD}?format=json&query=${encodeURIComponent(QUERY(imdb))}`, { headers: { Accept: 'application/sparql-results+json' } });
  if (!j) return null;
  const people = wikidataPeople(j);
  return people.length || !missed ? { people, from: people.length ? 'wikidata' : '' } : null;
}

const same = (a, b) => a.normalize('NFD').replace(/[^\p{L}]/gu, '').toLowerCase() === b.normalize('NFD').replace(/[^\p{L}]/gu, '').toLowerCase();
/** A photo from TVmaze for someone Wikidata has none of: the same name and the same birthday, or nothing. */
export async function morePhotos(p) {
  if (!p.born || !p.name) return [];
  const l = await json(`${TM}/search/people?q=${encodeURIComponent(p.name)}`, {}, 1);
  const hit = (Array.isArray(l) ? l : []).map((x) => x.person).find((x) => x?.birthday === p.born && same(x.name || '', p.name));
  return hit && pic(hit.image) ? [pic(hit.image)] : [];
}
