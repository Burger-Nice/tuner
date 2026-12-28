// Who is that?: the sums around the face models, and the rule for saying a name (design/ui-v1/who/SPEC.md).
//   node tests/who/engine-test.js            (--write: after a change to engine.js, writes face-math.txt again)
// The TV does the same sums in Java (FaceMath.java); FaceMathTest reads the same face-math.txt, so the two can't drift apart.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const mod = (f) => import(pathToFileURL(path.join(__dirname, '../../app/tv/js/who', f)));
const FILE = path.join(__dirname, 'face-math.txt');
const W = 1000, H = 700;
const PTS = [401.5, 300.25, 498, 320, 440, 372, 395, 410.5, 470, 426];
const SMALL = [100, 100, 122, 98, 111, 112, 103, 121, 120, 120];

function picture() {
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; data[i] = (x * 7 + y * 3) % 256; data[i + 1] = (x + y * 5) % 256; data[i + 2] = (x * y) % 256; data[i + 3] = 255; }
  return { data, width: W, height: H };
}
// what the detector might answer: two faces, the first found twice, and one it isn't sure of
function answers() {
  const out = {};
  for (const s of [8, 16, 32]) { const n = (640 / s) ** 2; out[`cls_${s}`] = new Float32Array(n); out[`obj_${s}`] = new Float32Array(n); out[`bbox_${s}`] = new Float32Array(4 * n); out[`kps_${s}`] = new Float32Array(10 * n); }
  const put = (s, i, c, w, h) => { out[`cls_${s}`][i] = c; out[`obj_${s}`][i] = 1; out[`bbox_${s}`].set([0.5, 0.25, w, h], 4 * i); for (let k = 0; k < 10; k++) out[`kps_${s}`][10 * i + k] = k / 4 - 1; };
  put(16, 410, 0.9, 1.5, 1.75); put(16, 411, 0.8, 1.5, 1.75); put(32, 50, 0.7, 1, 1.25); put(8, 100, 0.2, 1, 1);
  return out;
}
const some = (a) => { const l = []; for (let i = 0; i < 60; i++) l.push(a[(i * 7919) % a.length]); return l; };

