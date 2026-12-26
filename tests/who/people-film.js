// Which film the Apollo 11 portrait stands in for in the "Who is that?" tests (make-media.sh, CI only): the one whose cast on
// Wikidata has most of the three astronauts. Asked for each time, because few films list them and the lists change.
//   node tests/who/people-film.js <out.json>   -> { id, name, year }
const { pathToFileURL } = require('url');
const UA = { 'User-Agent': 'face-match-check/1.0' };
(async () => {
  const { castOf, useFetch } = await import(pathToFileURL(require('path').join(__dirname, '../../app/tv/js/who/cast.js')));
  useFetch((u, o) => fetch(u, { ...o, headers: { ...UA, ...(o?.headers || {}) } }));
  const q = `SELECT ?tt ?t (COUNT(DISTINCT ?p) AS ?n) (COUNT(DISTINCT ?all) AS ?m) (MIN(YEAR(?d)) AS ?y) WHERE {
    VALUES ?name { "Neil Armstrong"@en "Buzz Aldrin"@en "Michael Collins"@en } ?p rdfs:label ?name ; wdt:P106 wd:Q11631 .
    ?f wdt:P161 ?p ; wdt:P161 ?all ; wdt:P345 ?tt ; rdfs:label ?t . FILTER(LANG(?t) = "en") FILTER(STRSTARTS(?tt, "tt")) OPTIONAL { ?f wdt:P577 ?d }
  } GROUP BY ?tt ?t ORDER BY DESC(?n) DESC(?m) LIMIT 8`;
  const r = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { headers: { ...UA, Accept: 'application/sparql-results+json' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`the film could not be asked for: ${r.status}`);
  const l = (await r.json()).results.bindings.map((b) => ({ id: b.tt.value, name: b.t.value, year: b.y?.value || '', crew: +b.n.value, cast: +b.m.value }));
  console.log(l);
  if (!l.length) return;
  require('fs').writeFileSync(process.argv[2], JSON.stringify({ id: l[0].id, name: l[0].name, year: l[0].year }));
  console.log((await castOf({ kind: 'movie', imdb: l[0].id }))?.people.map((p) => `${p.name}${p.photos.length ? '' : ' (no photo)'}`));
})().catch((e) => { console.error(e.message); process.exit(1); });
