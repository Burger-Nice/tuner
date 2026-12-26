// NBA game highlights (design/ui-v1/highlights/SPEC.md): which video on the NBA's own YouTube channel is which game.
// Asked every 10 minutes through YouTube's Data API with the owner's free key (YT_KEY, a Worker secret), so no device
// needs one; the apps ask GET /v1/highlights for a game's hours. Without the key nothing is asked, the list is empty and
// the apps open YouTube's search instead. Nothing here knows who asks. YouTube's data is kept 30 days at most (its terms).
import { now } from './util.js';

const API = 'https://www.googleapis.com/youtube/v3';
const UPLOADS = 'UUWJ2lWNubArHWmf3FIHbfcQ';   // youtube.com/@NBA (UC… is the channel, UU… everything it uploads)
const H = 3600e3, DAY = 24 * H, PAGES = 10;

// ESPN's abbreviations, as the apps have them (app/nba.js TEAMS)
const TEAMS = { hawks: 'ATL', celtics: 'BOS', nets: 'BKN', hornets: 'CHA', bulls: 'CHI', cavaliers: 'CLE', cavs: 'CLE', mavericks: 'DAL', mavs: 'DAL', nuggets: 'DEN', pistons: 'DET', warriors: 'GS', rockets: 'HOU', pacers: 'IND', clippers: 'LAC', lakers: 'LAL', grizzlies: 'MEM', heat: 'MIA', bucks: 'MIL', timberwolves: 'MIN', wolves: 'MIN', pelicans: 'NO', knicks: 'NY', thunder: 'OKC', magic: 'ORL', '76ers': 'PHI', sixers: 'PHI', suns: 'PHX', 'trail blazers': 'POR', blazers: 'POR', kings: 'SAC', spurs: 'SA', raptors: 'TOR', jazz: 'UTAH', wizards: 'WSH' };
const NAME = Object.keys(TEAMS).sort((a, b) => b.length - a.length).join('|');
const GAME = new RegExp(`\\b(${NAME})\\s+(?:at|vs\\.?|@)\\s+(?:[a-z.]+\\s+){0,2}?(${NAME})\\b`, 'i');
// Always in the title of the video of the whole game (checked on the real channel, 25 Dec 2026). Not in the short ones the
// same teams get as well ("INSANE OT ENDING Trail Blazers at Celtics"), which would give the end away.
const FULL = /\bfull.?game highlights\b/i;
const OTHER = /preview|press conf|interview|post.?game|pre.?game|warm.?up|mic.?d up|\b(final|last|first) \d|mini.?movie|quarter|\bhalf\b|\blive\b|top \d|best (plays|moments|of)|reacts?\b|reaction|duel|summer league|g league|2k\d|classic|throwback|#shorts/i;

// A title as a game: { away, home, longer }, or null for anything that isn't one game's highlights
export function readTitle(title, at) {
  const t = String(title || ''), m = GAME.exec(t);
  if (!m || !FULL.test(t) || OTHER.test(t)) return null;
  const years = (t.match(/\b(?:19|20)\d\d\b/g) || []).map(Number);
  if (years.length && Math.max(...years) < new Date(at).getUTCFullYear() - 1) return null;   // (an old game, uploaded again)
  const away = TEAMS[m[1].toLowerCase()], home = TEAMS[m[2].toLowerCase()];
  return away === home ? null : { away, home, longer: /\bextended\b/i.test(t) };
}
// YouTube's PT1H2M3S
export function seconds(iso) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
}

async function ask(env, path, params) {
  const r = await (env.YT_FETCH || fetch)(`${API}/${path}?${new URLSearchParams(params)}`, { headers: { 'x-goog-api-key': env.YT_KEY, accept: 'application/json' } });
  if (!r.ok) throw new Error(`youtube ${path} ${r.status}`);
  return r.json();
}

// Every upload since the last time (3 days back the first time); a game's video is 4 minutes to an hour long
export async function refreshHighlights(env) {
  if (!env.YT_KEY) return 0;
  const t = now(), DB = env.DB;
  const last = +(await DB.prepare("SELECT value FROM meta WHERE key = 'hl:upto'").first('value')) || 0;
  const since = Math.max(t - 3 * DAY, last - 6 * H);
  const found = new Map();
  let upto = last, page = '';
  for (let n = 0; n < PAGES; n++) {
    const d = await ask(env, 'playlistItems', { part: 'snippet,contentDetails', playlistId: UPLOADS, maxResults: '50', ...(page ? { pageToken: page } : {}) });
    let old = 0;
    for (const x of d.items || []) {
      const id = x.contentDetails?.videoId, at = Date.parse(x.contentDetails?.videoPublishedAt || x.snippet?.publishedAt) || 0;
      if (!/^[\w-]{11}$/.test(id || '') || !at) continue;
      if (at < since) { old++; continue; }
      upto = Math.max(upto, at);
      const g = readTitle(x.snippet?.title, at);
      if (g) found.set(id, { ...g, at });
    }
    page = d.nextPageToken || '';
    if (!page || old) break;
  }
  const ids = [...found.keys()], put = [];
  for (let i = 0; i < ids.length; i += 50) {
    const d = await ask(env, 'videos', { part: 'contentDetails', id: ids.slice(i, i + 50).join(',') });
    for (const v of d.items || []) {
      const g = found.get(v.id), s = seconds(v.contentDetails?.duration);
      if (g && s >= 240 && s <= 3600) put.push(DB.prepare('INSERT OR REPLACE INTO highlights (id, away, home, at, seconds, longer) VALUES (?, ?, ?, ?, ?, ?)').bind(v.id, g.away, g.home, g.at, s, g.longer));
    }
  }
  await DB.batch([...put, DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('hl:upto', ?)").bind(String(upto)), DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('hl:read', ?)").bind(String(t)), DB.prepare('DELETE FROM highlights WHERE at < ?').bind(t - 30 * DAY)]);
  return put.length;
}

// GET /v1/highlights?from=<ms>&to=<ms>: the games' videos published in between (4 days at most), oldest first. read: when the channel was last
// read (0: never), so the apps can tell "not up yet" from "nobody has looked"
export async function listHighlights(req, env) {
  const q = new URL(req.url).searchParams, from = +q.get('from'), to = +q.get('to');
  if (!(from > 0) || !(to > from) || to - from > 4 * DAY) return { status: 400, body: { error: 'bad_request' } };
  const { results } = await env.DB.prepare('SELECT id, away, home, at, seconds, longer FROM highlights WHERE at >= ? AND at < ? ORDER BY at LIMIT 200').bind(from, to).all();
  const read = +(await env.DB.prepare("SELECT value FROM meta WHERE key = 'hl:read'").first('value')) || 0;
  return { read, list: results.map((r) => ({ ...r, longer: !!r.longer })) };
}
