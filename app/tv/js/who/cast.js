// Who is that? who is in a film or an episode, and photos of them (design/ui-v1/who/SPEC.md). Films: Wikidata (its facts
// are free to use, CC0) and the Cast section of the English Wikipedia (CC BY-SA, credited: Wikidata leaves many supporting
// actors out), with the photos of Wikimedia Commons. Series: TVmaze (CC BY-SA, credited on the sheet), which has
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

// (who: how ?p is found)
const PEOPLE = (who) => `SELECT ?p ?name ?about ?img ?nm ?tmdb ?born ?died ?role ?part ?ord ?known WHERE {
  ${who}
  ?p rdfs:label ?name . FILTER(LANG(?name) IN ("en", "mul"))
  OPTIONAL { ?p schema:description ?about . FILTER(LANG(?about) = "en") }
  OPTIONAL { ?p wdt:P18 ?img } OPTIONAL { ?p wdt:P345 ?nm } OPTIONAL { ?p wdt:P4985 ?tmdb } OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P570 ?died }
  OPTIONAL { ?s pq:P4633 ?role } OPTIONAL { ?s pq:P453 ?c . ?c rdfs:label ?part . FILTER(LANG(?part) = "en") } OPTIONAL { ?s pq:P1545 ?ord } OPTIONAL { ?p wikibase:sitelinks ?known }
} LIMIT 2000`;
const QUERY = (tt) => PEOPLE(`?f wdt:P345 "${tt}" . ?f p:P161 ?s . ?s ps:P161 ?p .`);
const ask = (q, tries) => json(`${WD}?format=json&query=${encodeURIComponent(q)}`, { headers: { Accept: 'application/sparql-results+json' } }, tries);
// a Commons file at a width Commons keeps ready (other widths are refused or slow)
export const commons = (file, w = 500) => `${String(file).replace(/^http:/, 'https:')}?width=${w}`;

