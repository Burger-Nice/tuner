// Break mode's rules (design/ui-v1/break-mode/SPEC.md), nothing of the page in them: is the broadcaster's score bar on the
// picture, does ESPN say the game has stopped, and so is this a break. The TV has the same in BreakWatch.java: a change
// here goes there too (tests/breakwatch-test.js and BreakWatchTest play the same made-up broadcast through both).

export const W = 320, H = 180;              // a look: the picture's brightness at this size
const EDGE = 36;                            // a difference across a point that makes it an edge
const STABLE = 30, CAP = 60;                // looks it takes to trust an edge, and the most one is trusted
const CELL = 8, CW = W / CELL, CH = Math.ceil(H / CELL);
const MIN_PX = 110, MIN_W = 5, MAX_H = 9;   // the bar: enough edges, at least 40 px wide and at most 72 high
export const ON = 0.55, OFF = 0.3;

/** Brightness at W x H from RGBA pixels of that size. */
export function gray(rgba) {
  const g = new Uint8Array(W * H);
  for (let i = 0, k = 0; k < g.length; i += 4, k++) g[k] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
  return g;
}

/**
 * Finds the score bar without knowing any broadcaster's: it is the one wide thing whose edges stay put while everything
 * around them moves. Learned while the game is played; then each look says how much of it is there.
 */
export class Bar {
  constructor() { this.reset(); }
  reset() { this.dir = new Uint8Array(W * H); this.trust = new Uint8Array(W * H); this.last = null; this.mask = null; this.n = 0; }
  get known() { return !!this.mask; }

  /** The way each point's edge runs: 0 none, 1 to 4 (brighter right, left, below, above). */
  static edges(g, out) {
    out.fill(0);
    for (let y = 2; y < H - 2; y++) for (let x = 2, i = y * W + 2; x < W - 2; x++, i++) {
      const dx = g[i + 1] - g[i - 1], dy = g[i + W] - g[i - W], ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax + ay >= EDGE) out[i] = ax >= ay ? (dx > 0 ? 1 : 2) : dy > 0 ? 3 : 4;
    }
    return out;
  }

  /** A look: true the bar is there, false it's gone, null can't say. learn: the game is on, as far as anyone knows. */
  look(g, learn) {
    const e = Bar.edges(g, this.now ||= new Uint8Array(W * H));
    let share = -1;
    if (this.mask) { let hit = 0; for (const i of this.mask) if (e[i] === this.dir[i]) hit++; share = hit / this.mask.length; }
    this.share = share;
    // (learned only from a picture that moves: a still one is all edges that stay. Once known, only while it's there, or a
    // long break would wear it away)
    if (learn && (share < 0 || share >= ON) && this.moved(g)) {
      const { dir, trust } = this;
      for (let i = 0; i < e.length; i++) {
        if (e[i] && e[i] === dir[i]) { if (trust[i] < CAP) trust[i]++; }
        else if (trust[i] > 1) trust[i] -= 2;
        else { trust[i] = e[i] ? 1 : 0; dir[i] = e[i]; }
      }
      if (++this.n % 5 === 0 && (!this.mask || this.n % 60 === 0)) this.mask = this.find() || this.mask;
    }
    return share < 0 ? null : share >= ON ? true : share <= OFF ? false : null;
  }
  moved(g) {
    const l = this.last;
    let n = 0, all = 0;
    if (l) for (let i = 0; i < g.length; i += 7) { all++; if (Math.abs(g[i] - l[i]) > 12) n++; }
    if (l && n < all * 0.08) return false;
    this.last = g;
    return !!l;
  }
  /** The trusted edges, grouped where they touch; the biggest group with a score bar's shape. */
  find() {
    const { trust } = this, cells = new Uint16Array(CW * CH), group = new Int16Array(CW * CH).fill(-1);
    for (let i = 0; i < trust.length; i++) if (trust[i] >= STABLE) cells[((i / W / CELL) | 0) * CW + (((i % W) / CELL) | 0)]++;
    let best = -1, most = 0, id = 0;
    for (let c = 0; c < cells.length; c++) {
      if (cells[c] < 3 || group[c] >= 0) continue;
      let px = 0, x0 = CW, x1 = 0, y0 = CH, y1 = 0;
      const todo = [c];
      group[c] = id;
      while (todo.length) {
        const k = todo.pop(), x = k % CW, y = (k / CW) | 0;
        px += cells[k]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (let v = Math.max(0, y - 1); v <= Math.min(CH - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(CW - 1, x + 1); u++) {
          const q = v * CW + u;
          if (cells[q] >= 3 && group[q] < 0) { group[q] = id; todo.push(q); }
        }
      }
      if (px >= MIN_PX && x1 - x0 + 1 >= MIN_W && y1 - y0 + 1 <= MAX_H && px > most) { most = px; best = id; }
      id++;
    }
    if (best < 0) return null;
    const out = [];
    for (let i = 0; i < trust.length; i++) if (trust[i] >= STABLE && group[((i / W / CELL) | 0) * CW + (((i % W) / CELL) | 0)] === best) out.push(i);
    return out;
  }
}

