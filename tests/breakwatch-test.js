// node tests/breakwatch-test.js: Break mode's rules (app/tv/js/breakwatch.js) on a made-up broadcast: a busy moving
// picture with a score bar whose digits change, replays without it, ads with their own still text, a channel's logo that
// never leaves. BreakWatchTest.java makes the same pictures.
const path = require('path');
(async () => {
  const { Bar, Break, W, H, stopAt, resumedAt, runBefore, scorersBefore, runText, leadBefore, stopName, SLACK } = await import(path.join(__dirname, '../app/tv/js/breakwatch.js'));
  let bad = 0;
  const ok = (n, v, more = '') => { console.log(v ? '  ok ' : 'FAIL ', n, more); if (!v) bad++; };
  // a small generator both languages can run
  const rnd = (seed) => { let s = seed | 0; return () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s >> 8; }; };
  const box = (g, x, y, w, h, v) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j * W + i] = v; };
  const text = (g, x, y, n, seed, v) => { const r = rnd(seed); for (let k = 0; k < n; k++) for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) if (r() % 2) g[(y + j) * W + x + k * 6 + i] = v; };
  // kind: 'game' | 'replay' | 'ad'; t: the second
  const frame = (kind, t, o = {}) => {
    const g = new Uint8Array(W * H), r = rnd(t * 7919 + 13);
    for (let k = 0; k < 90; k++) box(g, r() % (W - 60), r() % (H - 40), 10 + (r() % 50), 6 + (r() % 34), r() % 256);
    if (kind === 'game') { box(g, 108, 148, 104, 18, 20); box(g, 108, 148, 104, 1, 210); box(g, 150, 149, 24, 16, 5); text(g, 112, 153, 3, 1, 235); text(g, 192, 153, 3, 2, 235); text(g, 134, 153, 2, 100 + (t >> 5), 235); text(g, 176, 153, 2, 200 + (t >> 5), 235); text(g, 152, 153, 3, 300 + t, 235); }
    if (kind === 'ad') { box(g, 60, 120, 200, 40, 250); text(g, 70, 136, 24, 900 + (t >> 4), 20); }
    if (o.logo) { box(g, 270, 12, 30, 14, 240); text(g, 274, 16, 3, 5, 10); }
    return g;
  };
  // plays what `kinds` says ([kind, seconds]…), a look a second; -> the second of each thing that happened
  const run = (kinds, o = {}) => {
    const b = new Bar(), k = new Break(), out = [];
    let t = 0;
    for (const [kind, n] of kinds) for (let i = 0; i < n; i++, t++) {
      const stopped = o.stopped?.(t) ?? false, seen = b.look(frame(kind, t, o), !stopped);
      if (!b.known) continue;
      const e = k.step(t * 1000, { seen, stopped, synced: o.synced ?? true, resumed: o.resumed?.(t) ?? false });
      if (e) out.push(`${e}@${t}`);
      if (e === 'lost') b.reset();
      if (o.wave === t) k.wave();
    }
    out.known = b.known;
    return out;
  };
  const is = (n, got, want) => ok(n, got.join(' ') === want, got.join(' ') || 'nothing');
  const during = (a, b) => (t) => t >= a && t < b;
  is('a break: quiet after 3 s, back at once', run([['game', 60], ['ad', 90], ['game', 30]], { stopped: during(60, 150) }), 'in@63 out@150');
  is('not synced: 8 s', run([['game', 60], ['ad', 90], ['game', 30]], { stopped: during(60, 150), synced: false }), 'in@68 out@150');
  is('replays during play are left alone', run([['game', 60], ['replay', 9], ['game', 20], ['replay', 25], ['game', 20]]), '');
  is('ESPN silent: only after 40 s', run([['game', 60], ['ad', 90], ['game', 10]]), 'in@100 out@150');
  is('a channel logo that stays doesn\'t hide the ads', run([['game', 60], ['ad', 60], ['game', 10]], { stopped: during(60, 120), logo: true }), 'in@63 out@120');
  is('taken back by him: not again in the same break', run([['game', 60], ['ad', 90], ['game', 20], ['ad', 30], ['game', 5]], { stopped: (t) => during(60, 150)(t) || during(170, 200)(t), wave: 70 }), 'in@63 in@173 out@200');
  is('play goes on without the bar: the game comes back anyway', run([['game', 60], ['ad', 90]], { stopped: during(60, 100), resumed: (t) => t >= 130 }), 'in@63 lost@130');
  ok('nothing learned from ads', !run([['ad', 120]], { stopped: () => true }).known);
  { const b = new Bar(), f = frame('game', 1); for (let i = 0; i < 120; i++) b.look(f, true); ok('nothing learned from a still picture', !b.known); }
  { // the same numbers as BreakWatchTest: the two finders must agree to the point
    const b = new Bar(); for (let t = 0; t < 60; t++) b.look(frame('game', t), true);
    ok('the bar is found where it is', b.mask.every((i) => { const x = i % W, y = (i / W) | 0; return x >= 104 && x < 216 && y >= 144 && y < 170; }), `${b.mask.length} points`);
    const FIX = 409; ok('as many points as on the TV (BreakWatchTest)', b.mask.length === FIX, String(b.mask.length));
  }

  // ESPN's plays: the real ones from the sample game
  const d = require('./fixtures/espn/summary-401909850.json');
  const plays = d.plays.map((p) => ({ text: p.text || '', period: p.period?.number || 0, clock: p.clock?.displayValue || '', away: p.awayScore, home: p.homeScore, scoring: !!p.scoringPlay, at: Date.parse(p.wallclock) || 0 }));
  const at = (iso, add = 0) => Date.parse(iso) + add * 1000;
  const S = SLACK.synced;
  ok('a timeout is a stop', stopName(stopAt(plays, at('2026-10-24T02:27:15Z', 60), S).stop).endsWith(' timeout'), stopName(stopAt(plays, at('2026-10-24T02:27:15Z', 60), S).stop));
  ok('halftime is a stop, all of it', stopName(stopAt(plays, at('2026-10-24T03:23:58Z', 600), S).stop) === 'Halftime');
  { const end = { text: 'End of the 4th Quarter', at: 1e12, period: 4, away: 101, home: 99 };
    ok('the final buzzer is no break, the one before overtime is', !stopAt([end], 1e12 + 5000, S).stop && !!stopAt([{ ...end, home: 101 }], 1e12 + 5000, S).stop);
    const k = new Break(), gone = { seen: false, stopped: false, synced: true }; k.step(1000, gone); k.step(2000, gone);
    ok('a pause in the looks: the wait starts over', k.step(90000, gone) === ''); }
  ok('the end of the first quarter', stopName(stopAt(plays, at('2026-10-24T02:44:15Z', 60), S).stop) === 'End of Q1');
  let live = 0, stops = 0; for (let t = plays[0].at; t < at('2026-10-24T03:23:00Z'); t += 5000) (stopAt(plays, t, S).stop ? stops++ : live++);
  ok('most of the half is play', live > stops * 1.5, `${live} : ${stops}`);
  const q1 = stopAt(plays, at('2026-10-24T02:44:15Z', 60), S).stop, r = runBefore(plays, q1);
  ok('the run before a stop adds up', r && r.away + r.home > 0 && r.away + r.home < 60 && !r.start, JSON.stringify(r));
  const first = plays.find((x) => /timeout/i.test(x.text));
  const who = scorersBefore(plays, q1); ok('who scored in it: three at most, most first, no more than the run', who.length === 3 && who[0].points >= who[1].points && who.reduce((n, x) => n + x.points, 0) <= r.away + r.home && /^\S\. /.test(who[0].name), JSON.stringify(who));
  { const l = leadBefore(plays, q1), e = plays[plays.indexOf(q1) - 1]; ok('the lead through the quarter', l.end === 720 && l.pts[l.pts.length - 1][1] === e.away - e.home && l.pts.every(([t, d], i) => (!i || t >= l.pts[i - 1][0]) && d <= l.away && -d <= l.home), JSON.stringify([l.end, l.away, l.home, l.pts.length])); }
  ok('the run in words', runText({ away: 14, home: 17, was: 'timeout' }, 'A', 'B') === 'B 17–14 since the last timeout' && runText({ away: 14, home: 17, was: 'period' }, 'A', 'B') === 'B 17–14 this quarter' && runText({ away: 5, home: 5, start: true }, 'A', 'B') === '5–5 so far' && runText({ away: 0, home: 0 }, 'A', 'B') === '');
  ok('nobody\'s timeout', stopName({ text: 'Official Timeout' }) === 'Timeout' && stopName({ text: 'Warriors Full timeout' }) === 'Warriors timeout' && stopName({ text: 'Lakers timeout' }) === 'Lakers timeout');
  ok('the first stop counts from tip-off', runBefore(plays, first).start === true, JSON.stringify(runBefore(plays, first)));
  ok('resumed: only well after play went on', !resumedAt({ stop: null, next: { at: 0 } }, 50000, 15000) && resumedAt({ stop: null, next: { at: 0 } }, 70000, 15000));
  process.exit(bad ? 1 : 0);
})();
