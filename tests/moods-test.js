// The hand-picked moods (scripts/moods.txt → app/tv/js/moods-data.js): every list is long enough and up to date with
// moods.txt, and a hidden gem is one: well rated, not widely seen, not new.  node tests/moods-test.js
const fs = require('fs'), path = require('path');
const at = (f) => path.join(__dirname, '..', f);
const { data } = new Function(`${fs.readFileSync(at('app/tv/js/moods-data.js'), 'utf8').replace(/^export /gm, '')}\nreturn { data };`)();
let failed = 0;
const check = (n, ok, x = '') => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${x ? ` - ${x}` : ''}`); if (!ok) failed++; };
for (const kind of ['movie', 'series']) {
  const { titles, moods } = data[kind], of = (k) => moods[k].map((i) => titles[i]);
  check(`${kind}: every mood has 60 titles or more`, Object.keys(moods).every((k) => moods[k].length >= 60), Object.entries(moods).map(([k, l]) => `${k} ${l.length}`).join(', '));
  check(`${kind}: no title twice in a mood`, Object.values(moods).every((l) => new Set(l).size === l.length));
  check(`${kind}: nothing rated under 6`, titles.every((t) => t[3] >= 60));
  const floor = kind === 'movie' ? 70 : 74, bad = of('gem').filter((t) => t[3] < floor || t[2] > 2024 || /^(Dune|Moana)/.test(t[1]));
  check(`${kind}: hidden gems are well rated and not new`, !bad.length, bad.map((t) => t[1]).join(', '));
}
const listed = fs.readFileSync(at('scripts/moods.txt'), 'utf8').split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3).trim());
check('the same moods as moods.txt', listed.length === 20 && listed.every((s) => { const [k, m] = s.split(' '); return !!data[k].moods[m]; }), String(listed.length));
process.exit(failed ? 1 : 0);
