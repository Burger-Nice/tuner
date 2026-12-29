// Home (design/ui-v1/home-final/SPEC.md): two halves joined by one key.
// The Marquee: three big lines down the left (what you are in the middle of, what is new in your shows, one pick for
// tonight; a fourth, the game, on a game day), the lit one opened in place as its card, and one full-screen picture
// that answers it. Down past the last line (or P− from anywhere) is the browsing half: rows of posters and cards, each
// with its reason, the picture answering the focused title (gently), a row index at the right.
// Nothing moves by itself: the page of rows changes between visits (rows.js), never under his thumb; the picture swaps
// only after the focus rests 600 ms; a key press changes classes and one transform.
import { esc, ic, setHtml, hm, leftText, sized, crest, teamPalette, initials, whenIdle } from '../util.js';
import { S, on, emit, store, scoped, settings, favList, continueRows, toggleFav, isFav, markWatched, progressOf, inProgress } from '../state.js';
import { catalog, ensure } from '../catalog.js';
import { guideNow, onNow, warm } from '../guide.js';
import { nba, myGame, clockVars, findFeeds, feedsKnown, bestChannel, pickFeed, channelCandidates, reveal, show, recordFor, heldLive, gameById, ordinal, liveShown, behindReplay, shielded } from '../games.js';
import { gameCard } from '../cards.js';
import { playLive, playGame, watching } from '../player.js';
import { push, go, current, setBar, focusTab } from '../router.js';
import { focus } from '../focus.js';
import { openOverlay, contextMenu, toast, scrollList, confirmMenu } from '../ui.js';
import { cleanCh, chName } from '../names.js';
import { resumeItem, openTitle } from '../actions.js';
import { launchOpen, launchDone } from '../launch.js';
import { ringFor, ringName } from '../ring.js';
import { gameMenu, highlightsFrom, highlightsItem } from '../gamemenu.js';
import { hasHighlights, highlightsLead, highlightsOpened, highlightsNote, highlightsMain, revealText } from '../highlights.js';
import { tipsIn, gameName } from '../nba/common.js';
import { morningGame, WINDOW, findReplays, replaysOf, programmeView, heroRow, videoMask, sourceCaption } from '../catchup.js';
import { heroAct, heroHold, resumeGame, watchFromTipoff, playProgramme } from '../replay.js';
import { resumeAddonItem } from '../titlecopies.js';
import { checkCopies } from '../subs.js';
import { anyStreamAddon } from '../imdb.js';
import * as R from '../rows.js';
import { noProvider, WORDS, watchWord } from '../noprov.js';
import { findBackdrop } from '../backdrop.js';
import { removeFromHome, lineData, resetLineData, loadLineData, buildLines, shownRows, rowItems, lastChannel, imdbOfItem } from '../homeplan.js';
import * as SH from '../shelves.js';
import * as TM from '../tmdb.js';
import * as AD from '../addons.js';
import { analyse, known, capFor, glowOf, logoInfo, logoHtml, logoFailed, logoKnown, logoCors } from '../art.js';
import { createPicture, posterUrl, bgUrl } from '../canvas.js';

// ---------- geometry (SPEC 3) ----------
const LINE_Y = 92, SLOT = 42, CARD_H = 192, OPEN = CARD_H + 16 - SLOT;   // the lit line opens 166 px in place
const ROW_Y = 244;                                                       // the focused row's title
const CARD = { poster: [124, 186, 148], wide: [198, 111, 222], channel: [198, 111, 222], door: [198, 111, 222], note: [420, 111, 444], game: [272, 124, 296] };
const rowH = (type) => 46 + CARD[type][1] + 14;                          // title + gap, the cards, 14 px to the next title
const maxPos = (type) => Math.floor((852 - CARD[type][0] * 1.05) / CARD[type][2]);   // the focused card's ring stays inside x 912
const MOUNT = { poster: 8, wide: 6, channel: 6, door: 6, note: 1, game: 4 }, NEAR_UP = 1, NEAR_DOWN = 3;

let el, mq, rw, pic, mode = 'mq', lines = [], lit = 0, leftLine = 0, cards = [];
let rows = [], fi = 0, mem = {}, mounted = {}, page = null, colT = 0;
let behind = false, drawnOnce = false, touched = false;   // touched: he has pressed a key on Home since it opened
// Focus that Home moves itself is not "focus from elsewhere": the tvfocus handler leaves it alone (a remount's restore
// of the old card used to set the remembered card back, so a Right was lost every time the row mounted more cards)
let own = 0;
const focusOwn = (n) => { if (!n) return false; own++; try { return focus(n); } finally { own--; } };

