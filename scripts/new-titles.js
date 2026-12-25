// What the moods' rules look at, for the films and series since 2024 (scripts/build-moods.js): from IMDb's free datasets.
// Usage: node scripts/new-titles.js <ratings.json> <out file>
// Rows: [IMDb number, name, year, rating x10, votes, genres, minutes, countries it has a title in, languages of its titles in India]
const fs = require('fs');
const { lines } = require('./imdb-data.js');
const [, , ratings, out] = process.argv, SINCE = 2024;
(async () => {
  const d = JSON.parse(fs.readFileSync(ratings, 'utf8')), res = { at: d.at, movie: [], series: [] }, by = new Map();
  for (const [k, rows] of [['movie', d.movies], ['series', d.series]]) for (const r of rows) if (r[1] >= SINCE) { const t = [r[6], '', r[1], r[2], r[3], r[4].map((g) => d.genres[g]), 0, new Set(), new Set()]; by.set(`tt${String(r[6]).padStart(7, '0')}`, t); res[k].push(t); }
  await lines('title.basics.tsv.gz', ([id, , primary, , , , , min]) => { const t = by.get(id); if (t) { t[1] = primary; t[6] = +min || 0; } });
  await lines('title.akas.tsv.gz', ([id, , , region, lang]) => { const t = by.get(id); if (t && region && region !== '\\N') { t[7].add(region); if (region === 'IN' && lang !== '\\N') t[8].add(lang); } });
  for (const k of ['movie', 'series']) for (const t of res[k]) { t[7] = t[7].size; t[8] = [...t[8]].join(); }
  fs.writeFileSync(out, JSON.stringify(res));
  console.log(`${res.movie.length} films and ${res.series.length} series since ${SINCE}`);
})().catch((e) => { console.error(e); process.exit(1); });