// ---------- ESPN's side: plays in game order, { text, at (ms), period, away, home } ----------
const STOP = /timeout|^end of|end of the .*(quarter|half|overtime|period)/i;
const NOTHING = /enters the game|challenge|review|delay of game|ejected/i;   // (typed in while the clock stands)
const ended = (p) => p.period >= 4 && /^end/i.test(p.text) && p.away != null && +p.away !== +p.home;   // (the final buzzer: no play comes after it)
const isStop = (p) => STOP.test(p.text) && !NOTHING.test(p.text) && !ended(p);

/**
 * Has the game stopped at the moment on the picture? { stop, next }: the stop that covers it, or the first play after the
 * last stop. at: that moment; slack: how unsure it is (ms). Both ends are generous: the score bar has the other say.
 */
export function stopAt(plays, at, slack) {
  let stop = null, next = null;
  for (const p of plays || []) {
    if (!p.at) continue;
    if (isStop(p)) { if (p.at <= at + slack && (!stop || p.at >= stop.at)) { stop = p; next = null; } }
    else if (stop && !next && p.at > stop.at + 5000 && !NOTHING.test(p.text)) next = p;
  }
  return { stop: stop && (!next || next.at >= at - slack) ? stop : null, next };
}
/** The points each side scored between the stop before and this one: [away, home], or null. */
export function runBefore(plays, stop) {
  let from = null, last = null, was = '';
  for (const p of plays || []) { if (p === stop) break; if (isStop(p) && last) { from = last; was = /timeout/i.test(p.text) ? 'timeout' : 'period'; } if (p.away != null && p.home != null) last = p; }
  if (!stop || !last) return null;
  const a = +last.away - +(from?.away || 0), h = +last.home - +(from?.home || 0);
  return a >= 0 && h >= 0 ? { away: a, home: h, start: !from, was } : null;
}
/** Who scored most in that run, up to three: [{ name: 'T. Jerome', points }]. The names are the plays' own first words. */
export function scorersBefore(plays, stop) {
  let run = [], next = false, total = 0;
  for (const p of plays || []) {
    if (p === stop) break;
    if (isStop(p)) next = true;
    else if (next && p.away != null && p.home != null) { run = []; next = false; }
    if (p.away == null || p.home == null) continue;
    const n = +p.away + +p.home - total, who = p.scoring && /^(.+?) makes /.exec(p.text || '')?.[1];
    total = +p.away + +p.home;
    if (who && n > 0) { const x = run.find((y) => y.who === who); if (x) x.points += n; else run.push({ who, points: n, team: p.team || '' }); }
  }
  return stop ? run.sort((a, b) => b.points - a.points).slice(0, 3).map((x) => ({ name: x.who.replace(/^(\S)\S*\s+/, '$1. '), points: x.points, team: x.team })) : [];
}
/** The run in words: "Grizzlies 17–14 since the last timeout". '' when nobody scored. */
export function runText(r, away, home) {
  if (!r || !(r.away + r.home)) return '';
  const n = `${Math.max(r.away, r.home)}–${Math.min(r.away, r.home)}`;
  return `${r.away === r.home ? n : `${r.away > r.home ? away : home} ${n}`} ${r.start ? 'so far' : r.was === 'timeout' ? 'since the last timeout' : 'this quarter'}`;
}
/** The lead through the game until the stop: { pts: [[second, away − home]…], end, away, home: the biggest leads }, or null. */
export function leadBefore(plays, stop) {
  const pts = [[0, 0]], sec = (p) => { const c = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(p.clock || ''), n = p.period; return c && n ? (n < 5 ? n * 720 : 2880 + (n - 4) * 300) - ((+c[1] || 0) * 60 + +c[2]) : null; };
  let end = 0, away = 0, home = 0;
  for (const p of plays || []) {
    const t = sec(p);
    if (t != null) end = Math.max(end, t);
    if (p === stop) break;
    if (t == null || p.away == null || p.home == null) continue;
    const d = +p.away - +p.home;
    if (d !== pts[pts.length - 1][1]) pts.push([end, d]);
    away = Math.max(away, d); home = Math.max(home, -d);
  }
  return stop && pts.length > 1 ? { pts, end, away, home } : null;
}
/** What kind of break it is: "Warriors timeout", "Halftime". */
export function stopName(p) {
  const t = p?.text || '';
  if (/timeout/i.test(t)) { const who = /^(.+?)\s+(?:full |short |regular |\S*20\S*(?: second| sec\.?)? )?timeout/i.exec(t)?.[1]; return who && !/official|tv|media|mandatory/i.test(who) ? `${who} timeout` : 'Timeout'; }
  if (!isStop(p || { text: '' })) return 'Break';
  return p.period === 2 ? 'Halftime' : p.period > 4 ? 'End of overtime' : p.period ? `End of Q${p.period}` : 'Break';
}
/** ESPN has had the game going again for 45 s longer than any doubt about the moment on the picture. */
export const resumedAt = ({ stop, next }, at, slack) => !stop && !!next && next.at < at - slack - 45000;
export const SLACK = { synced: 15000, guess: 75000 };

