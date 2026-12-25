// IMDb's free datasets (https://developer.imdb.com/non-commercial-datasets/, for personal and non-commercial use), read
// a line at a time: lines('title.basics.tsv.gz', (columns) => …). Used by build-ratings.js and build-moods.js.
const https = require('https');
const http = require('http');
const zlib = require('zlib');
const readline = require('readline');
const BASE = process.env.IMDB_BASE || 'https://datasets.imdbws.com/';
exports.KINDS = { movie: 'm', tvMovie: 'm', tvSeries: 's', tvMiniSeries: 's' };
exports.lines = (file, onLine) => new Promise((resolve, reject) => {
  (BASE.startsWith('http:') ? http : https).get(BASE + file, (res) => {
    if (res.statusCode !== 200) { reject(new Error(`${file}: HTTP ${res.statusCode}`)); res.resume(); return; }
    const gz = res.pipe(zlib.createGunzip());
    res.on('error', reject); gz.on('error', reject);
    const rl = readline.createInterface({ input: gz, crlfDelay: Infinity });
    let first = true;
    rl.on('line', (l) => { if (first) { first = false; return; } onLine(l.split('\t')); });
    rl.on('close', resolve);
  }).on('error', reject);
});
