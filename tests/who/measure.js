// How often "Who is that?" names the right actor, on real pictures (design/ui-v1/who/SPEC.md, "Measured"). Needs the
// internet, ffmpeg and the models (node scripts/fetch-faces.js), so it runs on CI, not with the other tests:
//   node tests/who/measure.js <out.json> [casts | trailers | cover]     (the two halves can run side by side; each stops after 35 minutes
//   with what it has)
// SMALL=<model.onnx> also runs that face model on the same pictures and reports both side by side (`compare`);
// SHARD=0/6 takes every sixth trailer film (each machine is let through by Wikimedia at its own pace).
// 1. trailers: frames of old film trailers on Wikimedia Commons, whose file names say who is in them, against the film's cast
// 2. shows: TVmaze's pictures of actors in the part, against the photos of the show's whole cast (that picture left out)
// 3. films: the same pictures against the casts of newer films; strangers: people who are not in the film
// 4. how much of each cast has a photo at all
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const root = path.join(__dirname, '../..');
const mod = (f) => import(pathToFileURL(path.join(root, 'app/tv/js/who', f)));
const FILMS = 'tt1160419 tt15398776 tt1517268 tt6710474 tt1745960 tt1375666 tt0468569 tt6751668 tt8946378 tt0816692 tt0110912 tt14849194 tt17279496 tt16426418 tt31193180 tt9218128 tt20215234 tt0111161 tt0133093 tt7286456'.split(' ');
const SHOWS = 'tt0903747 tt0944947 tt11280740 tt14452776 tt7660850 tt5875444 tt3581920 tt9253284 tt2788316 tt0386676 tt11198330 tt13406094 tt31938062 tt7366338 tt12637874 tt2356777 tt3032476 tt4574334'.split(' ');
const UA = { 'User-Agent': 'face-match-check/1.0' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
const PART = process.argv[3] || '', UNTIL = Date.now() + 35 * 60e3, late = () => Date.now() > UNTIL;
async function polite(url, o = {}) {
  for (let i = 0; ; i++) {
    const w = last + 550 - Date.now(); if (w > 0) await sleep(w);
    last = Date.now();
    const r = await fetch(url, { ...o, headers: { ...UA, ...(o.headers || {}) } });
    if ((r.status === 429 || r.status >= 500) && i < 3) { await sleep(Math.min(60, +r.headers.get('retry-after') || 5 * (i + 1)) * 1000); continue; }
    return r;
  }
}
const count = {};
const tally = (k) => { count[k] = (count[k] || 0) + 1; };

(async () => {
  const { engine } = await mod('engine.js'), { castOf, morePhotos, useFetch } = await mod('cast.js'), { near } = await mod('match.js');
  useFetch((u, o) => polite(u, { headers: o?.headers }));
  const O = await import(pathToFileURL(path.join(root, 'node_modules/onnxruntime-web/dist/ort.node.min.mjs')));
  const ort = O.default ?? O;
  ort.env.wasm.numThreads = 1;
  const model = (n) => new Uint8Array(fs.readFileSync(path.join(root, 'vendor/faces', n)));
  const E = await engine(ort, model('yunet.onnx'), model('sface.onnx'));
  const small = process.env.SMALL ? new Uint8Array(fs.readFileSync(process.env.SMALL)) : null;
  const E2 = small ? await engine(ort, model('yunet.onnx'), small) : null;
  const took = [0, 0];
  const [shard, shards] = (process.env.SHARD || '0/1').split('/').map(Number);
  const cache = new Map();
  const kept = new Map();   // (a still is looked at twice: as it is, and softened)
  async function bytes(url) {
    if (kept.has(url)) return kept.get(url);
    const r = await polite(url);
    if (!r.ok) tally(`http ${r.status} ${new URL(url).host}`);
    const b = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
    if (kept.size > 40) kept.delete(kept.keys().next().value);
    kept.set(url, b);
    return b;
  }
  // the faces of a picture on the web (`soft`: the height of its face; the picture is shrunk until that face is 90 px high
  // and blown up again, as a small or blurred face in a film): [] when it has none, null when it could not be had
  async function faces(url, soft = false) {
    const key = `${soft} ${url}`;
    if (cache.has(key)) return cache.get(key);
    let out = null;
    try {
      const b = await bytes(url);
      if (b) {
        const size = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', '-'], { input: b, stdio: ['pipe', 'pipe', 'ignore'] }).toString().trim().split('\n')[0].split(',').map(Number);
        const k = Math.min(1, 1920 / Math.max(size[0], size[1])), w = Math.round(size[0] * k), h = Math.round(size[1] * k);
        const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', '-', '-frames:v', '1', '-vf', soft ? `scale=${Math.max(2, Math.round(w * 90 / Math.max(90, soft)))}:-1,scale=${w}:${h}` : `scale=${w}:${h}`, '-pix_fmt', 'rgba', '-f', 'rawvideo', '-'], { input: b, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'ignore'] });
        const t0 = performance.now();
        out = await E.look({ data: raw, width: w, height: h });
        if (E2) {
          const t1 = performance.now(), o2 = await E2.look({ data: raw, width: w, height: h }), t2 = performance.now();
          if (o2.length !== out.length) throw new Error('the two models saw different faces');   // (the finder is the same)
          out.forEach((x, i) => { x.vec2 = o2[i].vec; });
          took[0] += t1 - t0; took[1] += t2 - t1;
        }
        tally(`picture ${out.length ? 'with a face' : 'without a face'}`);
      }
    } catch (e) { tally(`error ${e.name} ${String(e.message).slice(0, 60)}`); }
    cache.set(key, out);
    return out;
  }
  // a cast member's numbers: the largest face of each photo; a photo with two faces of like size says nothing
  async function gallery(people) {
    const g = [];
    for (const p of people) {
      const vecs = [];
      for (const u of p.photos) {
        const f = await faces(u);
        if (f?.length && !(f[1] && f[1].h > f[0].h * 0.6)) vecs.push(f[0]);
      }
      g.push({ key: p.key, name: p.name, vecs });
    }
    return g;
  }
  const rows = [];
  function score(who, f, g, v) {
    const l = g.filter((p) => p.vecs.length).map((p) => ({ key: p.key, name: p.name, s: Math.max(...p.vecs.map((x) => near(x[v], f[v]))) })).sort((a, b) => b.s - a.s);
    return l.length ? { has: l.some((x) => x.key === who.key), ok: l[0].key === who.key, top: l[0].name, s: +l[0].s.toFixed(3), gap: +(l[0].s - (l[1]?.s ?? 0)).toFixed(3), own: +(l.find((x) => x.key === who.key)?.s ?? 0).toFixed(3), n: l.length } : null;
  }
  function judge(set, title, who, f, g) {
    const now = score(who, f, g, 'vec');
    if (now) rows.push({ set, title, who: who.name, h: Math.round(f.h), ...now, ...(E2 ? { small: score(who, f, g, 'vec2') } : {}) });
  }
  const cover = [], casts = {};
  for (const [kind, ids] of [['movie', FILMS], ['series', SHOWS]]) for (const id of PART === 'trailers' ? [] : ids) {
    if (late()) break;
    const c = await castOf({ kind, imdb: id, season: 1, episode: 1 });
    if (!c) { tally(`no cast ${id}`); continue; }
    const people = c.people.slice(0, 40);
    let filled = 0;
    if (kind === 'movie') for (const p of people.slice(0, 20)) if (!p.photos.length) { p.photos = await morePhotos(p); if (p.photos.length) filled++; }
    casts[id] = { kind, people, from: c.from };
    cover.push({ id, kind, from: c.from, cast: c.people.length, first10: people.slice(0, 10).filter((p) => p.photos.length).length, first20: people.slice(0, 20).filter((p) => p.photos.length).length, filled, names: people.slice(0, 8).map((p) => p.name) });
    console.log(JSON.stringify(cover[cover.length - 1]));
  }
  if (PART === 'cover') return;   // (only what is known of each cast)
  // 2. shows: a picture in the part, against the show's portraits
  const parts = new Map();   // the person's name -> pictures in a part
  for (const [id, c] of Object.entries(casts)) if (c.from === 'tvmaze' && !late()) {
    const g = await gallery(c.people.map((p) => ({ ...p, photos: p.photos.slice(0, 1) })));
    for (const p of c.people) for (const u of p.photos.slice(1)) {
      const f = await faces(u);
      if (f?.length !== 1) continue;
      judge('shows', id, p, f[0], g);
      if (E2) { const q = await faces(u, f[0].h); if (q?.length === 1) judge('shows, soft', id, p, q[0], g); }
      parts.set(p.name, [...(parts.get(p.name) || []), u]);
    }
  }
  // 3. films: pictures of the same people in shows, against the film's cast
  for (const [id, c] of Object.entries(casts)) if (c.kind === 'movie' && !late()) {
    const g = await gallery(c.people), own = new Set(c.people.map((p) => p.name));
    for (const p of c.people) for (const u of parts.get(p.name) || []) { const f = await faces(u); if (f?.length === 1) judge('films', id, p, f[0], g); }
    let n = 0;   // (someone who isn't in the film must get no name)
    for (const [name, us] of parts) if (!own.has(name) && n++ < 60) { const f = await faces(us[0]); if (f?.length === 1) judge('strangers', id, { key: '-', name }, f[0], g); }
  }
  // 1. trailers
  const seen = new Map();
  for (let off = 0; off < 1000 && PART !== 'casts'; off += 50) {
    const r = await polite(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=50&gsroffset=${off}&gsrsearch=${encodeURIComponent('intitle:trailer intitle:in filetype:bitmap')}&prop=imageinfo&iiprop=url|size&iiurlwidth=960`);
    if (!r.ok) { tally(`commons ${r.status}`); break; }
    const pages = Object.values((await r.json())?.query?.pages || {});
    if (!pages.length) break;
    for (const p of pages) {
      const m = /^File:(.+?) in (.+?)[ (]*(?:film |movie )?trailer/i.exec(p.title.replace(/_/g, ' '));
      if (!m || / and |,|&/.test(m[1])) continue;
      const film = m[2].trim(), i = p.imageinfo?.[0];
      if (film && i) { if (!seen.has(film)) seen.set(film, []); seen.get(film).push({ who: m[1], url: i.thumburl || i.url }); }
    }
  }
  console.log('trailers:', seen.size, 'films');
  let films = 0, nth = 0;
  for (const [film, shots] of seen) {
    if (nth++ % shards !== shard) continue;
    if (films >= 90 || late()) break;
    const r = await polite(`https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&type=item&limit=7&search=${encodeURIComponent(film)}`);
    const ids = r.ok ? ((await r.json()).search || []).filter((x) => /film/i.test(x.description || '')).map((x) => x.id) : [];
    let done = false;
    for (const q of ids) {
      if (done) break;
      const e = await polite(`https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&entity=${q}&property=P345`);
      const tt = e.ok ? (await e.json()).claims?.P345?.[0]?.mainsnak?.datavalue?.value : '';
      const c = tt ? await castOf({ kind: 'movie', imdb: tt }) : null;
      if (!c?.people.length) continue;
      const known = shots.map((s) => ({ ...s, p: c.people.find((p) => p.name.toLowerCase() === s.who.toLowerCase()) })).filter((s) => s.p);
      if (!known.length) continue;
      done = true; films++;
      const lower = film.toLowerCase();
      // (a photo from this very film would make the test too easy)
      const g = await gallery(c.people.slice(0, 30).map((p) => ({ ...p, photos: p.photos.filter((u) => !decodeURIComponent(u).replace(/_/g, ' ').toLowerCase().includes(lower) && !/trailer/i.test(u)) })));
      for (const s of known.slice(0, 4)) { const f = await faces(s.url); if (f?.length === 1) judge('trailers', film, s.p, f[0], g); }
    }
  }
  console.log('stopped early:', late());
  const sum = {};
  for (const set of ['trailers', 'shows', 'films', 'strangers']) {
    const l = rows.filter((x) => x.set === set);
    sum[set] = { faces: l.length, photo: l.filter((x) => x.has).length };
    for (const t of [0.25, 0.3, 0.33, 0.363, 0.4, 0.42, 0.45, 0.5]) for (const gap of [0, 0.06, 0.1]) {
      const said = l.filter((x) => x.s >= t && x.gap >= gap);
      sum[set][`${t}/${gap}`] = `${said.length} said, ${said.filter((x) => !x.ok).length} wrong, ${said.filter((x) => x.ok).length} right`;
    }
  }
  // as the app decides it (match.js): named plainly, 'Possibly', or nobody
  const compare = {};
  if (E2) for (const set of new Set(rows.map((x) => x.set))) {
    const l = rows.filter((x) => x.set === set);
    const say = (get) => { const o = { plain: 0, plainWrong: 0, maybe: 0, maybeWrong: 0 }; for (const x of l) { const r = get(x); if (r.s < 0.363 || r.gap < 0.06) continue; const k = r.s >= 0.45 ? 'plain' : 'maybe'; o[k]++; if (!r.ok) o[`${k}Wrong`]++; } return o; };
    compare[set] = { faces: l.length, now: say((x) => x), small: say((x) => x.small) };
  }
  const size = E2 ? { bytes: small.length, sha256: require('crypto').createHash('sha256').update(small).digest('hex'), msNow: Math.round(took[0]), msSmall: Math.round(took[1]) } : undefined;
  if (E2) console.log('COMPARE', JSON.stringify({ size, compare }));
  fs.writeFileSync(process.argv[2] || 'measure.json', JSON.stringify({ cover, count, sum, compare, size, rows }, null, 1));
  console.log(JSON.stringify({ count, sum }, null, 1));
  for (const x of rows.filter((x) => x.s >= 0.33 && !x.ok)) console.log(JSON.stringify(x));
})().catch((e) => { console.error(e); process.exit(1); });
