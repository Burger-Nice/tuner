// Why a face gets no name (design/ui-v1/who/SPEC.md): for real films and episodes, who is in the cast by their place in the
// billing, who of them the app's list has, who has a photo, and what other free sources would add. Needs the internet, so CI only:
//   node tests/who/cover.js
// The yardstick for a film is the Cast section of its English Wikipedia article (in billing order); for an episode TVmaze's
// cast and guests, and the guests of the season's other episodes.
const { pathToFileURL } = require('url');
const mod = (f) => import(pathToFileURL(require('path').join(__dirname, '../../app/tv/js/who', f)));
const FILMS = 'tt1160419 tt15398776 tt1517268 tt6710474 tt1745960 tt1375666 tt0468569 tt6751668 tt8946378 tt0816692 tt0110912 tt14849194 tt0111161 tt0133093 tt7286456'.split(' ');
const SHOWS = [['tt4955642', 1, 3], ['tt4955642', 2, 4], ['tt4955642', 3, 6], ['tt4955642', 4, 9], ['tt0903747', 3, 7], ['tt0944947', 4, 6], ['tt11280740', 1, 4], ['tt14452776', 2, 6], ['tt7660850', 3, 5], ['tt5875444', 2, 3], ['tt9253284', 1, 10], ['tt2788316', 1, 8], ['tt0386676', 4, 9]];
const AGENT = { 'User-Agent': 'face-match-check/1.0' };
const WP = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&', WD = 'https://query.wikidata.org/sparql?format=json&query=', TM = 'https://api.tvmaze.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
async function polite(url, o = {}) {
  for (let i = 0; ; i++) {
    const w = last + 550 - Date.now(); if (w > 0) await sleep(w);
    last = Date.now();
    const r = await fetch(url, { ...o, headers: { ...AGENT, ...(o.headers || {}) } });
    if ((r.status === 429 || r.status >= 500) && i < 4) { await sleep(Math.min(60, +r.headers.get('retry-after') || 5 * (i + 1)) * 1000); continue; }
    return r;
  }
}
const J = async (u) => { const r = await polite(u, { headers: { Accept: 'application/json, application/sparql-results+json' } }); return r.ok ? r.json() : null; };
const sparql = async (q) => (await J(WD + encodeURIComponent(q)))?.results?.bindings || [];
const flat = (s) => String(s).normalize('NFD').replace(/[^\p{L}]/gu, '').toLowerCase();
const PLACES = [['1-5', 0, 5], ['6-10', 5, 10], ['11-20', 10, 20], ['21-40', 20, 40]];
const sum = {};
const add = (kind, i, o) => { const b = PLACES.find(([, a, z]) => i >= a && i < z)?.[0]; if (!b) return; const s = (sum[`${kind} ${b}`] ||= { people: 0 }); s.people++; for (const [k, v] of Object.entries(o)) s[k] = (s[k] || 0) + (v ? 1 : 0); };

