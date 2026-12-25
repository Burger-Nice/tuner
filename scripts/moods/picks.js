// The hand-picked moods as IMDb numbers, for the Python side.  node scripts/moods/picks.js <out>
const fs = require('fs'), path = require('path');
const { data } = new Function(`${fs.readFileSync(path.join(__dirname, '../../app/tv/js/moods-data.js'), 'utf8').replace(/^export /gm, '')}\nreturn { data };`)();
const out = { moods: {}, names: {} };
for (const k of ['movie', 'series']) {
  out[k] = data[k].titles.map((t) => t[0]);
  out.names[k] = Object.fromEntries(data[k].titles.map((t) => [t[0], t[1]]));
  out.moods[k] = Object.fromEntries(Object.entries(data[k].moods).map(([m, l]) => [m, l.map((i) => data[k].titles[i][0])]));
}
fs.writeFileSync(process.argv[2], JSON.stringify(out));
