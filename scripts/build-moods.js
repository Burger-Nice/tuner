// The moods' films and series (scripts/moods.txt, picked by hand) -> app/tv/js/moods-data.js, each checked against the
// ratings file the app uses (IMDb's free datasets, scripts/build-ratings.js): it has to exist there, with its year ± 1.
// Usage: node scripts/build-moods.js <ratings.json>   (the `ratings` release's file)
// A hidden gem is refused when it isn't one: rated under 7 (series 7.4), more than 100,000 votes, or newer than two years.
const fs = require('fs');
const path = require('path');
const { norm } = require('../app/titles.js');
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const YEAR = new Date(d.at).getFullYear(), GEM = { movie: 70, series: 74 }, GEM_VOTES = 100000, FLOOR = 60;
const index = (rows) => { const m = new Map(); for (const r of rows) for (const k of new Set([r[0], r[5]].filter(Boolean))) m.set(k, [...(m.get(k) || []), r]); return m; };
const IX = { movie: index(d.movies), series: index(d.series) };
const titles = { movie: new Map(), series: new Map() }, moods = { movie: {}, series: {} };
let kind, mood;
for (const line of fs.readFileSync(path.join(__dirname, 'moods.txt'), 'utf8').split(/\r?\n/)) {
  if (line.startsWith('## ')) { [kind, mood] = line.slice(3).split(' '); moods[kind][mood] = []; continue; }
  if (!line || line.startsWith('#')) continue;
  const [name, y] = line.split('|'), year = +y;
  const c = (IX[kind].get(norm(name)) || []).filter((r) => Math.abs(r[1] - year) <= 1).sort((a, b) => (b[1] === year) - (a[1] === year) || b[3] - a[3]);
  const r = c[0], out = (why) => console.log(`left out: ${kind} ${mood}: ${line} (${why})`);
  if (!r) { out('not in the ratings file'); continue; }
  if (r[2] < FLOOR) { out(`rated ${r[2] / 10}`); continue; }
  if (mood === 'gem' && (r[2] < GEM[kind] || r[3] > GEM_VOTES || r[1] > YEAR - 2)) { out(`no hidden gem: ${r[2] / 10}, ${r[3]} votes, ${r[1]}`); continue; }
  if (!titles[kind].has(r[6])) titles[kind].set(r[6], [r[6], name, r[1], r[2], r[4]]);
  const at = [...titles[kind].keys()].indexOf(r[6]);
  if (!moods[kind][mood].includes(at)) moods[kind][mood].push(at);
}
const row = (t) => `  ${JSON.stringify(t)},`;
const part = (k) => ` ${k}: { titles: [\n${[...titles[k].values()].map(row).join('\n')}\n ], moods: {\n${Object.entries(moods[k]).map(([m, l]) => `  ${m}: [${l.join(',')}],`).join('\n')}\n } },`;
fs.writeFileSync(path.join(__dirname, '../app/tv/js/moods-data.js'), `// Made by scripts/build-moods.js from scripts/moods.txt: don't edit. titles: [IMDb number, name, year, rating x10, genres]
export const genres = ${JSON.stringify(d.genres)};
export const data = {\n${part('movie')}\n${part('series')}\n};\n`);
for (const k of ['movie', 'series']) console.log(k, Object.entries(moods[k]).map(([m, l]) => `${m} ${l.length}`).join(', '));
