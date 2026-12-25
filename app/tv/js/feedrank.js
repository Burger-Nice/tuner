// Which channels carry a game, and in what order. Plain functions, no screen: tested by tests/feedrank-test.js.
// Providers keep a set of numbered channels ("NBA 03: Grizzlies @ Jazz") that are renamed for each game or made when it
// starts, so a name can be yesterday's, and a channel that is listed can be dead. The right game comes before the best
// picture; a 4K channel that may not have the game never goes before an HD one that is named for it.

const NBAISH = /\bnba\b|basketball|league pass/i;
const OTHER = /\b(nhl|nfl|mlb|mls|ncaa\w*|cfb|hockey|football|soccer|baseball|cricket|rugby|tennis|ufc|ipl|college|euroleague)\b/i;
const NEVER = /\bwnba\b|\bg[- ]?league\b|summer league|\bncaa\w*/i;
const OLD = /\b(replays?|rerun|re-?air|encore|classics?|highlights?|condensed)\b|\((r|replay)\)/i;
const VERSUS = /\s(@|at|vs?\.?|x|-|–)\s/i;

// How surely a text (a channel's name, or what its guide says is on) is game g:
// 3 both teams · 2 one of the teams, and basketball · 1 a nickname alone on a sports channel · 0 not it, or another game.
export function fit(NBA, text, g, { group = '', sporty = false } = {}) {
  if (!text || !g || NEVER.test(text) || OLD.test(text)) return 0;
  const nba = /\bnba\b/i.test(text) || /\bnba\b/i.test(group);
  if (!nba && (OTHER.test(text) || OTHER.test(group))) return 0;
  const { named, cities } = NBA.teamsIn(text), mine = [g.away.abbr, g.home.abbr];
  // another team in it: yesterday's game still in the name, or another of tonight's
  if (named.some((t) => !mine.includes(t)) || (VERSUS.test(text) && cities.some((t) => !mine.includes(t)))) return 0;
  const byName = named.filter((t) => mine.includes(t)), byCity = cities.filter((t) => mine.includes(t));
  const nbaish = nba || NBAISH.test(text) || NBAISH.test(group);
  if (byName.length + byCity.length === 2) return nbaish || byName.length ? 3 : 0;   // (two cities alone can be any sport)
  if (byName.length) return nbaish || NBA.team(byName[0]).cityRe?.test(text) ? 2 : sporty ? 1 : 0;
  return byCity.length && nbaish ? 2 : 0;
}

// The name carries a date, and it isn't the game's (in US time, UTC or here). "24/7" and "1/2" are no dates.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function otherDay(text, at) {
  const found = [], s = String(text || '');
  let m;
  if ((m = /\b20\d\d-(\d\d)-(\d\d)\b/.exec(s))) found.push([+m[1], +m[2]]);
  else if ((m = /\b(\d{1,2})[/.](\d{1,2})(?:[/.](?:20)?\d\d)?\b/.exec(s)) && !/^(24\/7|1\/2|50\/60|7\.1|5\.1)$/.test(m[0])) found.push([+m[1], +m[2]], [+m[2], +m[1]]);
  else if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})\b/i.exec(s))) found.push([MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]]);
  else if ((m = /\b(\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.exec(s))) found.push([MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]]);
  const real = found.filter(([mo, d]) => mo >= 1 && mo <= 12 && d >= 1 && d <= 31);
  if (!real.length) return false;
  const days = ['America/New_York', 'America/Los_Angeles', 'UTC', undefined].map((timeZone) => {
    const p = new Intl.DateTimeFormat('en-US', { month: 'numeric', day: 'numeric', ...(timeZone ? { timeZone } : {}) }).formatToParts(new Date(at));
    return `${p.find((x) => x.type === 'month').value}/${p.find((x) => x.type === 'day').value}`;
  });
  return !real.some(([mo, d]) => days.includes(`${mo}/${d}`));
}

// A channel that is a different game each night ("NBA 03", "NBA 03: Lakers @ Suns"): a pick of it lasts one game.
export function eventChannel(NBA, name) {
  const { named, cities } = NBA.teamsIn(name);
  return named.length + cities.length > 1 || /\b(nba|league pass|game|event|ppv)\b[^a-z\d]*\d{1,3}\b/i.test(name || '');
}

// feeds: [{ ch, why, tier, q }], marks: { ok: channel id, bad: Set of ids } for this game. The one that has worked for
// this game first, those that failed last; then how sure it is, then the picture's quality, then the order given.
export function order(feeds, marks = {}) {
  const id = (f) => String(f.ch.id);
  const at = (f) => (marks.bad?.has(id(f)) ? 0 : marks.ok === id(f) ? 2 : 1);
  return feeds.map((f, i) => ({ f, i })).sort((a, b) => at(b.f) - at(a.f) || b.f.tier - a.f.tier || b.f.q - a.f.q || a.i - b.i).map((x) => x.f);
}