// ---------- small helpers ----------
const ctx2d = document.createElement('canvas').getContext('2d');
let ctxFont = '';
// (the canvas's font set only when it changes: setting it parses the font every time, and the column measures each word)
const width = (t, font) => { if (font !== ctxFont) { ctx2d.font = font; ctxFont = font; } return ctx2d.measureText(t).width; };
const NAME_F = '700 30px Outfit, sans-serif', FACT_F = '500 16px "Inter Variable", Inter, sans-serif', PLOT_F = '500 15px "Inter Variable", Inter, sans-serif';
// one line, cut at a word (never mid-word)
function fitWords(text, px, font = PLOT_F) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s || width(s, font) <= px) return s;
  const w = s.split(' ');
  let out = '';
  for (const x of w) { const t = out ? `${out} ${x}` : x; if (width(`${t}…`, font) > px) break; out = t; }
  return out ? `${out.replace(/[,;:.–-]+$/, '')}…` : '';
}
// The column's plot: three lines of 500 px (SPEC 3 had one; he wants to read it without opening the title), cut at a
// word with an ellipsis on the last line. Each line is its own block, so the browser's wrap can't add a fourth.
const COL_F = '500 14px "Inter Variable", Inter, sans-serif';
function plotLines(text, px = 500, n = 3, font = COL_F) {
  // (a word wider than the line, as in Japanese text with no spaces or a long link, is cut into pieces that fit)
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).flatMap((w) => {
    if (width(w, font) <= px) return [w];
    const parts = []; let cur = '';
    for (const ch of w) { if (cur && width(cur + ch, font) > px) { parts.push(cur); cur = ''; } cur += ch; }
    return cur ? [...parts, cur] : parts;
  });
  const out = [];
  let i = 0;
  while (i < words.length && out.length < n) {
    let line = '';
    while (i < words.length) { const t = line ? `${line} ${words[i]}` : words[i]; if (line && width(t, font) > px) break; line = t; i++; }
    out.push(line);
  }
  if (i < words.length && out.length) out[out.length - 1] = fitWords(`${out[out.length - 1]} ${words.slice(i).join(' ')}`, px, font);
  return out;
}
// (kept per text: the cut is about 60 text measures, and the column asks again on every visit and when details land)
const plots = new Map();
function plotHtml(text) {
  const k = String(text || '');
  let h = plots.get(k);
  if (h === undefined) {
    const l = plotLines(k);
    h = l.length ? `<div class="plot">${l.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : '';
    plots.set(k, h);
    while (plots.size > 200) plots.delete(plots.keys().next().value);
  }
  return h;
}
const D = '<span class="dot">·</span>';
// A title's facts line that keeps its IMDb rating (the owner: the rating was the part cut off): parts are [text, d] (d:
// the order in which it gives way, highest first; 0 never) or [[genres], 'g']; fitMeta then trims the drawn line to
// its box: the genres from the last one, then "Ends …", then the country, never the rating.
const fitParts = (list) => list.filter(([t]) => (Array.isArray(t) ? t.length : t)).map(([t, d]) => (Array.isArray(t) ? `<span data-g="${esc(t.join('|'))}" data-d="4">${esc(t.join(' · '))}</span>` : `<span${d ? ` data-d="${d}"` : ''}>${esc(t)}</span>`)).join(D);
const META_F = '500 15px "Inter Variable", Inter, sans-serif';
// box: the line's max-width (434 on the Marquee's card, 500 in the column). A line clearly inside it by the font's own
// measure (with a tenth and 16 px to spare: tabular digits, the dots' margins) needs no layout read; only one near or
// over the edge is measured in the page (scrollWidth forced a layout in the middle of every press in the rows).
function fitMeta(root, box = 0) {
  for (const m of root?.querySelectorAll?.('.meta[data-fit]') || []) {
    if (box) {
      let w = 0;
      for (const c of m.children) w += c.classList.contains('dot') ? width('·', META_F) + 4 : width(c.textContent, META_F);
      if (w * 1.1 + Math.max(0, m.children.length - 1) * 6 < box - 16) continue;
    }
    for (let n = 0; n < 8 && m.scrollWidth > m.clientWidth + 1; n++) {
      const g = m.querySelector('[data-g]'), gs = g ? g.dataset.g.split('|') : [];
      if (gs.length > 1) { gs.pop(); g.dataset.g = gs.join('|'); g.textContent = gs.join(' · '); continue; }
      const c = [...m.querySelectorAll('[data-d]')].sort((a, b) => b.dataset.d - a.dataset.d)[0];
      if (!c) break;
      const dot = c.previousElementSibling?.classList.contains('dot') ? c.previousElementSibling : c.nextElementSibling?.classList.contains('dot') ? c.nextElementSibling : null;
      dot?.remove(); c.remove();
    }
  }
}
const facts = (list) => list.filter(Boolean).map((x) => (typeof x === 'string' ? `<span>${esc(x)}</span>` : x.html)).join(D);
const K = { right: '<span class="k"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>', ok: '<span class="k">OK</span>', hold: '<span class="k">Hold</span>', pm: '<span class="k">P−</span>', pp: '<span class="k">P+</span>' };
const PLAY = '<svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z"/></svg>';
const pill = (verb, play) => `<span class="hf-pill${play ? '' : ' noicon'}">${play ? PLAY : ''}${esc(verb)}</span>`;
const short = (n) => ({ 'Trail Blazers': 'Blazers', Timberwolves: 'Wolves', Mavericks: 'Mavs', Cavaliers: 'Cavs' }[n] || n);
const pct = (p) => (p?.d ? Math.min(100, (p.t / p.d) * 100) : 0);
const dayWord = () => { const h = new Date().getHours(); return h >= 5 && h < 17 ? 'today' : 'tonight'; };
const endsAt = (min) => hm(Date.now() + min * 60e3);
const dur = (min) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : `${min} min`);
// The zap ring is the group you tuned from: favourites when it's a favourite, else every channel.
const tune = (ch) => ch && playLive(ch, ringFor(ch), ringName(ch));
// a channel's name short enough for a line of facts: "US: ESPN HD" -> ESPN HD, "NBA 01: Memphis Grizzlies @ …" -> NBA 01
const chShort = (n) => { let s = cleanCh(n); const m = s.match(/^([^:]{2,10}):\s/); if (m && s.length > 22) s = m[1]; return s.length > 24 ? `${s.slice(0, 22).replace(/\s+\S*$/, '')}…` : s; };
// a game's channel on the game's own card, which has a line for it: its whole name, without the game it repeats
// ("Super League Plus 03: San Antonio Spurs at Memphis Grizzlies" -> Super League Plus 03)
function gameCh(g) {
  const ch = bestChannel(g);
  if (!ch) return g.tv[0] || '';
  const s = cleanCh(ch.name), m = s.match(/^(.{2,}?)\s*(?::|\||\s[-–])\s+(.+)$/), low = m ? m[2].toLowerCase() : '';
  const words = (t) => [t.name, t.abbr].filter(Boolean).map((x) => x.toLowerCase());
  return m && ([...words(g.away), ...words(g.home)].some((x) => new RegExp(`(^|[^a-z0-9])${x.replace(/[^a-z0-9 ]/g, '.')}($|[^a-z0-9])`).test(low)) || /\s(@|vs?\.?|at)\s/.test(` ${low} `)) ? m[1].trim() : s;
}

// metas by IMDb id (logos, backdrops, episode names), asked once; a row or line that waits for one redraws when it lands
const metas = new Map();
let metaT = 0;
// A title's logo once it is known to load (its ink box measured), else '' (the name in text): the text shows until the
// logo's checks pass, then the logo goes in once; a shown logo never turns back into text
const logoAsked = new Set(), inkAsked = new Set();
function okLogo(url) {
  if (!url || logoFailed(url)) return '';
  // (asked once even when its ink box was kept from an earlier start: that warms its file and checks it still loads)
  if (!logoAsked.has(url)) { logoAsked.add(url); const was = !!logoKnown(url); logoInfo(url).then((r) => { if (r && !was) logoLanded(url); }); }
  return logoKnown(url) ? url : '';
}
// A logo is ready: the lit card or the column showing that title takes it now (not after the remote is quiet); the
// rest of Home on its next soft redraw
function logoLanded(url) {
  if (el && !el.hidden && !watching()) {
    if (mode === 'mq') { const v = lines[lit]?.v; if (v?.logo === url) { cards[lit] = cardHtml(v); placeLines(); } }
    else if (colLogo() === url) drawCol();
  }
  clearTimeout(metaT); metaT = setTimeout(softSoon, 80);
}
function metaOf(type, imdb) {
  if (!imdb) return null;
  const k = `${type}:${imdb}`;
  if (metas.has(k)) return metas.get(k) instanceof Promise ? null : metas.get(k);
  metas.set(k, AD.meta(type, imdb).then((m) => { metas.set(k, m || false); clearTimeout(metaT); metaT = setTimeout(softSoon, 120); return m; }, () => metas.set(k, false)));
  return null;
}
const backdropFor = (...x) => findBackdrop(...x, () => { clearTimeout(metaT); metaT = setTimeout(softSoon, 120); });
// The picture for something he is in the middle of (or a new episode): its backdrop (a scene), else the episode he is
// on, else a glow of its poster's colour. Never the poster itself as a box: on the Marquee it read as a stray card.
// null: still looking (the picture stays as it is).
function contPicture({ kind, imdb, name, year, tmdb, still, poster, meta }) {
  const asked = imdb ? metas.get(`${kind}:${imdb}`) : false;
  if (meta?.background) return { kind: 'img', url: bgUrl(meta.background), key: `m:${imdb}` };
  if (asked instanceof Promise) return null;
  const bd = backdropFor(kind, imdb, name, +year || 0, tmdb);
  if (bd) return { kind: 'img', url: bgUrl(bd), key: `b:${bd}` };
  if (bd === null) return null;
  if (still) return { kind: 'img', url: sized(still, 1280), key: `s:${still}` };
  return poster ? { kind: 'glow', url: poster, key: `gl:${poster}` } : { kind: 'flat', key: 'flat' };
}

// 'Grizzlies won by 12' (only where the score may show)
function margin(g) {
  const d = +g.away.score - +g.home.score;
  return d ? `${(d > 0 ? g.away : g.home).name} won by ${Math.abs(d)}` : 'Final';
}
const startsIn = (t) => tipsIn(t).replace(/^Tips off/, 'Starts');   // (beside a clock that says Tip-off)
const gameShort = (g) => `${short(g.away.name)} at ${short(g.home.name)}`;
// the record as he may see it: stamped "as of tip-off" while the game is hidden (SPEC 8, 8a)
function recLine(t, g) {
  const r = recordFor(t).text;
  if (!r) return '';
  return g.state !== 'pre' && (show(g).hidden || (shielded(g) && behindReplay(g))) ? `${r} · as of tip-off` : r;
}

const lineKey = (l) => `line:${l.kind}`;

// What each line says: { name, facts (the 42 px line), ey, big name or logo, meta, line, bar, verb, play, right, hold, picture }
function lineView(l) {
  const v = { kind: l.kind };
  if (l.kind === 'cont') {
    const p = l.p, it = p.item, mk = it.kind === 'movie' ? videoMask(it) : null;
    if (it.kind === 'rp' || mk) {
      const g = it.game;
      v.name = mk ? mk.title : g ? `${short(g.away.name)} at ${short(g.home.name)}` : it.title || it.name;
      const where = it.pos?.chapter ? `Stopped in ${it.pos.chapter}` : 'Started';
      v.facts = ['Continue', 'Replay', where]; v.ey = 'Continue watching'; v.big = mk ? mk.title : g ? `${g.away.name} at ${g.home.name}` : v.name;
      v.meta = [g ? 'NBA · Replay' : `${it.channel || ''} · Replay`, where]; v.bar = pct(p); v.verb = 'Resume'; v.play = true; v.right = g ? 'From tip-off' : 'Start over'; v.hold = 'Game page, Remove';
      v.picture = g ? { kind: 'game', g: gameById(g.id) || g, quiet: true } : { kind: 'flat' };
      return v;
    }
    const ep = it.kind === 'episode', imdb = imdbOfItem(it), m = metaOf(ep ? 'series' : 'movie', imdb);
    const left = leftText(p.d - p.t), vid = ep ? m?.videos?.find((x) => x.season === +it.season && x.episode === +it.ep) : null;
    v.name = ep ? it.seriesName || it._title || m?.name || '' : it._title || it.name;
    v.facts = ['Continue', ...(ep ? [`S${it.season} · E${it.ep}`] : []), left];
    v.ey = 'Continue watching'; v.logo = m?.logo || ''; v.big = v.name;
    v.meta = [...(ep ? [`S${it.season} · E${it.ep}`, vid?.name || it.name] : [it.year ? String(it.year) : '']), left, `Ends ${hm(Date.now() + (p.d - p.t) * 1000)}`].filter(Boolean);
    v.line = ep ? vid?.overview || m?.description || '' : m?.description || '';
    v.bar = pct(p); v.verb = 'Resume'; v.play = true; v.right = ep ? 'Episodes' : 'Details'; v.hold = 'Start over, Details';
    v.picture = contPicture({ kind: ep ? 'series' : 'movie', imdb, name: v.name, year: it.year, tmdb: it.tmdb, still: ep && p.t > 30 ? it.still : '', poster: it.poster, meta: m });
    return v;
  }
  if (l.kind === 'new' || l.kind === 'short') {
    const f = l.f, n = f.next, m = f.meta;
    v.name = f.name;
    v.facts = l.kind === 'new' ? ['New episodes', `S${n.season} · E${n.episode}`, { html: `<span class="count">${f.count} new</span>`, badge: true }] : ['Short', `S${n.season} · E${n.episode}`, m?.runtime ? `${m.runtime} min` : ''];
    if (l.kind === 'new') v.brief = v.facts.slice(1);
    v.ey = l.kind === 'new' ? 'New episodes' : 'Something short'; v.logo = m?.logo || ''; v.big = f.name;
    v.meta = [`S${n.season} · E${n.episode}`, n.name, m?.runtime ? `${m.runtime} min` : '', m?.runtime ? `Ends ${endsAt(m.runtime)}` : ''].filter(Boolean);
    v.line = n.overview || m?.description || '';
    v.verb = 'Play'; v.play = true; v.right = 'Episodes'; v.hold = 'Details';
    v.picture = contPicture({ kind: 'series', imdb: f.imdb, name: f.name, year: m?.year, poster: m?.poster, meta: m });
    return v;
  }
  if (l.kind === 'film') {
    const it = l.it;
    v.name = it.name;
    v.facts = l.cold ? ['Popular now', `a pick for ${dayWord()}`] : [`A film for ${dayWord()}`, it.runtime ? `ends ${endsAt(it.runtime)}` : ''];
    v.ey = l.cold ? `Popular now · a pick for ${dayWord()}` : `A film for ${dayWord()}`; v.logo = it.logo || ''; v.big = it.name;
    v.metaHtml = fitParts([[it.year ? String(it.year) : ''], [(it.genres || []).slice(0, 2), 'g'], [it.runtime ? dur(it.runtime) : ''], [it.runtime ? `Ends ${endsAt(it.runtime)}` : '', 3], [it.rating ? `IMDb ${it.rating.toFixed(1)}` : '']]);
    v.line = it.overview || '';
    v.verb = 'Details'; v.play = false; v.right = 'More popular films'; v.hold = 'Play now, Save';
    v.picture = it.background ? { kind: 'img', url: bgUrl(it.background), key: `i:${it.id}` } : it.poster ? { kind: 'poster', url: it.poster, key: `p:${it.id}` } : { kind: 'flat' };
    return v;
  }
  if (l.kind === 'game') {
    const g = l.g, sv = show(g), hid = sv.hidden || (shielded(g) && behindReplay(g)), row = heroRow(g), ch = bestChannel(g);
    v.name = gameShort(g); v.big = `${g.away.name} at ${g.home.name}`; v.sharp = true; v.row = row?.kind || '';
    v.ey = row?.kind === 'morning' || row?.kind === 'looking' || (g.state === 'post' && Date.now() - g.date > 6 * 3600e3) ? 'Last night' : g.state === 'in' || heldLive(g) ? 'Live now' : 'Game night';
    const chN = gameCh(g), on = chN ? `On ${chN}` : '';
    const live = g.state === 'in' || heldLive(g);
    if (g.state === 'pre') {
      v.facts = [lineData.hist === false ? 'Your team' : 'Tonight', hm(g.date)];
      v.meta = [startsIn(g.date)]; v.sub = on;   // (the time is beside the crests, once)
      v.verb = g.date - Date.now() < 3 * 3600e3 && ch ? 'Watch pre-game' : 'Game page'; v.play = v.verb !== 'Game page'; v.right = 'Guide'; v.hold = ch ? 'More' : 'Teams, more';
    } else if (row?.kind === 'behind' || row?.kind === 'resume') {
      v.facts = ['Replay', row.pos?.chapter ? `Stopped in ${row.pos.chapter}` : 'Started', 'Score hidden'];
      v.meta = [row.kind === 'behind' ? 'Live' : 'Replay', row.pos?.chapter ? `You stopped in ${row.pos.chapter}` : 'You started it'];
      v.verb = 'Resume'; v.play = true; v.right = row.kind === 'behind' ? 'Back to live' : 'From tip-off'; v.hold = 'Sources, more';
    } else if (live) {
      v.facts = ['On now', chShort(ch?.name || g.tv[0] || ''), hid ? 'Score hidden' : ''];
      v.meta = [`Started at ${hm(g.date)}`]; v.sub = on;   // (the score, or that it is hidden, is beside the crests, once)
      v.verb = 'Watch live'; v.play = true; v.right = row?.kind === 'live-tipoff' || replaysOf(g)?.length ? 'From tip-off' : 'Game page'; v.hold = hid ? 'Reveal, more' : noProvider() ? 'Teams, more' : 'Sources, more';
      if (noProvider()) { v.facts = ['On now', hid ? 'Score hidden' : '']; v.sub = ''; v.meta[0] = 'Live score, stats and play-by-play'; v.verb = 'Game page'; v.play = false; v.right = WORDS.addWatch; v.hold = ''; }
    } else if (row?.kind === 'morning' || row?.kind === 'looking') {
      v.facts = ['Last night', 'Replay', 'Score hidden'];
      v.meta = [row.kind === 'looking' ? 'Looking for a replay' : 'Full game replay'];
      v.verb = row.kind === 'morning' ? 'Watch from tip-off' : 'Game page'; v.play = row.kind === 'morning'; v.right = row.kind === 'looking' && hasHighlights(g) ? 'Highlights' : 'Game page'; v.hold = 'Reveal';   // (three hints beside 'Watch from tip-off': no room for more)
    } else {
      v.facts = hid ? ['Ended', 'Score hidden'] : ['Final', `${g.away.score}–${g.home.score}`];
      v.meta = [hid ? 'Ended' : margin(g)];
      v.verb = 'Game page'; v.play = false; v.right = replaysOf(g)?.length ? 'Watch again' : hasHighlights(g) ? 'Highlights' : ''; v.hold = hid ? 'Reveal, more' : 'Teams, more';
    }
    // nothing to watch but its highlights (no replay, and the provider keeps no recordings)
    if (highlightsLead(g)) { if (row) v.facts = ['Last night', 'Score hidden']; if (hid) v.meta = ['Ended']; v.verb = highlightsMain(g).label; v.play = !highlightsNote(g); v.right = highlightsOpened(g) ? 'Reveal score' : 'Game page'; v.hold = 'More'; if (highlightsNote(g)) v.meta.push(highlightsNote(g).line); }   // (no room for a longer hint)
    const ra = recLine(g.away, g), rh = recLine(g.home, g);
    // the morning after: where the replay is and until when ("US: ESPN HD · replays until Thu 29 · late")
    if ((row?.kind === 'morning' || row?.kind === 'resume') && row.src) v.line = (row.src.kind === 'channel' ? 'On ' : '') + sourceCaption(row.src, { short: false }).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/replays until/, 'until').replace(/ · late$/, '');
    else v.line = v.sub || '';   // (the channel; the records are under the crests)
    v.picture = { kind: 'game', g, key: `g:${g.id}:${g.state}:${hid}:${hid ? '' : `${g.period}:${g.clock}:${g.away.score}:${g.home.score}`}:${ra}:${rh}` };
    return v;
  }
  if (l.kind === 'ch') {
    const ch = l.ch, pr = onNow(guideNow(ch)), pv = pr ? programmeView(ch, pr) : null;
    v.name = pv?.title || chName(ch);
    v.facts = ['On now', chShort(ch.name), pr ? `until ${hm(pr.end)}` : ''];
    v.ey = `On now · ${chName(ch)} · channel ${ch.num}`; v.big = v.name;
    v.meta = [chName(ch), pr ? `${hm(pr.start)} – ${hm(pr.end)}` : '', pr ? leftText((pr.end - Date.now()) / 1000) : ''].filter(Boolean);
    const next = (guideNow(ch) || []).filter((x) => pr && x.start >= pr.end).slice(0, 3);
    v.line = next.length ? `Next · ${next.map((x) => `${programmeView(ch, x).title} ${hm(x.start)}`).join(' · ')}` : '';
    v.verb = 'Tune'; v.play = true; v.right = 'Guide'; v.hold = 'Save channel, Open in the guide';
    v.picture = { kind: 'flat', logo: ch.logo, name: chName(ch), key: `c:${ch.id}` };
    return v;
  }
  if (l.kind === 'setup') {
    v.name = WORDS.home[0]; v.plus = true; v.facts = [WORDS.home[l.g ? 2 : 1]]; v.ey = 'New here'; v.big = WORDS.home[0];
    v.meta = ['Live TV', 'Films and series', 'Your team']; v.line = 'Bring what you already have. Each one can wait.';
    v.verb = 'Set up'; v.play = false; v.right = ''; v.hold = ''; v.picture = null;
    return v;
  }
  v.name = 'Pick what you like'; v.facts = ['3 genres start your rows']; v.brief = ['Choose 3 genres']; v.ey = 'Your rows'; v.big = 'Pick what you like';
  v.meta = ['Three genres you like start your rows']; v.line = R.picked().length ? `You picked ${R.picked().join(', ')}` : 'Comedy, anime, crime, sci-fi…';
  v.verb = 'Open'; v.play = false; v.right = ''; v.hold = '';
  v.picture = null;
  return v;
}
// The 42 px line: the name and its facts inside 470 px (a long name shortens first, then the facts go from the end:
// the badge, then the fact, then the reason)
function compactHtml(v, j) {
  let fs = v.facts.filter(Boolean);
  // (under the lit game the lines stop 16 px short of the leaning panel, at their own height)
  const lead = lines[0]?.kind === 'game' && j > 0, room = lead ? 576 - 0.2126 * (lineY(j) + 38) - 16 - 72 : 470 - 32;
  const w = () => width(v.name, NAME_F) + 12 + width(fs.map((x) => (typeof x === 'string' ? x : '3 new')).join(' · '), FACT_F) + fs.length * 4;
  if (w() > room) v = { ...v, name: R.shortName(v.name) };   // (Always Sunny, not It's Always Sunny in Philadelphia)
  if (lead && w() > room && v.brief) fs = v.brief;   // (what matters most, said shorter: '3 new' without 'New episodes')
  while (fs.length > 1 && w() > room) fs = fs.slice(0, -1);
  return `<div class="t${v.plus ? ' plus' : ''}"><span class="nm">${v.plus ? ic('plus') : ''}${esc(v.name)}</span><small>${fs.map((x) => (typeof x === 'string' ? `<span>${esc(x)}</span>` : x.html)).join(D).replace(`${D}<span class="count">`, '<span class="count">')}</small></div>`;
}
function cardHtml(v) {
  const title = okLogo(v.logo) ? logoHtml(v.logo, v.big, 56, 340, 'hf-lg') : `<div class="big${String(v.big).length > 18 ? ' long' : ''}">${esc(v.big)}</div>`;
  const hints = [pill(v.verb, v.play)];
  if (v.right && (v.right === 'Reveal score' || R.hintShown(v.kind, 'right')))   // (Reveal took Game page's place: always said)
    hints.push(`<span>${K.right}${esc(v.right)}</span>`);
  if (v.hold && (v.right === 'Reveal score' || R.hintShown(v.kind, 'hold'))) hints.push(`<span>${K.hold}${esc(v.hold)}</span>`);
  const off = S.offline ? '<div class="off">Needs a connection to play</div>' : '';
  return `<div class="ey">${v.ey === 'Live now' ? '<i class="on"></i>' : ''}${esc(v.ey)}</div>${title}
    <div class="meta" data-fit>${v.metaHtml || facts(v.meta || [])}</div>${v.line ? `<div class="line">${esc(fitWords(v.line, 434))}</div>` : ''}${v.bar != null ? `<div class="bar"><i style="width:${v.bar}%"></i></div>` : ''}${off}
    <div class="hint${v.right === 'Reveal score' ? ' tight' : ''}">${hints.join('')}</div>`;
}
function drawLineup(keepKey) {
  const was = keepKey || (document.activeElement?.closest?.('.hf-lineup') ? document.activeElement.dataset.key : lines[lit] ? lineKey(lines[lit]) : '');
  lines = buildLines();
  const i = lines.findIndex((l) => lineKey(l) === was);
  // the lit line follows its item; until he has pressed a key it is the first line (the lines land one by one)
  lit = !touched ? 0 : i >= 0 ? i : Math.min(lit, Math.max(0, lines.length - 1));
  // the game's channels and replays are looked for as soon as there is a game and a channel list
  for (const l of lines) if (l.kind === 'game') { const g = l.g; if (!feedsKnown(g) && catalog.live) findFeeds(g); if (g.state !== 'pre' && !replaysOf(g) && catalog.live) findReplays(g); }
  const views = lines.map(lineView);
  lines.forEach((l, j) => (l.v = views[j]));
  // (only the lit line's card is in the page: the others' are kept as text and swapped in on a press, SPEC 9)
  cards = views.map(cardHtml);
  const html = views.map((v, j) => `<div class="hf-e fx${v.sharp ? ' sharp' : ''}"${v.sharp && lines[j].g ? ` style="--tc:${lift(teamPalette(lines[j].g.away).p)}"` : ''} tabindex="-1" data-key="${lineKey(lines[j])}" data-li="${j}"${v.row ? ` data-row-kind="${v.row}"` : ''} data-hold>${compactHtml(v, j)}<div class="cd"></div></div>`).join('');
  setHtml(mq.querySelector('.hf-lineup'), html);
  if (!touched && document.activeElement?.closest?.('.hf-lineup')) { const n = mq.querySelector('.hf-e[data-li="0"]'); if (n && n !== document.activeElement) focus(n); }
  placeLines();
  drawPeek();
  drawNote();
  // (each logo's ink box is asked once: a redraw when it lands, not on every redraw, which looped every 80 ms)
  for (const v of views) if (v.logo && !inkAsked.has(v.logo)) { inkAsked.add(v.logo); logoInfo(v.logo).then(() => logoLanded(v.logo)); }
}
// Where a line under the lit one sits. Under the lit game a short list opens up, so it ends near the first row like a full one
// (the panels beside it are as tall either way).
function lineY(j) {
  const base = LINE_Y + j * SLOT + (j > lit ? OPEN : 0) + (j === lit ? 4 : 0);
  return lit === 0 && j > 0 && lines[0]?.kind === 'game' && lines.length < 4 ? base + (lines.length === 3 ? j * 14 : 24) : base;
}
function placeLines() {
  const box = mq.querySelector('.hf-lineup');
  box.querySelectorAll('.hf-e').forEach((n, j) => {
    n.classList.toggle('on', j === lit);
    const cd = n.querySelector('.cd'), want = j === lit ? cards[j] || '' : '';
    if (cd && cd._html !== want) { cd.innerHTML = want; cd._html = want; fitMeta(cd, 434); }
    const y = lineY(j);
    n.style.transform = `translateY(${y}px)`;
  });
  if (mode === 'mq') { const v = lines[lit]?.v; if (v) wantPicture(v.picture, { now: !drawnOnce }); }
  drawnOnce = true;
  barPill();
}
function barPill() { setBar({ live: liveShown(myGame()) }); }   // (the game's own card says it another way: one LIVE on the screen)
// The first browsing row peeks at the bottom of the Marquee (its title, reason, P− and the tops of its cards)
const why = (r) => String(r.reason || '').replace(/ · \d+ at (\d\d:\d\d) · 0 later · none started$/, ' · all at $1').replace(/^Where you are, and what is new · /, '');   // (no zero counts)
function drawPeek() {
  const r0 = rows[0];
  const n = rows.length;
  if (!r0) { setHtml(mq.querySelector('.hf-peek'), ''); return; }
  // (a title that has a line above it isn't shown again right under it, as long as a full peek is left)
  const said = new Set(lines.slice(0, 4).map((l) => l.v?.big).filter(Boolean)), all = rowItems(r0);
  const rest = r0.type === 'wide' ? all.filter((x) => !said.has(wideArt(x).title)) : all;
  const items = (rest.length > 4 ? rest : all).slice(0, 7);
  const wide = (x) => {
    if (r0.type !== 'wide') return `<b>${esc(x.label || (x.name ? chShort(x.name) : ''))}</b>`;
    const w = wideArt(x);
    return `${w.bg ? `<i style="background:${w.bg}"></i>` : w.art ? `<img src="${esc(w.art)}" alt="" decoding="async">` : ''}<b>${esc(w.title)}</b>`;
  };
  const card = (x) => (r0.type === 'poster' ? `<span class="pp">${x.poster ? `<img src="${esc(posterUrl(x.poster))}" alt="" decoding="async">` : ''}</span>`
    : r0.type === 'game' ? `<span class="pg"><i style="background:${twoTeams(x)}"></i><b>${esc(gameShort(x))}</b></span>` : `<span class="pw">${wide(x)}</span>`);
  setHtml(mq.querySelector('.hf-peek'), `<div class="rt">${esc(r0.name)}<span>${esc(why(r0))}</span><span class="pk">${K.pm}Browse · ${n} row${n === 1 ? '' : 's'}</span></div><div class="cards ${r0.type}">${items.map(card).join('')}</div>`);
}
// The first evening without a TMDB key: one line under the lineup (SPEC 6a)
function drawNote() {
  const box = mq.querySelector('.hf-note');
  let show = false;
  if (!TM.hasKey() && anyStreamAddon() && !settings().newHere) {   // (not on someone's first days)
    const d = store.get('hfKeyNote', null);
    if (d == null) store.set('hfKeyNote', R.dayNo());
    show = d == null || d === R.dayNo();
  }
  const y = LINE_Y + lines.length * SLOT + OPEN;
  box.hidden = !show || y > 426;
  if (show) { box.style.top = `${y}px`; box.innerHTML = 'Add your TMDB key for better rows · Account &gt; Provider'; }
}

// ---------- the picture (two layers, a 200 ms crossfade after a 600 ms rest; SPEC 3, 9): js/canvas.js ----------
const wantPicture = (spec, o) => pic.want(spec, o);
// Game night: the picture is the two teams (their real primaries, darkened for chalk), the crests, the score group
const lift = (x) => (Math.max(...[1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16))) < 16 ? '#3A3C44' : x);   // (black: the Spurs, the Nets. Darker than the page it read as a hole, so the panel is charcoal and its disc the black)
function fieldHtml(g, quiet) {
  const a = teamPalette(g.away), h = teamPalette(g.home);
  const hue = (hex) => { const [r, gg, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn; if (!d) return [0, mx]; const hh = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4; return [(hh * 60 + 360) % 360, mx]; };
  const [ha, la] = hue(a.p), [hh, lh] = hue(h.p);
  const clash = Math.min(Math.abs(ha - hh), 360 - Math.abs(ha - hh)) < 28 && Math.abs(la - lh) < 0.15;   // (near the same colour: the line between them already keeps a pale and a navy blue apart)
  const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), near = (x, y) => rgb(x).every((v, i) => Math.abs(v - rgb(y)[i]) < 40);
  const one = near(a.a, h.a);   // (two near-identical golds: one line)
  // the plate is near-black over any two teams (a red one on a red panel was only its outline), with the team's own line and numbers
  const seen = (k) => { const c = (clockVars(g).match(new RegExp(`--${k}:(#[0-9a-f]{6})`, 'i')) || [])[1]; return c && Math.max(...rgb(c)) > 150 ? c : '#F3EFE6'; };
  const kv = `--kb:#14121C;--kl:${seen('kl')};--kn:${seen('kn')}`;
  const sv = show(g), hid = sv.hidden || (shielded(g) && behindReplay(g)), row = heroRow(g);
  const live = g.state === 'in' || heldLive(g);
  let chip, plate;   // (plate: the few words beside it; none: the score itself, each number under its own team, the clock on the line between them)
  if (g.state === 'pre') { chip = hm(g.date); plate = 'Tip-off'; }
  else if (row?.kind === 'behind' || row?.kind === 'resume') { chip = esc(row.pos?.chapter || 'REPLAY'); plate = hid ? `${ic('eyeOff', 'xs')}Score hidden` : 'You stopped here'; }
  else if (live && hid) { chip = `${ic('eyeOff')}Score hidden`; plate = ''; }
  else if (live) { chip = /half/i.test(g.detail) ? 'HALF' : `${ordinal(g.period)} ${esc(g.clock || '')}`; plate = null; }
  else if (hid) { chip = `${ic('eyeOff')}Score hidden`; plate = ''; }
  else { chip = 'FINAL'; plate = null; }
  const side = (t, x) => `<div class="hf-crest" style="left:${x}px;--c:${teamPalette(t).p}"><span class="disc${lift(teamPalette(t).p) !== teamPalette(t).p ? ' blk' : ''}">${crest(t)}</span><div class="n"><b>${esc(t.name)}</b><span>${esc(recLine(t, g)).replace(/ · (.*)$/, ' <small>$1</small>')}</span></div></div>`;
  return `<div class="away" style="--c:${lift(a.p)};--e:${a.a}"><i class="big-c">${crest(g.away)}</i></div><div class="home${quiet ? ' quiet' : ''}" style="--c:${clash ? 'var(--a-surface-1)' : lift(h.p)}"><i class="big-c">${crest(g.home)}</i></div><div class="edge${one ? ' one' : ''}"><i style="background:${a.a}"></i><i style="background:${h.a}"></i></div>
    <div class="shade"></div>${side(g.away, 552)}${side(g.home, 754)}
    <div class="hf-score${plate == null ? ' sc' : g.state !== 'pre' ? ' hid' : ''}" style="${kv}">${plate == null ? `<em>${esc(g.away.score)}</em>` : ''}<span class="chip">${g.state === 'pre' ? `<small>${plate}</small>` : ''}${live && plate == null ? '<i class="dot"></i>' : ''}<b>${chip}</b>${g.state !== 'pre' && plate ? `<small>${plate}</small>` : ''}</span>${plate == null ? `<em>${esc(g.home.score)}</em>` : ''}</div>`;
}

// ---------- the rows (SPEC 3, 4, 6) ----------
const rowLen = (r) => r.list.length + (r.more ? 1 : 0);
// the cards
function posterCard(it, i, near) {
  const art = it.poster ? `<img ${near ? 'src' : 'data-src'}="${esc(posterUrl(it.poster))}" alt="" decoding="async" data-ini="${esc(initials(it.name))}">` : '';
  return `<div class="hf-p fx${it.poster ? '' : ' txt'}" tabindex="-1" data-i="${i}" data-key="t:${esc(it.kind)}:${esc(it.id)}" data-hold>${art}${it.poster ? '' : `<small>No poster</small><b>${esc(it.name)}</b>`}</div>`;
}
const seeAll = (r, i) => `<div class="hf-p all fx" tabindex="-1" data-i="${i}" data-key="all:${esc(r.id)}"><span>${ic('chevR')}</span><b>See all</b></div>`;
// what a Continue watching card shows: its picture (or a game's two colours) and its name; the peek's cards too
const twoTeams = (g) => `linear-gradient(120deg,${teamPalette(g.away).p} 0 48%,${teamPalette(g.home).p} 52% 100%)`;
function wideArt(x) {
  const small = (u) => String(u || '').replace('/background/medium/', '/background/small/');
  if (!x.cont) return { art: small(x.show.meta?.background), title: x.show.name };
  const p = x.cont, it = p.item, mk = it.kind === 'movie' ? videoMask(it) : null;
  if (it.kind === 'rp' || mk) {
    const g = it.game;
    return { bg: g ? twoTeams(g) : '', title: mk ? mk.title : g ? gameShort(g) : it.title || it.name };
  }
  const ep = it.kind === 'episode', type = ep ? 'series' : 'movie', imdb = imdbOfItem(it), m = metaOf(type, imdb), loading = metas.get(`${type}:${imdb}`) instanceof Promise;
  const art = (ep && p.t > 30 ? it.still : '') || m?.background || (loading ? '' : backdropFor(type, imdb, ep ? it.seriesName || it._title : it._title || it.name, +it.year || 0, it.tmdb)) || it.poster;   // (an episode not started: the show's backdrop)
  return { art: art ? sized(small(art), 500) : '', title: ep ? it.seriesName || m?.name || '' : it._title || it.name };
}
function wideCard(x, i, near) {
  if (x.cont) {
    const p = x.cont, it = p.item;
    if (it.kind === 'rp' || (it.kind === 'movie' && videoMask(it))) {
      const { bg, title } = wideArt(x);
      return `<div class="hf-w fx rp" tabindex="-1" data-i="${i}" data-key="p:${esc(it.kind)}:${esc(it.id)}" data-hold>${bg ? `<div class="tm" style="background:${bg}"></div>` : ''}<div class="sy"></div><b class="nm">${esc(title)}</b><div class="ln">${esc(it.pos?.chapter ? `Stopped in ${it.pos.chapter}` : 'Replay')}</div><div class="pb"><i style="width:${pct(p)}%"></i></div></div>`;
    }
    const ep = it.kind === 'episode', m = metaOf(ep ? 'series' : 'movie', imdbOfItem(it));
    const { art, title } = wideArt(x);
    return `<div class="hf-w fx" tabindex="-1" data-i="${i}" data-key="p:${esc(it.kind)}:${esc(it.id)}" data-hold>${art ? `<img ${near ? 'src' : 'data-src'}="${esc(art)}" alt="">` : ''}<div class="sy"></div>
      ${okLogo(m?.logo) ? `<img class="lg" src="${esc(m.logo)}" alt=""${logoCors(m.logo)}>` : `<b class="nm">${esc(title)}</b>`}<div class="ln">${ep ? `S${it.season} · E${it.ep}` : 'Film'}<span> · ${esc(leftText(p.d - p.t))}</span></div><div class="pb"><i style="width:${pct(p)}%"></i></div></div>`;
  }
  const f = x.show, m = f.meta;
  return `<div class="hf-w fx" tabindex="-1" data-i="${i}" data-key="n:${esc(f.imdb)}" data-hold>${m?.background ? `<img ${near ? 'src' : 'data-src'}="${esc(String(m.background).replace('/background/medium/', '/background/small/'))}" alt="">` : ''}<div class="sy"></div>
    ${okLogo(m?.logo) ? `<img class="lg" src="${esc(m.logo)}" alt=""${logoCors(m.logo)}>` : `<b class="nm">${esc(f.name)}</b>`}<div class="ln">S${f.next.season} · E${f.next.episode}<span> · ${f.fresh ? `${f.count} new` : 'Up next'}</span></div></div>`;
}
function chCard(ch, i) {
  const pr = onNow(guideNow(ch)), pv = pr ? programmeView(ch, pr) : null;
  const pg = pr ? Math.max(0, Math.min(100, Math.round(((Date.now() - pr.start) / (pr.end - pr.start)) * 100))) : 0;
  const tc = '#3D3B45';
  return `<div class="hf-w chn fx" tabindex="-1" data-i="${i}" data-key="ch:${esc(ch.id)}" data-hold style="--tc:${tc}"><span class="tile">${ch.logo ? `<img src="${esc(ch.logo)}" alt="" data-ini="${esc(initials(chName(ch)))}">` : esc(initials(chName(ch)))}</span><span class="n">${esc(ch.num)}</span>
    <div class="ln">${esc(pv?.title || chShort(ch.name))}</div><div class="u">${pr ? `until ${hm(pr.end)}` : pv ? esc(chShort(ch.name)) : 'No guide information'}</div>${pr ? `<div class="pb"><i style="width:${pg}%"></i></div>` : ''}</div>`;
}
// the hub's game card; a hidden game that is on says so and nothing more (no quarter, no clock: SPEC 8)
function homeGameCard(g, i) {
  const h = gameCard(g, i);
  const hid = (g.state === 'in' || heldLive(g)) && (show(g).hidden || (shielded(g) && behindReplay(g)));
  return hid ? h.replace(/<div class="st">[\s\S]*?<\/div>/, '<div class="st"><span class="a-live">Live</span><span>Score hidden</span></div>') : h;
}
const doorCard = (d, i) => `<div class="hf-w door fx" tabindex="-1" data-i="${i}" data-key="door:${esc(d.kind)}:${esc(d.shelf)}"><b>${esc(d.label)}</b><span>${d.kind === 'movie' ? 'Movies' : 'Series'}</span></div>`;
const noteCard = (i) => `<div class="hf-w note fx" tabindex="-1" data-i="${i}" data-key="note:addons">${ic('plus')}${noProvider() ? '<b>Bring your channels, films and team</b><span>OK opens the setup page</span>' : '<b>Add a Stremio add-on for films and series</b><span>OK opens Account &gt; Add-ons</span>'}</div>`;
const rowCard = (r, x, i, near) => (r.type === 'poster' ? posterCard(x, i, near) : r.type === 'game' ? homeGameCard(x, i) : r.type === 'channel' ? chCard(x, i) : r.type === 'door' ? doorCard(x, i) : r.type === 'note' ? noteCard(i) : wideCard(x, i, near));
function cardsHtml(r, upto, near) {
  const n = Math.min(r.list.length, upto);
  let h = '';
  for (let i = 0; i < n; i++) h += rowCard(r, r.list[i], i, near);
  if (r.more && n === r.list.length) h += seeAll(r, r.list.length);
  return h;
}
function drawStack() {
  rows = shownRows(page);
  let y = 0;
  const html = rows.map((r, i) => {
    const top = y; y += rowH(r.type); r.top = top;
    return `<div class="hf-row ${r.type}" data-ri="${i}" data-rid="${esc(r.id)}" style="top:${top}px"><div class="rt">${esc(r.name)}${r.isNew ? '<span class="new">New row</span>' : ''}<span>${esc(why(r))}</span></div><div class="hf-track" data-row></div></div>`;
  }).join('') + `<div class="hf-end" style="top:${y}px">End of Home${K.pp}Back to the top</div>`;
  mounted = {};
  setHtml(rw.querySelector('.hf-stack'), html, false);
  fi = Math.min(fi, Math.max(0, rows.length - 1));
  drawPeek();
  // (on the Marquee, once the launch has gone and the remote is quiet: the cards a P− lands on, so their logos are there)
  if (mode === 'mq' && launchOpen()) whenIdle(() => { if (mode === 'mq' && rows[0] && !el.hidden) ahead(rows[0], mem[rows[0].id] || 0); });
}
// Mount the rows near the focus (8 cards, more as Right reaches the sixth); rows further than 3 away are text only
function mountRows(force) {
  const a = document.activeElement, wasIn = !!a?.closest?.('.hf-stack');
  rows.forEach((r, i) => {
    const node = rw.querySelector(`.hf-row[data-ri="${i}"]`); if (!node) return;
    const tr = node.querySelector('.hf-track');
    if (i < fi - NEAR_UP || i > fi + NEAR_DOWN) { if (mounted[r.id] !== undefined) { tr.innerHTML = ''; tr._html = ''; delete mounted[r.id]; } return; }
    const at = mem[r.id] || 0;
    const want = at + MOUNT[r.type];   // (as many ahead of the focus as fit, and more: Right never reaches an unmounted card)
    if (!force && mounted[r.id] >= want && mounted[r.id] !== undefined) return;
    const upto = Math.min(r.list.length, want), near = Math.abs(i - fi) <= 1, had = mounted[r.id];
    // (a Right that needs more cards adds them after the ones there: redrawing the whole row on every Right rebuilt
    // its cards and the focused one, a style, layout and paint of the row per press)
    if (!force && had !== undefined && upto > had && tr.children.length === had && tr._html) {
      let h = '';
      for (let k = had; k < upto; k++) h += rowCard(r, r.list[k], k, near);
      if (r.more && upto === r.list.length) h += seeAll(r, r.list.length);
      tr.insertAdjacentHTML('beforeend', h);
      tr._html = cardsHtml(r, upto, near);
    } else setHtml(tr, cardsHtml(r, upto, near), false);
    mounted[r.id] = upto;
  });
  paintImages();
  // (the focused card drawn anew: focus goes to the card he is on, by the remembered position)
  if (wasIn && !a.isConnected && mode === 'rows') { placeRows(); focusOwn(cardEl()); }
}
// images get src only within one row of the focus
function paintImages() {
  rows.forEach((r, i) => {
    if (Math.abs(i - fi) > 1) return;
    rw.querySelectorAll(`.hf-row[data-ri="${i}"] img[data-src]`).forEach((im) => { im.src = im.dataset.src; im.removeAttribute('data-src'); });
  });
}
function placeRows() {
  const st = rw.querySelector('.hf-stack');
  const r = rows[fi];
  if (!r) return;
  st.style.transform = `translateY(${ROW_Y - r.top}px)`;
  rw.querySelectorAll('.hf-row').forEach((n, i) => { n.classList.toggle('up', i < fi); n.classList.toggle('cur', i === fi); n.classList.toggle('nx', i === fi + 1); n.classList.toggle('far', i > fi + 1); });
  rw.querySelector('.hf-end').classList.toggle('nx', fi === rows.length - 1);
  rows.forEach((x, i) => placeTrack(i));
  drawIndex();
}
function placeTrack(i) {
  const r = rows[i];
  const tr = rw.querySelector(`.hf-row[data-ri="${i}"] .hf-track`); if (!tr || !r) return;
  const at = mem[r.id] || 0, n = rowLen(r), [, , pitch] = CARD[r.type];
  const shift = Math.max(0, Math.min(at, n - 1 - maxPos(r.type)));
  tr.style.transform = shift ? `translateX(${-shift * pitch}px)` : '';
  // a card that starts past x 912 (the peeking one) shows its art and no text
  [...tr.children].forEach((c, j) => c.classList.toggle('pk', 60 + (j - shift) * pitch >= 912));
}
// The index at the right: six names around the current one (two above, three below), then how many more
function drawIndex() {
  const a = Math.max(0, Math.min(fi - 2, rows.length - 6)), b = Math.min(rows.length, a + 6);
  const names = rows.slice(a, b).map((r, j) => `<span class="${a + j === fi ? 'cur' : ''}">${esc(r.name)}</span>`).join('');
  const more = rows.length - b;
  setHtml(rw.querySelector('.hf-index'), `${names}${more > 0 ? `<span class="dim">${more} more</span>` : ''}`, false);
}
function cardEl(i = fi, j = mem[rows[i]?.id] || 0) { return rw.querySelector(`.hf-row[data-ri="${i}"] .hf-track > [data-i="${j}"]`); }
function focusRow(i, j) {
  const r = rows[i]; if (!r) return false;
  fi = i;
  const n = rowLen(r);
  mem[r.id] = Math.max(0, Math.min(n - 1, j ?? mem[r.id] ?? 0));
  mountRows();
  if ((mem[r.id] || 0) >= (mounted[r.id] || 0) - 2 && mounted[r.id] < r.list.length) { mounted[r.id] = undefined; mountRows(true); }
  placeRows();
  // (the column is written before the focus: focus() works out style and layout, and a write after it meant a second
  // style and layout pass in the frame)
  answerFocus();
  const c = cardEl();
  if (c) focusOwn(c);
  R.enteredRow(r.id);
  if (mem[r.id] >= r.list.length - 1) R.scrolledEnd(r.id);
  return true;
}
// The column and the picture answer the focused card: the column at once (what is known), the picture after 600 ms
// (a column drawn before is drawn as it was fitted: Left and Right back over the same cards measure nothing)
const fitted = new Map();
// (a font that finished loading measures differently: the cuts made before it are made again)
try { document.fonts?.addEventListener?.('loadingdone', () => { plots.clear(); fitted.clear(); }); } catch { /* (no font events) */ }
function drawCol() {
  const r = rows[fi]; if (!r) return;
  const col = rw.querySelector('.hf-col'), h = colHtml(r, r.list[mem[r.id] || 0]), f = fitted.get(h);
  if (!setHtml(col, f || h, false) || f) return;
  fitMeta(col, 500);
  col._html = col.innerHTML;   // (what it shows now: the same column drawn again is no change)
  fitted.set(h, col._html);
  while (fitted.size > 120) fitted.delete(fitted.keys().next().value);
}
// the logo the column shows (or will) for the focused card
function colLogo() {
  const r = rows[fi], x = r?.list[mem[r.id] || 0];
  if (!x) return '';
  if (r.type === 'poster') return x._d?.logo || x.logo || '';
  if (r.type === 'wide' && x.cont) { const it = x.cont.item; return it.kind === 'rp' ? '' : metaOf(it.kind === 'episode' ? 'series' : 'movie', imdbOfItem(it))?.logo || ''; }
  if (r.type === 'wide' && x.show) return x.show.meta?.logo || '';
  return '';
}
function answerFocus() {
  const r = rows[fi]; if (!r) return;
  const j = mem[r.id] || 0, x = r.list[j];
  clearTimeout(colT);
  drawCol();
  if (!x) return;
  if (r.type === 'poster') {
    wantPicture(x.background ? { kind: 'img', url: bgUrl(x.background), key: `i:${x.id}` } : x.poster ? { kind: 'poster', url: x.poster, key: `p:${x.id}` } : { kind: 'flat', key: 'flat' });
    // the details (IMDb rating, runtime, logo): usually asked already, as a neighbour (ahead()); else once he rests
    // on it (a held Right asks for none of the cards it passes)
    colT = setTimeout(() => ahead(r, j), 150);
  } else if (r.type === 'channel') wantPicture({ kind: 'flat', logo: x.logo, name: chName(x), key: `c:${x.id}` });
  else if (r.type === 'game') wantPicture({ kind: 'flat', key: 'flat' });
  else if (r.type === 'wide' && x.cont) {
    const it = x.cont.item, ep = it.kind === 'episode', m = metaOf(ep ? 'series' : 'movie', imdbOfItem(it));
    if (it.kind === 'rp') wantPicture(it.game ? { kind: 'game', g: gameById(it.game.id) || it.game, quiet: true, key: `rp:${it.id}` } : { kind: 'flat', key: 'flat' });
    else wantPicture(contPicture({ kind: ep ? 'series' : 'movie', imdb: imdbOfItem(it), name: ep ? it.seriesName || it._title : it._title || it.name, year: it.year, tmdb: it.tmdb, still: ep && x.cont.t > 30 ? it.still : '', poster: it.poster, meta: m }));
  }
  else if (r.type === 'wide' && x.show) wantPicture(contPicture({ kind: 'series', imdb: x.show.imdb, name: x.show.name, year: x.show.meta?.year, poster: x.show.meta?.poster, meta: x.show.meta }));
  else wantPicture({ kind: 'flat', key: 'flat' });
}
const enriching = new Map();
function enrich(it) {
  if (it._d) return Promise.resolve(it._d);
  const k = it.imdb || it.id;
  if (enriching.has(k)) return enriching.get(k);
  const p = (async () => {
    const d = {};
    if (it.tmdb && TM.hasKey() && !it.imdb) { const t = await TM.details(it.kind, it.tmdb).catch(() => null); if (t) { it.imdb = t.imdb || ''; d.runtime = t.runtime; d.logo = t.logo; d.country = t.country?.[0] || ''; if (!it.overview) it.overview = t.overview; } }
    const imdb = it.imdb || (/^tt/.test(it.id) ? it.id : '');
    if (imdb) { const m = await AD.meta(it.kind, imdb).catch(() => null); if (m) { d.rating = parseFloat(m.imdbRating) || 0; if (m.genres?.length) d.genres = m.genres; d.runtime = m.runtime || d.runtime; d.logo = m.logo || d.logo; d.country = SH.firstCountry(m.country) || d.country; d.releaseInfo = m.releaseInfo; if (!it.overview) it.overview = m.description; } }
    it._d = d;
    if (d.logo) await logoInfo(d.logo);
    const r = rows[fi];
    if (el && mode === 'rows' && r?.type === 'poster' && r.list[mem[r.id] || 0] === it) drawCol();
    return d;
  })();
  enriching.set(k, p);
  p.catch(() => {}).then(() => enriching.delete(k));
  return p;
}
// Ahead of the press (the usual prefetch: what the next press can land on): the focused card's details and logo first,
// then the card a Down lands on, its neighbours (two to the right, one to the left) and the card an Up lands on. Three
// at a time (TMDB's own limit is 4); a new focus replaces what hasn't started (a held Right never queues the cards it
// passed). Answers are cached (TMDB 30 days, Cinemeta 7, the logos' ink boxes on the device), so the next visit asks
// for nothing.
let aheadQ = [], aheadN = 0;
function ahead(r, j) {
  const want = [], add = (row, i) => { const x = row?.type === 'poster' ? row.list[i] : null; if (x && !x._d && !want.includes(x)) want.push(x); };
  const near = (d) => { const o = rows[fi + d]; if (o) add(o, mem[o.id] || 0); };
  add(r, j); near(1); add(r, j + 1); add(r, j + 2); add(r, j - 1); near(-1); add(r, j + 3);
  // (the card he is on starts at once, whatever is in the air; the neighbours wait for a free slot)
  // (nothing to look up and no card at j, a row that got shorter: nothing starts)
  if (want.length && want[0] === r.list?.[j]) enrich(want.shift()).catch(() => {});
  aheadQ = want;
  pump();
}
function pump() {
  while (aheadN < 3 && aheadQ.length) {
    const x = aheadQ.shift();
    if (x._d) continue;
    aheadN++;
    enrich(x).catch(() => {}).then(() => { aheadN--; pump(); });
  }
}
function colHtml(r, x) {
  if (!x) return '';
  const hint = (ok, hold) => `<div class="hint"><span>${K.ok}<b>${esc(ok)}</b></span>${hold ? `<span>${K.hold}${esc(hold)}</span>` : ''}</div>`;
  if (r.type === 'poster') {
    const d = x._d || {}, logo = d.logo || x.logo, series = x.kind === 'series';
    const rt = d.runtime || x.runtime;
    const meta = fitParts([[series ? String(d.releaseInfo || x.year || '').replace(/[–-]\s*$/, '') : x.year ? String(x.year) : ''], [(d.genres || x.genres || []).slice(0, 3), 'g'], [rt ? (series ? `${rt} min` : dur(rt)) : ''], [!series && rt ? `Ends ${endsAt(rt)}` : '', 3], [d.rating || (x.src === 'cinemeta' && x.rating) ? `IMDb ${(d.rating || x.rating).toFixed(1)}` : ''], [series && (d.country || x.country) ? SH.firstCountry(d.country || x.country) : '', 2]]);
    return `${okLogo(logo) ? logoHtml(logo, x.name, 48, 320, 'hf-lg') : `<div class="title">${esc(x.name)}</div>`}<div class="meta" data-fit>${meta}</div>${plotHtml(AD.englishOnly(x.overview))}${hint('Details', 'Play now, Save, Not interested')}`;
  }
  if (r.type === 'wide' && x.cont) {
    const p = x.cont, it = p.item, ep = it.kind === 'episode', m = metaOf(ep ? 'series' : 'movie', imdbOfItem(it));
    if (it.kind === 'rp') return `<div class="title">${esc(it.game ? `${it.game.away.name} at ${it.game.home.name}` : it.title || it.name)}</div><div class="meta">${facts(['Replay', it.pos?.chapter ? `Stopped in ${it.pos.chapter}` : 'Started'])}</div>${hint('Resume', 'From tip-off, Game page, Remove')}`;
    const vid = ep ? m?.videos?.find((v) => v.season === +it.season && v.episode === +it.ep) : null;
    const name = ep ? it.seriesName || m?.name : it._title || it.name;
    return `${okLogo(m?.logo) ? logoHtml(m.logo, name, 48, 320, 'hf-lg') : `<div class="title">${esc(name)}</div>`}<div class="meta">${facts([...(ep ? [`S${it.season} · E${it.ep}`, vid?.name || ''] : []), leftText(p.d - p.t), `Ends ${hm(Date.now() + (p.d - p.t) * 1000)}`].filter(Boolean))}</div>${plotHtml(AD.englishOnly(vid?.overview) || AD.englishOnly(m?.description))}${hint('Resume', 'Start over, Details, Mark watched, Remove from Home')}`;
  }
  if (r.type === 'wide' && x.show) {
    const f = x.show, m = f.meta;
    return `${okLogo(m?.logo) ? logoHtml(m.logo, f.name, 48, 320, 'hf-lg') : `<div class="title">${esc(f.name)}</div>`}<div class="meta">${facts([`S${f.next.season} · E${f.next.episode}`, f.next.name, f.fresh ? `${f.count} new` : 'Up next'])}</div>${plotHtml(AD.englishOnly(f.next.overview) || AD.englishOnly(m?.description))}${hint('Play', 'Details')}`;
  }
  if (r.type === 'channel') {
    const pr = onNow(guideNow(x)), pv = pr ? programmeView(x, pr) : null;
    const next = (guideNow(x) || []).filter((p) => pr && p.start >= pr.end).slice(0, 3);
    return `<div class="title">${esc(pv?.title || chName(x))}</div><div class="meta">${facts([`${chShort(x.name)} · ${x.num}`, pr ? `${hm(pr.start)} – ${hm(pr.end)}` : '', pr ? leftText((pr.end - Date.now()) / 1000) : ''].filter(Boolean))}</div>${next.length ? plotHtml(`Next · ${next.map((p) => `${programmeView(x, p).title} ${hm(p.start)}`).join(' · ')}`) : ''}${hint('Tune', 'Save channel, Open in the guide')}`;
  }
  if (r.type === 'game') {
    const g = x, hid = show(g).hidden || (shielded(g) && behindReplay(g));
    const st = g.state === 'pre' ? [`Tip-off ${hm(g.date)}`, tipsIn(g.date), chShort(bestChannel(g)?.name || g.tv[0] || '')] : g.state === 'in' || heldLive(g) ? ['On now', chShort(bestChannel(g)?.name || g.tv[0] || ''), hid ? 'Score hidden' : `${g.away.score} – ${g.home.score}`] : [hid ? 'Ended' : 'Final', hid ? 'Score hidden' : `${g.away.score} – ${g.home.score}`];
    const recs = `${g.away.name} ${recordFor(g.away).text || '–'} · ${g.home.name} ${recordFor(g.home).text || '–'}${g.state !== 'pre' && (hid || g.state === 'in') ? ' · as of tip-off' : ''}`;
    return `<div class="title">${esc(`${g.away.name} at ${g.home.name}`)}</div><div class="meta">${facts(st.filter(Boolean))}</div>${plotHtml(recs)}${hint('Game page', g.state === 'in' && !noProvider() ? 'Watch live, From tip-off' : 'Teams, more')}`;
  }
  if (r.type === 'door') return `<div class="title">${esc(x.label)}</div><div class="meta">${facts([x.kind === 'movie' ? 'Movies' : 'Series', 'A long shelf to browse'])}</div>${hint('Open the shelf', '')}`;
  if (r.type === 'note' && noProvider()) return `<div class="title">${WORDS.home[0]}</div><div class="meta"><span>Each one can wait</span></div>${hint('Set up', '')}`;
  if (r.type === 'note') return `<div class="title">Films and series</div><div class="meta"><span>They come from your Stremio add-ons</span></div>${hint('Account > Add-ons', '')}`;
  return '';
}

// ---------- the two halves ----------
function setMode(m) {
  mode = m;
  el.querySelector('.hf').dataset.mode = m;
  pic.reset();
  barPill();
}
function enterRows(i = 0, viaP = false) {
  if (!rows.length) return false;
  leftLine = viaP ? 0 : lit;
  setMode('rows');
  return focusRow(Math.min(i, rows.length - 1));
}
function toMarquee(line = 0) {
  setMode('mq');
  lit = Math.max(0, Math.min(line, lines.length - 1));
  placeLines();
  const n = mq.querySelector(`.hf-e[data-li="${lit}"]`);
  if (n) focusOwn(n);
  wantPicture(lines[lit]?.v?.picture, { now: true });
}
function lineFocus(j) {
  lit = j; placeLines();
  const n = mq.querySelector(`.hf-e[data-li="${j}"]`);
  if (n) focusOwn(n);
}

// ---------- the remote (SPEC 4) ----------
function onKey(k) {
  if (!el || el.hidden) return false;
  touched = true;
  const a = document.activeElement;
  const inMq = a?.closest?.('.hf-lineup'), inRows = a?.closest?.('.hf-stack');
  if (k === 'chdown') { if (mode === 'mq' || !inRows) return enterRows(0, true) || true; return true; }
  if (k === 'chup') { if (mode === 'rows') { toMarquee(0); return true; } if (inMq) lineFocus(0); return true; }
  if (inMq) {
    const j = +a.dataset.li;
    if (k === 'up') { if (j > 0) lineFocus(j - 1); else focusTab(); return true; }
    if (k === 'down') { if (j < lines.length - 1) lineFocus(j + 1); else enterRows(0); return true; }
    if (k === 'left') return true;
    if (k === 'right') { R.hintUsed(lines[j]?.kind, 'right'); lineAct(lines[j], 'right'); return true; }
    return false;
  }
  if (inRows) {
    const r = rows[fi], j = mem[r?.id] || 0;
    if (k === 'left') { if (j > 0) { mem[r.id] = j - 1; focusRow(fi); } return true; }
    if (k === 'right') { if (j < rowLen(r) - 1) { mem[r.id] = j + 1; focusRow(fi); } return true; }
    if (k === 'down') { if (fi < rows.length - 1) focusRow(fi + 1); return true; }
    if (k === 'up') { if (fi > 0) focusRow(fi - 1); else toMarquee(leftLine); return true; }
  }
  return false;
}
// Back: from a deeper row to row 1 first, from row 1 to the Marquee with its first line lit; from the Marquee, the tab
function onBack() {
  if (mode !== 'rows') return false;
  if (fi > 0) { focusRow(0); return true; }
  toMarquee(0);
  return true;
}

// ---------- what OK, Right and Hold do ----------
function lineAct(l, act) {
  if (!l) return;
  const v = l.v;
  if (l.kind === 'cont') {
    const it = l.p.item;
    if (it.kind === 'rp') { if (act === 'right' && it.game) return watchFromTipoff(gameById(it.game.id) || it.game); return resumeItem(it, { restart: act === 'right' }); }
    if (act === 'ok') return resumeItem(it);
    return openTitle(it);   // Episodes (the series page's episode list) / Details
  }
  if (l.kind === 'new' || l.kind === 'short') {
    if (act === 'ok') return playEpisode(l.f.imdb, l.f.name, l.f.next, l.f.meta);
    return SH.openItem({ kind: 'series', id: l.f.imdb, imdb: l.f.imdb, name: l.f.name, year: l.f.meta?.year || 0, poster: l.f.meta?.poster || '', genres: l.f.meta?.genres || [] });
  }
  if (l.kind === 'film') {
    if (act === 'ok') return SH.openItem(l.it);
    const i = rows.findIndex((r) => r.id === 'popular:movie');
    if (i >= 0) return enterRows(i);
    return go('movie', { shelf: 'popular' });
  }
  if (l.kind === 'game') return gameAct(l.g, v, act);
  if (l.kind === 'ch') { if (act === 'ok') return tune(l.ch); return go('live', { ch: l.ch.id }); }
  if (l.kind === 'pick' && act === 'ok') return pickSheet();
  if (l.kind === 'setup' && act === 'ok') return go('first', { hub: true });
}
const askReveal = (g) => confirmMenu({ title: `Reveal ${g.away.name} at ${g.home.name}?`, text: revealText(), yes: 'Reveal', risky: true, no: 'Keep hidden', onYes: () => reveal(g.id) });
function gameAct(g, v, act) {
  const kind = v.row;
  if (act === 'ok') {
    if (highlightsLead(g)) return highlightsFrom(document.activeElement, g);
    if (heroAct(g, kind, 'primary')) return;
    if (g.state === 'post' || v.verb === 'Game page') return push('game', { id: g.id });
    return playGame(g, { none: () => chooseChannel(g) });
  }
  // Right: the line's "more"
  const r = v.right;
  if (r === 'From tip-off' || r === 'Watch again') return watchFromTipoff(g);
  if (r === WORDS.addWatch) return emit('add-provider');
  if (r === 'Reveal score') return askReveal(g);
  if (r === 'Highlights') return highlightsFrom(document.activeElement, g);
  if (r === 'Back to live') return heroAct(g, kind, 'golive');
  if (r === 'Guide') return go('live', bestChannel(g) ? { ch: bestChannel(g).id } : undefined);
  if (r === 'Game page') return push('game', { id: g.id });
}
// A series' episode, played through the add-ons' best copy (asked on the spot)
async function playEpisode(imdb, name, n, m) {
  const it = { kind: 'episode', id: n.id || `${imdb}:${n.season}:${n.episode}`, name: n.name || `Episode ${n.episode}`, season: n.season, ep: n.episode, seriesId: imdb, seriesName: name, imdbSeries: imdb, poster: m?.poster || '', year: m?.year || '',
    copy: { source: '', key: '', binge: '', kind: 'series', tkey: imdb, tid: imdb, title: name, runtime: (m?.runtime || 0) * 60 } };
  return resumeAddonItem(it);
}
// Hold OK's Play now: the best copy, checked on the spot
async function playNow(x) {
  const imdb = await SH.imdbOfItem(x);
  if (!imdb) return toast(`Rapt couldn't find ${x.name}'s details right now`, 3500);
  if (x.kind === 'series') {
    const m = await AD.meta('series', imdb).catch(() => null);
    const v = (m?.videos || []).filter((e) => e.season > 0).sort((a, b) => a.season - b.season || a.episode - b.episode)[0];
    if (!v) return toast('No episodes listed for this series yet', 3500);
    return playEpisode(imdb, m.name || x.name, v, m);
  }
  return resumeAddonItem({ kind: 'movie', id: imdb, name: x.name, _title: x.name, poster: x.poster, year: x.year || '', copy: { source: '', key: '', binge: '', kind: 'movie', tkey: imdb, tid: imdb, title: x.name, runtime: (x.runtime || x._d?.runtime || 0) * 60 } });
}
function lineHold(l, node) {
  if (!l) return;
  R.hintUsed(l.kind, 'hold');
  if (l.kind === 'cont') return contMenu(node, l.p);
  if (l.kind === 'new' || l.kind === 'short') return contextMenu(node, [
    { icon: 'play', label: `Play S${l.f.next.season} · E${l.f.next.episode}`, run: () => playEpisode(l.f.imdb, l.f.name, l.f.next, l.f.meta) },
    { icon: 'info', label: 'Details', run: () => lineAct(l, 'right') },
  ]);
  if (l.kind === 'film') return posterMenu(node, l.it, null);
  if (l.kind === 'game') {
    const g = l.g, kind = l.v.row;
    if (kind && heroHold(g, kind, 'primary')) return;
    const hid = show(g).hidden;
    const rowsM = [];
    const ch = bestChannel(g);
    if (g.state === 'in') rowsM.push({ icon: noProvider() ? 'plus' : 'play', label: watchWord(), run: () => playGame(g) }, ...(noProvider() ? [] : [{ icon: 'live', label: 'Other channels', run: () => otherFeeds(g) }]));
    if (g.state === 'pre' && ch) rowsM.push({ icon: 'play', label: 'Watch pre-game', run: () => playGame(g) });
    if (hasHighlights(g)) rowsM.push(highlightsItem(node, g));
    rowsM.push({ icon: 'score', label: 'Game page', run: () => push('game', { id: g.id }) }, { icon: 'chevR', label: `${g.away.name} page`, run: () => push('team', { abbr: g.away.abbr }) }, { icon: 'chevR', label: `${g.home.name} page`, run: () => push('team', { abbr: g.home.abbr }) });
    if (hid) rowsM.push({ icon: 'eye', label: 'Reveal score', run: () => askReveal(g) });
    return contextMenu(node, rowsM, { title: gameName(g), scrim: true });
  }
  if (l.kind === 'ch') return chMenu(node, l.ch);
}
function contMenu(node, p) {
  const it = p.item;
  const remove = () => { removeFromHome(it); softRedraw(true); };
  if (it.kind === 'rp') {
    if (it.game) {
      const g = () => gameById(it.game.id) || it.game;
      return contextMenu(node, [{ icon: 'play', label: 'Resume', run: () => resumeGame(g()) }, { icon: 'tipoff', label: 'From tip-off', run: () => watchFromTipoff(g()) }, { icon: 'score', label: 'Game page', run: () => push('game', { id: it.game.id }) }, { icon: 'close', label: 'Remove', run: () => { delete S.progress[`rp:${it.id}`]; store.set(scoped('progress'), S.progress); softRedraw(true); } }]);
    }
    const ch = catalog.live?.byId.get(it.ch);
    return contextMenu(node, [{ icon: 'play', label: 'Resume', run: () => ch && playProgramme(ch, { title: it.title, start: it.start, end: it.end }) }, { icon: 'tipoff', label: 'Start over', run: () => ch && playProgramme(ch, { title: it.title, start: it.start, end: it.end }, { restart: true }) }, { icon: 'close', label: 'Remove', run: remove }]);
  }
  return contextMenu(node, [
    { icon: 'restart', label: 'Start over', run: () => resumeItem(it, { restart: true }) },
    { icon: 'info', label: 'Details', run: () => openTitle(it) },
    { icon: 'check', label: 'Mark watched', run: () => { markWatched(it); softRedraw(true); } },
    { icon: 'close', label: 'Remove from Home', run: remove },
  ]);
}
function chMenu(node, ch) {
  return contextMenu(node, [
    { icon: 'saved', label: isFav(ch) ? 'Remove from Saved' : 'Save channel', run: () => { toast(toggleFav(ch) ? `Saved ${chName(ch)}` : `Removed ${chName(ch)} from Saved`); } },
    { icon: 'live', label: 'Open in the guide', run: () => go('live', { ch: ch.id }) },
  ]);
}
export function posterMenu(node, x, r) {
  const fav = { kind: x.kind, id: x.imdb || x.id, key: x.imdb || x.id, name: x.name, poster: x.poster, year: x.year ? String(x.year) : '', addon: { type: x.kind }, _genres: x.genres };
  const list = [
    { icon: 'play', label: 'Play now', run: () => playNow(x) },
    { icon: 'saved', label: isFav(fav) ? 'Remove from Saved' : 'Save', run: async () => { const id = await SH.imdbOfItem(x); if (!id) return toast('Rapt couldn\'t find this title\'s details'); fav.id = fav.key = id; toast(toggleFav(fav) ? `Saved ${x.name}` : `Removed ${x.name} from Saved`); } },
    { icon: 'info', label: 'Details', run: () => SH.openItem(x) },
    { icon: 'close', label: 'Not interested', run: () => { R.notWanted(x); toast(`${x.name} won't be suggested for 30 days`); } },
  ];
  if (r && !r.live) list.push({ icon: 'info', label: 'Why this row?', run: () => whySheet(r) }, { icon: 'eyeOff', label: 'Hide this row', run: () => { R.hideRow(r); toast(`${r.name} is hidden. Account > Home rows brings it back`, 4000); } });
  return contextMenu(node, list, { title: x.name });
}
async function whySheet(r) {
  const w = await R.whyRow(r);
  const ov = openOverlay(`<div class="menu hf-why" style="left:50%;top:50%;transform:translate(-50%,-50%);width:520px"><h3>${esc(w.title)}</h3>${w.lines.map((l) => `<p class="t-body" style="padding:0 8px 8px;margin:0">${esc(l)}</p>`).join('')}<div data-row class="row-flex" style="gap:12px;padding:8px"><span class="btn2 fx" tabindex="-1" data-act="ok">OK</span><span class="btn2 fx" tabindex="-1" data-act="hide">Hide this row</span></div></div>`, {
    focusSel: '[data-act="ok"]',
    onClick: (act) => { ov.close(); if (act === 'hide') { R.hideRow(r); toast(`${r.name} is hidden. Account > Home rows brings it back`, 4000); } },
  });
}
// Pick what you like (cold start): three genres seed the rows (10 % each, forgotten after 20 plays)
const PICKABLE = ['Comedy', 'Drama', 'Crime', 'Anime', 'Action', 'Sci-Fi', 'Thriller', 'Horror', 'Romance', 'Documentary', 'Fantasy', 'Mystery', 'Animation', 'Family', 'Adventure', 'History', 'War', 'Western'];
export function pickSheet(done) {
  let sel = [...R.picked()];
  const body = () => `<div class="chips" data-row>${PICKABLE.map((g) => `<span class="chip lg fx${sel.includes(g) ? ' sel' : ''}" tabindex="-1" data-act="g" data-v="${esc(g)}">${esc(g)}</span>`).join('')}</div>`;
  const ov = openOverlay(`<div class="sheet hf-picks"><h3>Pick what you like</h3><div class="t-cap" style="margin:-6px 0 8px">Three genres start your rows. Rapt learns the rest from what you watch.</div><div class="inner">${body()}</div>
    <div class="sheet-foot" data-row><span class="btn btn-full fx" tabindex="-1" data-act="done">${sel.length ? `Start my rows · ${sel.length} of 3` : 'Pick up to 3'}</span></div></div>`, {
    focusSel: '.chip',
    onClick: (act, t) => {
      if (act === 'g') {
        const g = t.dataset.v;
        sel = sel.includes(g) ? sel.filter((x) => x !== g) : sel.length < 3 ? [...sel, g] : sel;
        ov.el.querySelectorAll('.chip').forEach((c) => c.classList.toggle('sel', sel.includes(c.dataset.v)));
        ov.el.querySelector('[data-act="done"]').textContent = sel.length ? `Start my rows · ${sel.length} of 3` : 'Pick up to 3';
      } else if (act === 'done') {
        ov.close();
        if (!sel.length) return;
        R.setPicks(sel);
        toast(`Your rows start from ${sel.join(', ')}`);
        refreshRows(true);
        done?.(sel);
      }
    },
  });
}
// Choose channel: the guide's match first, then NBA / League Pass channels, then the Sports group. Remembered per team.
async function chooseChannel(g) {
  const feeds = await findFeeds(g);
  const cands = await channelCandidates();
  const list = [...feeds.map((f) => ({ ch: f.ch, why: f.why })), ...cands.filter((c) => !feeds.some((f) => f.ch.id === c.id)).map((ch) => ({ ch, why: /\bnba\b|league pass/i.test(ch.name) ? 'League' : 'Sports group' }))].slice(0, 24);
  const name = `${g.away.name} at ${g.home.name}`;
  if (!list.length) { toast('No sports channels found. Pick the channel in Live and it will be remembered.', 5000); return go('live'); }
  const ov = openOverlay(`<div class="menu" style="left:48px;top:60px;width:560px;max-height:440px;overflow:hidden"><h3>Where is ${esc(name)}?</h3><div class="sheet-body" style="max-height:360px"><div data-col class="inner">${list.map((x, i) => {
    const p = onNow(guideNow(x.ch));
    return `<div class="lr fx" tabindex="-1" data-act="${i}" style="height:60px"><span class="logo sm">${x.ch.logo ? `<img src="${esc(x.ch.logo)}" alt="">` : esc(initials(chName(x.ch)))}</span><span class="grow ellipsis">${esc(chName(x.ch))}<div class="t-cap ellipsis" style="margin-top:0">${esc(p ? programmeView(x.ch, p).title : '')}</div></span><small>${esc(x.why)}</small></div>`;
  }).join('')}</div></div><div class="t-cap" style="padding:8px 8px 2px">Your pick is remembered for this team.</div></div>`, {
    onClick: (act) => { const x = list[+act]; if (!x) return; ov.close(false); pickFeed(g, x.ch); playLive(x.ch, ringFor(x.ch), ringName(x.ch), { game: g.id }); },
  });
  scrollList(ov.el);
}
async function otherFeeds(g) {
  const feeds = await findFeeds(g);
  if (feeds.length < 2) return chooseChannel(g);
  const ov = openOverlay(`<div class="menu" style="left:48px;top:150px;width:480px"><h3>Other channels for this game</h3><div data-col>${feeds.map((f, i) => `<div class="lr fx" tabindex="-1" data-act="${i}"><span class="grow ellipsis">${esc(chName(f.ch))}</span><small>Feed ${i + 1} of ${feeds.length}</small></div>`).join('')}<div class="lr fx" tabindex="-1" data-act="choose"><span class="grow">Choose another channel</span></div></div></div>`, {
    onClick: (act) => { ov.close(false); if (act === 'choose') return chooseChannel(g); const f = feeds[+act]; pickFeed(g, f.ch); playLive(f.ch, ringFor(f.ch), ringName(f.ch), { game: g.id }); },
  });
}
function cardAct(r, x, node) {
  if (!x && node?.classList.contains('all')) return go(r.see.kind, { shelf: r.see.shelf });
  if (!x) return;
  if (r.type === 'poster') return SH.openItem(x);
  if (r.type === 'game') return push('game', { id: x.id });
  if (r.type === 'channel') return tune(x);
  if (r.type === 'door') return go(x.kind, { shelf: x.shelf });
  if (r.type === 'note') return noProvider() ? go('first', { hub: true }) : go('account', { group: 'addons' });
  if (x.cont) return resumeItem(x.cont.item);
  if (x.show) return playEpisode(x.show.imdb, x.show.name, x.show.next, x.show.meta);
}
function cardHold(r, x, node) {
  if (!x) return;
  if (r.type === 'poster') return posterMenu(node, x, r);
  if (r.type === 'game') return gameMenu(node, x);
  if (r.type === 'channel') return chMenu(node, x);
  if (x.cont) return contMenu(node, x.cont);
  if (x.show) return contextMenu(node, [{ icon: 'play', label: `Play S${x.show.next.season} · E${x.show.next.episode}`, run: () => playEpisode(x.show.imdb, x.show.name, x.show.next, x.show.meta) }, { icon: 'info', label: 'Details', run: () => SH.openItem({ kind: 'series', id: x.show.imdb, imdb: x.show.imdb, name: x.show.name, year: x.show.meta?.year || 0, poster: x.show.meta?.poster || '', genres: [] }) }]);
}

// ---------- drawing and data ----------
// The rows: the page as it was last worked out, until he leaves Home (a new page is swapped in between visits)
function applyPage(p) {
  page = p;
  const keepId = rows[fi]?.id;
  drawStack();
  if (mode === 'rows') {
    const i = rows.findIndex((r) => r.id === keepId);
    fi = i >= 0 ? i : 0;
    mountRows(true); placeRows();
    const c = cardEl(); if (c) focusOwn(c);
  }
}
function refreshRows(force) {
  R.buildPage({ force }).then((p) => { if (!p || !el) return; if (mode !== 'rows' || !page || page.preview || el.hidden) applyPage(p); else pendingPage = p; }).catch(() => {});
}
let pendingPage = null;
// a redraw that keeps the lit line and the row he is on; nothing under the TV player
const softSoon = () => whenIdle(softRedraw);   // (data landing: once the remote is quiet)
function softRedraw(full) {
  if (!el || el.hidden) return;
  if (watching()) { behind = true; return; }
  drawLineup();
  if (full || mode !== 'rows') { if (!pendingPage) { const keep = rows[fi]?.id; drawStack(); const i = rows.findIndex((r) => r.id === keep); fi = i >= 0 ? i : 0; } }
  if (mode === 'rows') {
    // live rows (Continue watching, the NBA, Channels) redraw their cards in place; focus follows the item (data-key)
    const now = rows.some((r) => r.live && mounted[r.id] !== undefined) ? shownRows(page) : [];
    rows.forEach((r) => { if (r.live && mounted[r.id] !== undefined) { const fresh = now.find((x) => x.id === r.id); if (fresh) { r.list = fresh.list; r.reason = fresh.reason; mounted[r.id] = undefined; } } });
    mountRows(); placeRows();
  }
}
function draw() {
  if (watching()) { behind = true; return; }
  if (!el || el.hidden) return;
  drawLineup();
  // Continue watching's copies get their quality checks in the background, 60 s apart (subtitles SPEC 5.3)
  checkCopies(continueRows().slice(0, 16).map((x) => x.item).filter((it) => it.url && (it.kind === 'movie' || it.kind === 'episode')), 'continue');
  if (!rows.length || mode !== 'rows') { drawStack(); }
  if (mode === 'rows') { mountRows(true); placeRows(); }
}

export default {
  name: 'home',
  mount(root) {
    el = root;
    root.innerHTML = `<div class="hf" data-mode="mq">
      <div class="hf-pic"><div class="hf-amb"></div><div class="hf-bd vis"><img alt=""></div><div class="hf-bd"><img alt=""></div><div class="hf-field"></div><div class="hf-flat"></div>
        <div class="hf-cap"></div><div class="hf-sx"></div><div class="hf-sy"></div><div class="hf-st"></div><div class="hf-grain"></div><div class="hf-sr"></div><div class="hf-sb"></div></div>
      <div class="hf-mq"><div class="hf-lineup" data-col></div><div class="hf-note" hidden></div><div class="hf-peek"></div></div>
      <div class="hf-rw"><div class="hf-col"></div><div class="hf-index"></div><div class="hf-stack"></div></div></div>`;
    mq = root.querySelector('.hf-mq'); rw = root.querySelector('.hf-rw'); pic = createPicture(root.querySelector('.hf'), { target: () => (mode === 'rows' ? 0.22 : 0.3), fieldHtml });
    root.addEventListener('click', (e) => {
      const ln = e.target.closest('.hf-e');
      if (ln) return lineAct(lines[+ln.dataset.li], 'ok');
      const c = e.target.closest('.hf-track > .fx');
      if (c) { const i = +c.closest('.hf-row').dataset.ri, r = rows[i]; return cardAct(r, r?.list[+c.dataset.i], c); }
    });
    root.addEventListener('tvhold', (e) => {
      const ln = e.target.closest('.hf-e');
      if (ln) return lineHold(lines[+ln.dataset.li], ln);
      const c = e.target.closest('.hf-track > .fx');
      if (c) { const i = +c.closest('.hf-row').dataset.ri, r = rows[i]; return cardHold(r, r?.list[+c.dataset.i], c); }
    });
    // focus that came from elsewhere (the top bar's Down, a page popped): the halves follow it
    root.addEventListener('tvfocus', (e) => {
      if (own) return;
      const ln = e.target.closest('.hf-e');
      if (ln) { if (mode !== 'mq') setMode('mq'); const j = +ln.dataset.li; if (j !== lit) { lit = j; placeLines(); } else wantPicture(lines[lit]?.v?.picture); return; }
      const c = e.target.closest('.hf-track > .fx');
      if (c) {
        const i = +c.closest('.hf-row').dataset.ri, r = rows[i];
        if (mode !== 'rows') setMode('rows');
        if (i !== fi || +c.dataset.i !== (mem[r.id] || 0)) { fi = i; mem[r.id] = +c.dataset.i; mountRows(); placeRows(); answerFocus(); }
      }
    });
    // Under the launch each redraw is a full style, layout and paint competing with the intro: the lineup is drawn
    // once, the rest after the launch.
    let later = false;
    launchDone.then(() => { if (later) { later = false; redraw(); } warmRows(); });
    // (while the remote is busy it waits for a quiet moment: a poll or data landing never takes a frame from a press)
    const redrawNow = () => { if (current() !== 'home') return; if (!launchOpen()) { later = true; return; } softRedraw(); };
    const redraw = () => whenIdle(redrawNow);
    on('nba', redraw); on('summary', redraw); on('feeds', redraw); on('progress', redraw); on('favs', redraw); on('replays', redraw);
    on('catalog', (k) => { if (k === 'live') { redraw(); warmRows(); } });
    on('league', (k) => { if (k.startsWith('schedule:') || k === 'standings') redraw(); });
    on('player-closed', () => { if (behind) { behind = false; draw(); } });
    // (an episode watched or marked: the next one in Continue watching moves on without leaving Home)
    let showsT = 0;
    const showsSoon = () => { clearTimeout(showsT); showsT = setTimeout(() => { if (current() === 'home') loadLineData(softRedraw).catch(() => {}); }, 1500); };
    on('watched-item', showsSoon); on('player-closed', showsSoon);
    // (a page drawn from the rows come so far, on a first start: the next one goes in at once, focus kept by row)
    on('rows', (p) => { if (!el) return; if (el.hidden || mode !== 'rows' || !page || page.preview) applyPage(p); else pendingPage = p; });
    on('rows-stale', () => { if (current() !== 'home') refreshRows(); });
    on('tmdb', () => refreshRows(true));
    on('addons', () => { if (current() !== 'home') refreshRows(); });
    on('session', () => { page = null; rows = []; lines = []; resetLineData(); mem = {}; fi = 0; metas.clear(); });
    setInterval(redraw, 30000);
  },
  async enter(root, params, { fresh }) {
    // a new visit (the tab chosen again): the Marquee's first line, and the page worked out since the last one
    if (fresh) { if (mode === 'rows') setMode('mq'); lit = 0; touched = false; if (pendingPage) { page = pendingPage; pendingPage = null; rows = []; } }
    draw();   // (the lineup at once: the router focuses its lit line on the next frame)
    if (!page) { const p = await R.cachedPage().catch(() => null); if (p && !page) { page = p; draw(); } }
    loadLineData(softRedraw).catch(() => {});
    if (R.pageStale()) refreshRows();
    ensure('live').then(() => softRedraw()).catch(() => {});
    const g = myGame(); if (g) findFeeds(g);
  },
  entry: (root) => (mode === 'rows' ? cardEl() : null) || root.querySelector(`.hf-e[data-li="${lit}"]`) || root.querySelector('.hf-e'),
  key: onKey,
  back: onBack,
  leave() { barPill(); },
  toTop() { if (mode === 'rows') setMode('mq'); lit = 0; placeLines(); },
};
// What's on now on the Channels row and the channel line: a couple at a time, after the launch
async function warmRows() {
  await launchDone;
  const live = catalog.live; if (!live) return;
  const list = [], seen = new Set(), add = (ch) => { if (ch && !seen.has(ch.id)) { seen.add(ch.id); list.push(ch); } };
  add(lastChannel()); favList('live').forEach((f) => add(live.byId.get(f.id))); S.recents.forEach((id) => add(live.byId.get(id)));
  warm(list.slice(0, 16), { still: () => current() === 'home' }).then((n) => { if (n) softRedraw(); });
  // the lineup's other pictures, so a Down shows its picture inside the 600 ms rest
  for (const l of lines) { const u = l.v?.picture?.url; if (u) { const im = new Image(); im.decoding = 'async'; im.src = u; } }
}