(async () => {
  const E = await mod('engine.js'), M = await mod('match.js'), pic = picture();
  const f = E.fit(pic), faces = E.facesOf(answers(), f.kx, f.ky);
  assert.equal(faces.length, 2, 'the same face found twice is one, and an unsure one is none');
  const now = {
    scale: [f.kx, f.ky], fit: some(f.input.filter((_, i) => i % 640 < 640 && Math.floor((i % 409600) / 640) < 448)),
    faces: faces.flatMap((x) => [x.x, x.y, x.w, x.h, x.score, ...x.pts]),
    pose: E.pose(PTS), large: some(E.upright(pic, PTS)), small: some(E.upright(pic, SMALL)), edge: some(E.upright(pic, PTS.map((v, i) => (i % 2 ? v - 300 : v - 400)))),
    unit: [...E.unit(Float32Array.from({ length: 128 }, (_, i) => i - 60))],
  };
  if (process.argv.includes('--write')) fs.writeFileSync(FILE, Object.entries(now).map(([k, l]) => `${k} ${l.map((v) => +v.toFixed(6)).join(' ')}`).join('\n') + '\n');
  for (const line of fs.readFileSync(FILE, 'utf8').trim().split('\n')) {
    const [k, ...l] = line.split(' ');
    assert.equal(now[k].length, l.length, k);
    l.forEach((v, i) => assert.ok(Math.abs(now[k][i] - v) < 1e-3, `${k} ${i}: ${now[k][i]}, was ${v}`));
  }
  // the points land where the model expects them
  const [a, b, tx, ty] = E.pose(PTS);
  assert.ok(Math.hypot(a * PTS[0] - b * PTS[1] + tx - 38.3, b * PTS[0] + a * PTS[1] + ty - 51.7) < 12);

  // the rule for a name: v(cos) is a face that is that close to the first person, w(cos) to the second
  const dir = (...p) => { const v = new Float32Array(128); p.forEach((x, i) => { v[i] = x; }); v[127] = Math.sqrt(Math.max(0, 1 - p.reduce((s, x) => s + x * x, 0))); return v; };
  const one = { key: 'a', vecs: [dir(1)] }, two = { key: 'b', vecs: [dir(0, 1)] }, face = (vec, h = 200) => ({ vec, h });
  const said = (faces2, people = [one, two]) => M.match(faces2, people).map((m) => (m ? `${m.key}${m.sure ? '' : '?'}` : '-')).join(' ');
  assert.equal(said([face(dir(M.SURE + 0.1))]), 'a', 'a clear likeness is named');
  assert.equal(said([face(dir(M.MAYBE - 0.05))]), '-', 'a faint one is not');
  assert.equal(said([face(dir((M.MAYBE + M.SURE) / 2))]), 'a?', 'between the two it says possibly');
  assert.equal(said([face(dir(0.6, 0.6 - M.GAP / 2))]).includes('a '), false);
  assert.notEqual(said([face(dir(0.6, 0.6 - M.GAP / 2))]), 'a', 'two people as close as each other: never said plainly');
  assert.equal(said([face(dir(0.8)), face(dir(0.7))]).split(' ').filter((x) => x.startsWith('a')).length, 1, 'one person is in a picture once');
  assert.equal(said([]), '');

  // who is in it: a film's article fills in who Wikidata leaves out, in billing order
  const C = await mod('cast.js');
  const wiki = `==Plot==\n* [[Not Cast]] as nobody\n== Cast ==\n{{Cast listing|\n* [[Ada Holm]] as [[Reyes (captain)|Captain Reyes]], the leader<ref>x</ref>\n* [[Bo Lind (actor)|Bo Lind]] as The Doctor\n* Eli de la Cruz as Marcus "Red" Hale: a guard\n* '''Additional'''\n* The director appears as a waiter\n* [[Some Film]] as Himself\n}}\n===Notes===\n* [[Fay Moss]] as Ines\n==Production==\n* [[Gil North]] as producer`;
  assert.deepEqual(C.castSection(wiki).map((x) => `${x.name}|${x.page}|${x.role}`), ['Ada Holm|Ada Holm|Captain Reyes', 'Bo Lind|Bo Lind (actor)|The Doctor', 'Eli de la Cruz||Marcus "Red" Hale', 'Some Film|Some Film|Himself', 'Fay Moss|Fay Moss|Ines']);
  assert.deepEqual(C.castSection('no such section'), []);
  const row = (q, name, x = {}) => Object.fromEntries(Object.entries({ p: `http://www.wikidata.org/entity/${q}`, name, ...x }).map(([k, value]) => [k, { value }]));
  const asked = [];
  C.useFetch(async (u) => {
    const q = decodeURIComponent(u); asked.push(q);
    const R = (o, status = 200) => ({ ok: status === 200, status, json: async () => o }), rows = (l) => R({ results: { bindings: l } });
    if (/isPartOf/.test(q)) return rows([{ a: { value: 'https://en.wikipedia.org/wiki/The_Long_Night' } }]);
    if (/VALUES/.test(q)) return rows([row('Q1', 'Ada Holm'), row('Q2', 'Bo Lind', { img: 'http://commons.wikimedia.org/wiki/Special:FilePath/B.jpg' }), row('Q5', 'Fay Moss')]);
    if (/sparql/.test(q)) return rows([row('Q9', 'Zed Only', { known: '3' }), row('Q1', 'Ada Holm', { known: '1' })]);
    if (/prop=wikitext/.test(q)) return R({ parse: { wikitext: wiki } });
    if (/pageprops/.test(q)) return R({ query: { redirects: [{ from: 'Fay Moss', to: 'Fay Moss Smith' }], pages: [['Ada Holm', 'Q1'], ['Bo Lind (actor)', 'Q2'], ['Some Film', 'Q7'], ['Fay Moss Smith', 'Q5']].map(([title, wikibase_item]) => ({ title, pageprops: { wikibase_item } })) } });
    if (/search\/people/.test(q)) return R([{ person: { name: 'Eli De La Cruz', birthday: null, image: { original: 'https://static.tvmaze.com/e.jpg' } } }]);
    return R({}, 404);
  });
  const film = await C.castOf({ kind: 'movie', imdb: 'tt9' });
  assert.deepEqual(film.people.map((p) => `${p.key} ${p.role}`), ['Q1 Captain Reyes', 'Q2 The Doctor', 'nelidelacruz Marcus "Red" Hale', 'Q5 Ines', 'Q9 ']);
  assert.equal(film.part, false);
  assert.deepEqual(await C.morePhotos(film.people[2]), ['https://static.tvmaze.com/e.jpg'], 'the only one of that name');
  assert.deepEqual(await C.morePhotos({ name: 'Eli de la Cruz', born: '1970-01-01' }), ['https://static.tvmaze.com/e.jpg']);
  C.useFetch(async (u) => (/wikipedia/.test(u) && !/sparql/.test(u) ? { ok: false, status: 403 } : /isPartOf/.test(decodeURIComponent(u)) ? { ok: true, json: async () => ({ results: { bindings: [{ a: { value: 'https://en.wikipedia.org/wiki/X' } }] } }) } : { ok: true, json: async () => ({ results: { bindings: [row('Q9', 'Zed Only')] } }) }));
  const less = await C.castOf({ kind: 'movie', imdb: 'tt9' });
  assert.equal(less.people.length === 1 && less.part, true, 'without the article: Wikidata alone, and asked again next time');
  console.log('engine, match and cast: ok');
})().catch((e) => { console.error(e); process.exit(1); });