/** Who the article's Cast section lists, in its order: [{ name, page }] */
async function wikiCast(tt) {
  const [b] = await sparql(`SELECT ?a WHERE { ?f wdt:P345 "${tt}" . ?a schema:about ?f ; schema:isPartOf <https://en.wikipedia.org/> } LIMIT 1`);
  const page = b && decodeURIComponent(b.a.value.split('/wiki/')[1]);
  if (!page) return { page: '', list: [] };
  const secs = (await J(`${WP}action=parse&prop=sections&page=${encodeURIComponent(page)}`))?.parse?.sections || [], s = secs.find((x) => /^cast\b/i.test(x.line)) || secs.find((x) => /\bcast\b/i.test(x.line));
  if (!s) return { page, list: [] };
  const text = (await J(`${WP}action=parse&prop=wikitext&section=${s.index}&page=${encodeURIComponent(page)}`))?.parse?.wikitext || '', list = [];
  for (const line of text.split('\n')) {
    if (!/^\s*(\*|\|\s*\[\[|\{\{(?:cast|based))/i.test(line)) continue;
    const m = /\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/.exec(line), head = line.replace(/^\s*[*|]+\s*/, '').split(/ as |:|,| – /)[0];
    const linked = m && line.indexOf(m[0]) < 8, name = linked ? m[2] || m[1].replace(/ \(.*\)$/, '') : head.replace(/[[\]']/g, '').trim();
    if (/^\p{Lu}[\p{L}.'’-]*(?: [\p{L}.'’-]+){1,3}$/u.test(name) && !list.some((x) => x.name === name)) list.push({ name, page: linked ? m[1].trim() : '' });
  }
  return { page, list: list.slice(0, 40) };
}
/** The people behind articles: page -> { q, photo, born, category } */
async function facts(pages) {
  const out = new Map(), want = [...new Set(pages.filter(Boolean))];
  for (let i = 0; i < want.length; i += 40) {
    const some = want.slice(i, i + 40), q = (await J(`${WP}action=query&redirects=1&prop=pageprops&ppprop=wikibase_item&titles=${encodeURIComponent(some.join('|'))}`))?.query || {}, to = new Map([...(q.normalized || []), ...(q.redirects || [])].map((x) => [x.from, x.to]));
    const end = (t) => { let x = t; for (let k = 0; k < 3 && to.has(x); k++) x = to.get(x); return x; }, ids = new Map((q.pages || []).map((p) => [p.title, p.pageprops?.wikibase_item]));
    const got = await sparql(`SELECT ?p ?img ?born ?cat WHERE { VALUES ?p { ${[...ids.values()].filter(Boolean).map((x) => `wd:${x}`).join(' ')} } ?p wdt:P31 wd:Q5 . OPTIONAL { ?p wdt:P18 ?img } OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P373 ?cat } }`), by = new Map();
    for (const b of got) by.set(b.p.value.split('/').pop(), { photo: b.img?.value || '', born: (b.born?.value || '').slice(0, 10), category: b.cat?.value || '' });
    for (const t of some) { const id = ids.get(end(t)); if (id && by.has(id)) out.set(t, { q: id, ...by.get(id) }); }
  }
  return out;
}
/** TVmaze's people of that name with a photo: strict has the same birthday too; loose is the only one of that name */
async function maze(name, born) {
  const l = ((await J(`${TM}/search/people?q=${encodeURIComponent(name)}`)) || []).map((x) => x.person).filter((x) => flat(x.name) === flat(name));
  return { strict: !!born && l.some((x) => x.birthday === born && x.image), loose: l.length === 1 && !!l[0].image && (!l[0].birthday || !born || l[0].birthday === born) };
}
/** Wikidata's one actor of that name with a photo */
async function wikidataActor(p) {
  const l = await sparql(`SELECT ?p ?born WHERE { ?p rdfs:label ${JSON.stringify(p.name)}@en ; wdt:P31 wd:Q5 ; wdt:P106 ?job ; wdt:P18 ?img . VALUES ?job { wd:Q33999 wd:Q10800557 wd:Q10798782 wd:Q2259451 wd:Q245068 } OPTIONAL { ?p wdt:P569 ?born } } LIMIT 5`);
  return new Set(l.map((b) => b.p.value)).size === 1 && (!p.born || !l[0].born || l[0].born.value.slice(0, 10) === p.born);
}

(async () => {
  const { castOf, morePhotos, regulars, useFetch } = await mod('cast.js');
  useFetch((u, o) => polite(u, { headers: o?.headers }));
  const seasons = new Map();
  for (const [id, season, episode] of SHOWS) {
    const c = await castOf({ kind: 'series', imdb: id, season, episode });
    if (!c) { console.log(id, 'no answer'); continue; }
    const own = new Set(c.people.map((p) => flat(p.name))), wd = await castOf({ kind: 'movie', imdb: id }), byName = new Map((wd?.people || []).map((p) => [flat(p.name), p])), bare = [];
    for (const [kind, l] of [['main', c.people.filter((p) => !p.guest)], ['guest', c.people.filter((p) => p.guest)]]) {
      let i = 0;
      for (const p of l) {
        const now = p.photos.length > 0, w = !now && byName.get(flat(p.name))?.photos.length > 0;
        const found = now || w || (await wikidataActor(p));
        add(kind, i++, { now, wikidata: found });
        if (!now) bare.push(`${p.name}${found ? ' (Wikidata has one)' : ''}`);
      }
    }
    // the guests of the season's other episodes: who TVmaze may have left out of this one's list
    const k = `${id}:${season}`;
    if (!seasons.has(k)) {
      const show = await J(`${TM}/lookup/shows?imdb=${id}`), eps = ((show && (await J(`${TM}/shows/${show.id}/episodes`))) || []).filter((e) => e.season === season), all = new Map();
      const per = [];
      for (const e of eps) { const g = (await J(`${TM}/episodes/${e.id}/guestcast`)) || []; per.push(g.length); for (const x of g) if (x.person) { const o = all.get(x.person.id) || { name: x.person.name, photo: !!x.person.image, n: 0 }; o.n++; all.set(x.person.id, o); } }
      seasons.set(k, { per, all: [...all.values()] });
    }
    const s = seasons.get(k), others = s.all.filter((x) => !own.has(flat(x.name))), more = (wd?.people || []).filter((p) => !own.has(flat(p.name)));
    const back = (await regulars({ imdb: id, season, episode })).filter((p) => !own.has(flat(p.name)));
    console.log(JSON.stringify({ id, season, episode, regularsAdded: back.length, from: c.from, main: c.people.filter((p) => !p.guest).map((p) => p.name), guests: c.people.filter((p) => p.guest).map((p) => p.name), withoutPhoto: bare, guestsPerEpisode: s.per, inOtherEpisodes: others.length, recurring: others.filter((x) => x.n > 1).map((x) => `${x.name}${x.photo ? '' : ' (no photo)'}`), wikidataAlsoHas: more.length, ofThemWithPhoto: more.filter((p) => p.photos.length).length }));
  }
  for (const id of FILMS) {
    const c = await castOf({ kind: 'movie', imdb: id }), w = await wikiCast(id);
    if (!c) { console.log(id, 'no answer'); continue; }
    const have = new Map(c.people.map((p, i) => [flat(p.name), { p, i }])), f = await facts(w.list.map((x) => x.page)), gone = [], bare = [];
    let i = 0;
    for (const x of w.list) {
      const h = have.get(flat(x.name)) || [...have.values()].find((v) => v.p.key === f.get(x.page)?.q), at = i++, listed = !!h && h.i < 110;
      let now = listed && h.p.photos.length > 0;
      if (listed && !now) now = ((await morePhotos(h.p)) || []).length > 0;
      const wiki = !!f.get(x.page)?.photo, m = now || wiki ? {} : await maze(x.name, f.get(x.page)?.born || h?.p.born || '');
      add('film', at, { listed, now, wiki: now || wiki, wikiMaze: now || wiki || m.strict, wikiMazeLoose: now || wiki || m.strict || m.loose, category: now || wiki || !!f.get(x.page)?.category, article: !!x.page });
      if (!listed) gone.push(x.name); else if (!now) bare.push(x.name);
    }
    console.log(JSON.stringify({ id, page: w.page, billed: w.list.length, listed: c.people.length, withPhoto: c.people.slice(0, 110).filter((p) => p.photos.length).length, notInList: gone.slice(0, 14), listedWithoutPhoto: bare.slice(0, 14) }));
  }
  for (const [k, s] of Object.entries(sum)) console.log('SUM', k, JSON.stringify(Object.fromEntries(Object.entries(s).map(([a, v]) => [a, a === 'people' ? v : `${Math.round((100 * v) / s.people)}%`]))));
})().catch((e) => { console.error(e); process.exit(1); });
