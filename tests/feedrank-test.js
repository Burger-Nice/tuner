// node tests/feedrank-test.js: which channels carry a game, and in what order (app/tv/js/feedrank.js, app/nba.js)
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');
global.window = global;
require('../app/nba.js');
(async () => {
  const { fit, otherDay, eventChannel, order } = await import(pathToFileURL(path.join(__dirname, '../app/tv/js/feedrank.js')));
  const NBA = global.NBA;
  const g = { away: { abbr: 'MEM' }, home: { abbr: 'UTAH' }, state: 'in', date: Date.parse('2026-12-24T01:00:00Z') };   // (23 Dec, 8 PM in New York)
  const t = (want, name, o) => assert.strictEqual(fit(NBA, name, g, o), want, `${name} -> ${fit(NBA, name, g, o)}, not ${want}`);
  // named for the game
  t(3, 'NBA 03: Memphis Grizzlies @ Utah Jazz');
  t(3, 'US (NBA 7) | Grizzlies vs Jazz | 8:00 PM ET');
  t(3, 'NBA: Memphis at Utah');
  t(3, 'Memphis @ Utah', { group: 'US | NBA GAMES' });
  // the name is still another game's
  t(0, 'NBA 03: Memphis Grizzlies @ Los Angeles Lakers');
  t(0, 'NBA 03: Memphis @ Denver');
  t(0, 'NBA 04: Suns @ Kings');
  // another sport, league, or a repeat
  t(0, 'Memphis @ Utah', { group: 'US | SPORTS', sporty: true });
  t(0, 'NCAA Basketball: Memphis @ Utah');
  t(0, 'NHL: Utah @ Memphis');
  t(0, 'NBA G League: Memphis @ Utah');
  t(0, 'NBA Replay: Grizzlies @ Jazz');
  // the team's own channel
  t(2, 'US: Memphis Grizzlies HD');
  t(2, 'NBA: Utah Jazz 4K');
  t(1, 'Jazz TV', { sporty: true });
  t(0, 'Mezzo Live Jazz');
  // dates
  assert(!otherDay('NBA 03: Grizzlies @ Jazz 12/23 8 PM', g.date));
  assert(!otherDay('NBA 03: Grizzlies @ Jazz 24.12', g.date));
  assert(!otherDay('NBA 03: Grizzlies @ Jazz (Dec 23)', g.date));
  assert(otherDay('NBA 03: Grizzlies @ Jazz 2026-12-21', g.date));
  assert(otherDay('NBA 03: Grizzlies @ Jazz Dec 26', g.date));
  assert(!otherDay('NBA 24/7 HD', g.date) && !otherDay('NBA 03: Grizzlies @ Jazz', g.date));
  // a channel that is another game each night
  for (const n of ['NBA 03', 'US: NBA League Pass 7 HD', 'NBA 03: Lakers @ Suns', 'Game 12']) assert(eventChannel(NBA, n), n);
  for (const n of ['US: ESPN HD', 'US: FanDuel Sports Southeast', 'Memphis Grizzlies', 'NBA TV 4K']) assert(!eventChannel(NBA, n), n);
  // the right game before the best picture; what worked first, what failed last
  const f = (id, tier, q) => ({ ch: { id }, tier, q });
  const list = [f('team4k', 2, 4), f('hd', 3, 2), f('fhd', 3, 3), f('sd', 3, 1)];
  const ids = (m) => order(list, m).map((x) => x.ch.id).join(' ');
  assert.strictEqual(ids(), 'fhd hd sd team4k');
  assert.strictEqual(ids({ ok: 'sd', bad: new Set(['fhd']) }), 'sd hd team4k fhd');
  console.log('feedrank: ok');
})().catch((e) => { console.error(e); process.exit(1); });
