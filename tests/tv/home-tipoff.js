// Home on a game night before tip-off (Biggi's photo, 29 Dec 2026): Spurs at Grizzlies in 2 h 49 min, on a channel with
// a long name. No text may leave its box or be cut mid-letter, the first row's cards show their pictures, nothing is
// said twice, and everything on the Marquee keeps to the safe area.
// Run: node tests/tv/drive.js <out> home-tipoff
const fs = require('fs'), path = require('path');
const HC = require('./home-common.js');
const setup = require('./catchup-lib.js');
const F = path.resolve(__dirname, '../fixtures/espn');
const AT = '2026-10-26T22:11:00Z', T = HC.T;
// the schedule's Jazz game, turned into Spurs at Grizzlies
function board() {
  const s = JSON.parse(fs.readFileSync(`${F}/schedule-29.json`, 'utf8')), all = JSON.stringify(s) + fs.readFileSync(`${F}/scoreboard.json`, 'utf8');
  const e = s.events.find((x) => x.id === setup.JAZZ), c = e.competitions[0];
  const mem = c.competitors.find((x) => x.team.abbreviation === 'MEM'), other = c.competitors.find((x) => x !== mem);
  const swap = JSON.parse(JSON.stringify(other.team).replace(/Utah/g, 'San Antonio').replace(/Jazz/g, 'Spurs').replace(/UTAH|UTA/g, 'SA').replace(/utah/g, 'sa'));
  swap.id = '24'; other.team = swap; other.id = '24'; other.homeAway = 'away'; mem.homeAway = 'home';
  other.records = [{ summary: '28-6' }]; mem.records = [{ summary: '22-12' }];
  c.competitors = [mem, other];
  c.broadcasts = [{ names: ['NBA League Pass'] }];
  e.date = c.date = '2026-10-27T01:00Z';
  e.status = c.status = { type: { state: 'pre', completed: false, shortDetail: 'Scheduled' }, period: 0, displayClock: '0:00' };
  void all;
  return { e, s };
}
module.exports = async (ctx) => {
  const { p, shot, key } = ctx, { check } = HC, ev = (f, a) => p.evaluate(f, a);
  await HC(ctx, { at: AT, shield: 'mine' });
  const cors = { 'Access-Control-Allow-Origin': '*' }, { e, s } = board();
  const shows = ['severance', 'sunny', 'office', 'studio', 'narcos'].map((x) => T.bySlug(x)).filter(Boolean);
  await setup(ctx, { at: AT, state: 'pre', account: null });
  await p.route('**/espn/teams/*/schedule', (r) => r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(s) }));
  await p.route('**/espn/scoreboard*', (r) => r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ leagues: [], day: { date: '2026-10-26' }, events: [e] }) }));
  await ev(({ shows, H, at }) => {
    const pre = `a:${JSON.parse(localStorage.getItem('tuner.accounts'))[0].id}:`, pr = {};
    shows.forEach((x, k) => { const id = `${x.imdb}:2:${3 + k}`; pr[`episode:${id}`] = { t: 900 + k * 300, d: 3000, at: Date.parse(at) - (k + 1) * 3600e3, item: { kind: 'episode', id, name: 'Episode', season: 2, ep: 3 + k, seriesId: x.imdb, seriesName: x.name, imdbSeries: x.imdb, still: `${H}/tmdb-img/original/${['severance-bg', 'studio-still', 'slowhorses-still', 'breakingbad-still', 'bear-still'][k]}.jpg`, poster: '', year: String(x.year || '') } }; });
    localStorage.setItem(`tuner.${pre}progress`, JSON.stringify(pr));
    localStorage.removeItem('tuner.nba:today');
  }, { shows, H: HC.H, at: AT });
  // (the crests come from ESPN, which a test machine may not reach)
  const art = path.resolve(__dirname, '../../design/ui-v1');
  await p.route('**/a.espncdn.com/**', (r) => { const m = r.request().url().match(/\/(mem|sa)\.png/i); return m ? r.fulfill({ contentType: 'image/png', headers: cors, path: m[1].toLowerCase() === 'mem' ? `${art}/home-final/art/mem.png` : `${art}/nba-pages/img/logo-${process.env.SA || 'SA'}.png` }) : r.abort(); });
  if (process.env.QUIET) await ev(() => { const s = JSON.parse(localStorage.getItem('tuner.settings')); s.gameNight = 'quiet'; localStorage.setItem('tuner.settings', JSON.stringify(s)); });
  const names = (process.env.CHANNEL ? [process.env.CHANNEL] : ['Super League Plus 03: San Antonio Spurs at Memphis Grizzlies', 'ESPN', 'Viaplay Sports Premium Extra 12 HD']);
  for (const [i, name] of names.entries()) {
    await p.reload(); await p.waitForTimeout(3500);
    await ev(() => window.__tunerTest.go('home'));
    for (let k = 0; k < 20 && !(await ev(() => document.querySelector('[data-screen="home"] .hf-e[data-key="line:game"]'))); k++) await p.waitForTimeout(400);
    await ev(async (name) => { const G = await import('/tv/js/games.js'), g = G.myGame(), C = await import('/tv/js/catalog.js'), S = await import('/tv/js/state.js'); await C.ensure('live'); const ch = C.catalog.live.items.find((x) => !x._sep); ch.name = name; G.setTeamChannel?.('MEM', ch.id); G.markFeed(g.id, ch.id, true); C.catalog.live = { ...C.catalog.live }; await G.findFeeds(g); S.emit('nba'); }, name);
    await p.waitForTimeout(2500);
    console.log((await HC.lineup(p)).join('\n'));
    // each box and the text in it
    const bad = await ev(() => {
      const out = [], root = document.querySelector('[data-screen="home"]');
      const vis = (n) => n.offsetParent && getComputedStyle(n).visibility !== 'hidden';
      for (const n of root.querySelectorAll('.hf-e.on .meta, .hf-e.on .big, .hf-e.on .hint, .hf-field.vis .hf-tip *, .hf-field.vis .hf-score *, .hf-field.vis .hf-crest .n *, .hf-peek .rt')) {
        if (!vis(n)) continue;
        if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline') out.push(`cut: ${n.className || n.tagName} "${n.textContent}"`);
        const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
        if (n.textContent.trim() && (b.right > 913 || b.left < 47)) out.push(`outside the safe area: "${n.textContent}" ${Math.round(b.left)}-${Math.round(b.right)}`);
      }
      const pl = root.querySelector('.hf-field.vis .plate'), s = pl?.querySelector('.s');
      if (pl && s && s.getBoundingClientRect().right > pl.getBoundingClientRect().right - 8) out.push('the plate is narrower than its words');
      // nothing written over: the lines clear of the away team's panel, the score clear of the clock
      const on = root.querySelector('.hf-score .chip')?.getBoundingClientRect(), box = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); };
      for (const n of root.querySelectorAll('.hf-e:not(.on) small')) { const b = box(n), edge = 576 - (b.bottom * 0.2126); if (b.right > edge - 10) out.push(`over the panel: "${n.textContent}" ${Math.round(b.right)} > ${Math.round(edge)}`); }
      for (const n of root.querySelectorAll('.hf-score em')) { const b = box(n); if (b.right > on.left + 6 && b.left < on.right - 6 && b.bottom - 12 > on.top) out.push(`the score touches the clock: ${n.textContent}`); }
      return out;
    });
    check(`"${name}": nothing cut or outside its box`, !bad.length, bad.join(' ; '));
    const words = await ev(() => document.querySelector('[data-screen="home"] .hf-mq').innerText + (document.querySelector('[data-screen="home"] .hf-field.vis')?.innerText || ''));
    check('tip-off is said once', (words.match(/tip-off|tips off/gi) || []).length === 1, String(words.match(/.*tips?.off.*/gi)));
    const pics = await ev(() => [...document.querySelectorAll('[data-screen="home"] .hf-peek .cards>span')].slice(0, 4).map((c) => !!c.querySelector('img')?.naturalWidth || !!c.textContent.trim()));
    check('the peek\'s cards show what they are', pics.length > 0 && pics.every(Boolean), JSON.stringify(pics));
    await shot(`tipoff-${i + 1}`);
  }
};