// "American astronaut and lunar explorer (1930–2012)" -> "American astronaut and lunar explorer"
const bare = (s) => String(s || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
/** The same in a line of the list: "American astronaut", "President of the US". */
export function shortAbout(s, most = 36) {
  let x = bare(s).replace(/,? (?:from|since|between|who|known|best known)\b.*$/, '').replace(/\bof the United States(?: of America)?$/, 'of the US');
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
  const [j, w] = await Promise.all([ask(QUERY(imdb)), kind === 'series' ? [] : billed(imdb)]);
  if (!j) return null;
  const people = withBilled(wikidataPeople(j), w || []);
  return people.length || !missed ? { people, from: people.length ? 'wikidata' : '', part: !w } : null;
}

const flat = (s) => String(s || '').normalize('NFD').replace(/[^\p{L}]/gu, '').toLowerCase(), same = (a, b) => flat(a) === flat(b);

// ---------- a film's cast as its Wikipedia article has it ----------
const plain = (s) => s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, '').replace(/\{\{[^{}]*\}\}/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, '$1').replace(/'{2,}|<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
const NAME = /^\p{Lu}[\p{L}.'’-]*(?: (?:\p{Lu}[\p{L}.'’-]*|de|da|di|del|der|den|la|le|el|van|von|bin|al|y))* (?:\p{Lu}|al-|d')[\p{L}.'’-]*$/u;
/** The Cast section's lines, in billing order: [{ name, page, role }]. Only lines that start with a name. */
export function castSection(text) {
  const m = /^==\s*(?:Voice )?Cast\b[^=\n]*==\s*$/im.exec(text || '');
  if (!m) return [];
  const from = text.slice(m.index + m[0].length), end = from.search(/^==[^=]/m), out = [];
  for (const line of (end < 0 ? from : from.slice(0, end)).split('\n')) {
    if (!/^\s*\*(?!\*)/.test(line)) continue;
    const l = line.replace(/^\s*\*\s*/, '').replace(/^'{2,}/, ''), link = /^\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/.exec(l), words = plain(l), cut = / as (?:an? |the )?/.exec(words);
    const name = (link ? link[2] || link[1].replace(/ \([^)]*\)$/, '') : cut ? words.slice(0, cut.index) : '').trim();
    if (!name || (!link && !NAME.test(name)) || out.some((x) => x.name === name)) continue;
    const role = cut ? words.slice(cut.index + 4).split(/[,:;(–]| - |\. /)[0].trim() : '';
    out.push({ name, page: link ? link[1].trim().replace(/_/g, ' ') : '', role: role.length <= 48 ? role : '' });
  }
  return out.slice(0, 60);
}
const WP = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&';
/** [person as wikidataPeople has them, with their part], in billing order; [] without an article; null: it couldn't be asked */
async function billed(tt) {
  const a = await ask(`SELECT ?a WHERE { ?f wdt:P345 "${tt}" . ?a schema:about ?f ; schema:isPartOf <https://en.wikipedia.org/> } LIMIT 1`, 1);
  if (!a) return null;
  const page = a.results?.bindings?.[0]?.a?.value.split('/wiki/')[1];
  if (!page) return [];
  const t = await json(`${WP}action=parse&prop=wikitext&redirects=1&page=${page}`, {}, 1);
  if (!t) return null;
  const list = castSection(t.parse?.wikitext), pages = list.map((x) => x.page).filter(Boolean), ids = new Map();
  if (!list.length) return [];
  for (let i = 0; i < pages.length; i += 50) {
    const q = (await json(`${WP}action=query&redirects=1&prop=pageprops&ppprop=wikibase_item&titles=${encodeURIComponent(pages.slice(i, i + 50).join('|'))}`, {}, 1))?.query;
    if (!q) return null;
    const to = new Map([...(q.normalized || []), ...(q.redirects || [])].map((x) => [x.from, x.to])), item = new Map((q.pages || []).map((p) => [p.title, p.pageprops?.wikibase_item]));
    for (const p of pages.slice(i, i + 50)) { let x = p; for (let k = 0; k < 3 && to.has(x); k++) x = to.get(x); if (item.get(x)) ids.set(p, item.get(x)); }
  }
  const j = ids.size ? await ask(PEOPLE(`VALUES ?p { ${[...new Set(ids.values())].map((x) => `wd:${x}`).join(' ')} } ?p wdt:P31 wd:Q5 .`), 1) : {};
  if (!j) return null;
  const by = new Map(wikidataPeople(j).map((p) => [p.key, p]));
  return list.map((x) => {
    const p = by.get(ids.get(x.page));
    if (p) return { ...p, name: p.name || x.name, role: x.role };
    // (a name without an article of its own; a link that isn't a person is a part, not an actor)
    return x.page && ids.has(x.page) ? null : { key: `n${flat(x.name)}`, name: x.name, role: x.role, imdb: '', tmdb: 0, born: '', photos: [], guest: false };
  }).filter(Boolean);
}
/** Wikidata's cast with the article's: the billing first, then who only Wikidata has. */
export function withBilled(people, list) {
  const left = new Map(people.map((p) => [p.key, p])), out = [];
  for (const w of list) {
    const p = left.get(w.key) || [...left.values()].find((x) => same(x.name, w.name));
    if (p) { left.delete(p.key); out.push({ ...p, role: p.role || w.role }); } else if (!out.some((x) => x.key === w.key || same(x.name, w.name))) out.push(w);
  }
  return [...out, ...left.values()];
}

/** Who comes back in a series' season though TVmaze doesn't list them in this episode: only a recognised face brings them up. */
export async function regulars({ imdb, season, episode }) {
  const show = +season > 0 && await json(`${TM}/lookup/shows?imdb=${imdb}`);
  const s = show?.id && (await json(`${TM}/shows/${show.id}/seasons`, {}, 1));
  const id = Array.isArray(s) && s.find((x) => x.number === +season)?.id, eps = id ? await json(`${TM}/seasons/${id}/episodes?embed=guestcast`, {}, 1) : null;
  if (!Array.isArray(eps)) return [];
  const n = new Map(), all = [], own = eps.find((e) => e.number === +episode)?._embedded?.guestcast?.length;
  for (const e of eps) for (const c of e._embedded?.guestcast || []) if (c?.person) { if (!n.has(c.person.id)) all.push(c); n.set(c.person.id, (n.get(c.person.id) || 0) + 1); }
  const often = all.filter((c) => n.get(c.person.id) > 1 || !own).sort((a, b) => n.get(b.person.id) - n.get(a.person.id));   // (nobody listed for this one: anybody of the season's)
  return mazePeople([], often).filter((p) => p.photos.length).slice(0, 40);
}

/** A photo from TVmaze for someone without one: the same name and birthday, or the only one of that name when a birthday isn't known. null: it couldn't be asked. */
export async function morePhotos(p) {
  if (!p.name || /^m\d/.test(p.key || '')) return [];   // (TVmaze's own people have what it has)
  const l = await json(`${TM}/search/people?q=${encodeURIComponent(p.name)}`, {}, 1);
  if (!l) return null;
  const by = (Array.isArray(l) ? l : []).map((x) => x.person).filter((x) => same(x?.name, p.name));
  const hit = (p.born && by.find((x) => x.birthday === p.born)) || (by.length === 1 && !(p.born && by[0].birthday) ? by[0] : null);
  return hit && pic(hit.image) ? [pic(hit.image)] : [];
}