/** When to go quiet and when to come back. Times are a clock in ms that only runs forward. */
export class Break {
  constructor() { this.reset(); }
  reset() { this.on = false; this.waved = false; this.goneAt = null; this.blindAt = null; this.since = 0; this.last = 0; }
  /** He took the game back himself: not again until the bar has been seen. */
  wave() { this.on = false; this.waved = true; }
  /**
   * After each look: 'in' the break starts, 'out' it ends, 'lost' it ends because the bar should have been back (learn it
   * again), or ''. seen: Bar.look's answer; stopped: ESPN agrees; synced: its moment is matched, not guessed;
   * resumed: ESPN has had the game going again for a while.
   */
  step(now, { seen, stopped, synced, resumed }) {
    if (now - this.last > 5000) this.goneAt = null;   // (no looks for a while, as when paused: how long the bar has been gone isn't known)
    this.last = now;
    if (seen === true) { const was = this.on; this.reset(); return was ? 'out' : ''; }
    if (this.on) {
      if (seen === null) { this.blindAt ??= now; if (now - this.blindAt > 20000) { this.wave(); return 'lost'; } } else this.blindAt = null;
      if (resumed || now - this.since > 25 * 60e3) { this.wave(); return 'lost'; }
      return '';
    }
    if (seen === null) return '';
    this.goneAt ??= now;
    if (this.waved) return '';
    // a replay hides the bar too: ESPN's word makes it a break in seconds, without it only a long absence does
    if (now - this.goneAt < (stopped ? (synced ? 3000 : 8000) : 40000) || (resumed && !stopped)) return '';
    this.on = true; this.since = now; this.blindAt = null;
    return 'in';
  }
}
