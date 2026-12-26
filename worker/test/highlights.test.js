// Game highlights (src/highlights.js): which titles are a game, what is asked of YouTube, and what the apps get.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';
import { readTitle, seconds, refreshHighlights } from '../src/highlights.js';

const now = Date.parse('2026-12-24T12:00:00Z'), H = 3600e3;
test('titles: a game, its longer cut, and everything that is neither', () => {
  const r = (t) => readTitle(t, now);
  assert.deepEqual(r('RAPTORS at GRIZZLIES | FULL GAME HIGHLIGHTS | December 23, 2026'), { away: 'TOR', home: 'MEM', longer: false });
  assert.deepEqual(r('HEAT at GRIZZLIES | FULL GAME HIGHLIGHTS'), { away: 'MIA', home: 'MEM', longer: false });
  assert.deepEqual(r('EXTENDED: WARRIORS at GRIZZLIES | FULL GAME HIGHLIGHTS | December 23, 2026'), { away: 'GS', home: 'MEM', longer: true });
  assert.deepEqual(r('GRIZZLIES at 76ERS | FULL GAME HIGHLIGHTS'), { away: 'MEM', home: 'PHI', longer: false });
  assert.deepEqual(r('Memphis Grizzlies vs Portland Trail Blazers Full Game Highlights'), { away: 'MEM', home: 'POR', longer: false });
  for (const t of ['INSANE OT ENDING Trail Blazers at Celtics 👀 | December 23, 2026', 'Final 4:26 INSANE ENDING Pacers at Lakers | December 21, 2026', 'Ja Morant drops 40 on the Raptors!', 'RAPTORS at GRIZZLIES | Final 3 Minutes', 'RAPTORS at GRIZZLIES Game Preview', 'LAKERS at CELTICS | 2010 NBA Finals Game 7', "NBA's Top 10 Plays: Heat at Suns", 'Grizzlies vs Grizzlies', '', null]) assert.equal(r(t), null, String(t));
  assert.equal(seconds('PT16M40S'), 1000); assert.equal(seconds('PT1H2M3S'), 3723); assert.equal(seconds('PT45S'), 45); assert.equal(seconds('junk'), 0);
});

test('no key: nothing is asked, the apps get an empty list', async () => {
  const { env, call } = setup({ YT_FETCH: () => { throw new Error('asked'); } });
  assert.equal(await refreshHighlights(env), 0);
  assert.deepEqual((await call('GET', `/v1/highlights?from=${now - H}&to=${now}`)).body, { read: 0, list: [] });
});

test('the uploads: pages back to what is known, shorts left out, no key in an address, old rows dropped', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const up = (id, title, h) => ({ snippet: { title }, contentDetails: { videoId: id.padEnd(11, '_'), videoPublishedAt: new Date(now - h * H).toISOString() } });
  const pages = { '': { items: [up('mem', 'RAPTORS at GRIZZLIES | FULL GAME HIGHLIGHTS', 8), up('short', 'RAPTORS at GRIZZLIES | FULL GAME HIGHLIGHTS', 8.5)], nextPageToken: 'B' }, B: { items: [up('ext', 'EXTENDED: SUNS at JAZZ | FULL GAME HIGHLIGHTS', 9), up('talk', 'Coach talks', 10)], nextPageToken: 'C' }, C: { items: [up('old', 'HEAT at BULLS', 100)], nextPageToken: 'D' } };
  const asked = [];
  const { env, call } = setup({ YT_KEY: 'k-secret', YT_FETCH: async (u, o) => {
    asked.push(u); assert.equal(o.headers['x-goog-api-key'], 'k-secret');
    const q = new URL(u).searchParams;
    if (u.includes('/playlistItems')) return Response.json(pages[q.get('pageToken') || '']);
    return Response.json({ items: q.get('id').split(',').map((id) => ({ id, contentDetails: { duration: id.startsWith('short') ? 'PT50S' : 'PT16M40S' } })) });
  } });
  await env.DB.prepare('INSERT INTO highlights (id, away, home, at, seconds, longer) VALUES (?, ?, ?, ?, ?, ?)').bind('ancient____', 'MIA', 'CHI', now - 31 * 24 * H, 900, 0).run();
  assert.equal(await refreshHighlights(env), 2);
  assert.equal((await call('GET', `/v1/highlights?from=${now - H}&to=${now}`)).body.read, now, 'when the channel was read');
  assert.equal(asked.length, 4, 'three pages (the third is older than 3 days), one look at the lengths');
  assert.ok(!asked.some((u) => u.includes('k-secret')));
  const all = (await call('GET', `/v1/highlights?from=${now - 48 * H}&to=${now}`)).body.list;
  assert.deepEqual(all.map((x) => [x.id, x.away, x.home, x.longer, x.seconds]), [['ext________', 'PHX', 'UTAH', true, 1000], ['mem________', 'TOR', 'MEM', false, 1000]]);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM highlights').first()).n, 2);
  assert.equal(await refreshHighlights(env), 2, 'again: the same rows, not twice');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM highlights').first()).n, 2);
  for (const q of ['', '?from=1', `?from=${now}&to=${now - 1}`, `?from=${now - 5 * 24 * H}&to=${now}`]) assert.equal((await call('GET', `/v1/highlights${q}`)).status, 400, q);
});

test('YouTube says no: the place is kept, so nothing is missed the next time', async () => {
  const { env } = setup({ YT_KEY: 'k', YT_FETCH: async () => new Response('{}', { status: 403 }) });
  await assert.rejects(refreshHighlights(env), /youtube playlistItems 403/);
  assert.equal(await env.DB.prepare("SELECT value FROM meta WHERE key = 'hl:upto'").first(), null);
});
