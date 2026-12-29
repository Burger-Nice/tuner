// The Windows player (desktop SPEC 6, mocks 06 / 07 / 09): mpv embedded in the window (a host window per picture,
// main.js), wearing the TV's v2 bar drawn by the app in the floating layer (float.js: over the picture, in the overlay
// window). It is "the native player" of the TV's protocol (bridge.js): the TV's player.js / replay.js start it with
// play({ mode: 'live' | 'vod', ... }) and send it commands (meta, game, ring, tune, queue, versions, subs, segments…);
// it answers with events (track, progress, need, exit, watched, skip…). Tuning, rings, progress, Continue watching,
// the shield's game data and replays from tip-off are the TV's own code; this draws, plays and answers.
// Modes: theater (the content area, a 40 px title strip with the way back and Windows' caption buttons), full screen
// (F), docked (G: the game panel at the right, the bar in the band under the picture), mini (P: the picture's host
// moves into an always-on-top window of its own; the same mpv, no new stream).
import { host, emitEvent } from './bridge.js';
import { problem, whyFacts } from '../tv/js/reports.js';
import { S, on, emit, settings, saveSettings } from '../tv/js/state.js';
import { catalog } from '../tv/js/catalog.js';
import { gameById, shielded, isSeen } from '../tv/js/games.js';
import { playLive, holdFilm } from '../tv/js/player.js';
import { revealText } from '../tv/js/highlights.js';
import { hm, leftText, fmtTime, teamPalette } from '../tv/js/util.js';
import { ic, esc, menu, radio, confirm, sheet, tileOf, cleanCh, crestImg, floatOpen, closeAllFloats } from './ui.js';
import { floatRoot, setMirror, setPictures, setCursor, onPointerMove, sizeRoot } from './float.js';
import { providerTrouble } from '../tv/js/session.js';
import { limitReached, handOff } from './streams.js';
import { tip } from './keys.js';
import { langName, trackLang } from '../tv/js/subs/lang.js';
import { lagClock, retryWait, clockRows, syncEvent, ownSubtitle, fileSub, insteadOf, pickedOwn, nextAsker, metaAsker } from '../tv/js/hostkit.js';
import { isPlaceholder } from '../tv/js/copies.js';
import * as who from './who.js';
import * as breaks from './breaks.js';
import { runText } from '../tv/js/breakwatch.js';
import { BREAKS, breakMode, breakName } from '../tv/js/breakmode.js';
import { openPerson } from './person.js';
import { partOf } from '../tv/js/who/asked.js';

const T = window.tuner || null;
const MPV = T?.mpv || null;
const MIN = 60e3;
let P = null;            // the session: { s, mode, ring, ringName, index, entries, R, game, versions, subs, seg… }
let M = null;            // mpv's state: { t, d, pause, mute, volume, tracks, w, h, hwdec, buffering, cache, speed }
let mid = '';            // the mpv picture this session plays in
let layout = { mode: 'theater', fs: false, docked: false, mini: false };
let hideT = 0, uiUp = true, lastMove = 0, from = 'Home', fromName = 'home', pausedAt = 0, bannerT = 0, bannerUntil = 0, lastLive = null, failedOnce = false, tabT = 0;
const meta = {};         // channel id -> { now, start, end, next, nextStart, live, fav, kept }
let lastR = null;        // the replay replay.js announced (replay-started), matched to the next vod play by its id
on('replay-started', (R) => { lastR = { R, at: Date.now() }; });
let pending = null;      // a copy picked here that the TV plays as a new play: its time and its note
let lastRing = null;
const pv = () => document.getElementById('dk-player');
export const open = () => !!P && !layout.mini;
export const isLive = () => P?.mode === 'live';
export const theater = () => !!P && !layout.mini;
export const playerOpen = open;

// ---------- the host (bridge.js) ----------
host.impl = {
  async play(o, s) {
    if (P) end({ quiet: true });
    lag.stop();
    if (o.mode === 'live') {
      const ring = o.entries ? unpack(o) : lastRing || [];
      if (!ring.length) return { ok: false, error: 'No channels to play.' };
      lastRing = ring;
      P = { s, mode: 'live', ring, ringName: o.ring || 'All channels', index: Math.max(0, Math.min(ring.length - 1, o.index || 0)), game: null, hist: [] };
    } else if (o.mode === 'vod') {
      if (pending && Date.now() - pending.at < 15000 && pending.id && o.entries?.[0]?.id === pending.id) o.entries[0].startAt = pending.t;
      const R = lastR && Date.now() - lastR.at < 15000 && o.entries?.[0]?.id === lastR.R.id ? lastR.R : null;
      lastR = null;
      P = { s, mode: 'vod', entries: o.entries || [], index: o.index || 0, R, kind: R ? R.kind : 'vod', game: null, seg: {}, done: {} };
    } else if (o.mode === 'replay' && o.replay) {
      const R = o.replay;
      lastR = null;
      P = { s, mode: 'vod', entries: [{ id: R.id, title: R.title, sub: R.sub || '', url: '' }], index: 0, R, kind: R.kind, game: null, seg: {}, done: {}, rp: { li: 0, off: 0, ext: 0, from: null, retried: false } };
    } else return { ok: false, error: 'The player plays live channels, films, episodes and replays.' };
    P.subPrefs = o.subs || null;
    if (!layout.mini) enterTheater();
    const me = P, r = await ensureMpv();
    if (P !== me) return { ok: true };   // (closed, or another play, while the player started)
    if (!r.ok) { P.err = r.error === 'missing' ? 'missing' : r.error || 'The player could not start.'; draw(); return { ok: true }; }
    if (P.rp) openAt(P.R.startAt || 0); else load();
    if (pending && Date.now() - pending.at < 15000) say(pending.say);
    pending = null;
    return { ok: true };
  },
  command(what, arg) {
    if (!P) return;
    const j = () => { try { return typeof arg === 'string' ? (arg ? JSON.parse(arg) : null) : arg; } catch { return null; } };
    if (what === 'meta') { Object.assign(meta, j() || {}); draw(); }
    else if (what === 'game') { P.game = j(); draw(); drawDock(); }
    else if (what === 'ring') { const r = j(); if (r?.entries) { P.ring = unpack(r); P.ringName = r.name; const i = r.tune ? P.ring.findIndex((c) => c.id === String(r.tune)) : -1; if (i >= 0) tune(i); else draw(); } }
    else if (what === 'tune') { const i = P.ring?.findIndex((c) => c.id === String(arg)); if (i >= 0) tune(i); }
    else if (what === 'show-text') say(String(arg || ''));
    else if (what === 'queue') { const q = j(); if (q?.entries && P.mode === 'vod') P.entries.push(...q.entries); draw(); }
    else if (what === 'groups') { const g = j(); if (Array.isArray(g)) groupsMenu(g); }
    else if (what === 'chip') { const c = j(); if (c?.title) say(`${c.title} · ${c.sub || ''}`); }
    else if (what === 'versions') { P.versions = j(); if (P.openCopies) { P.openCopies = false; copiesMenu(); } if (P.err) draw(); }
    else if (what === 'copy') gotCopy(j());
    else if (what === 'subs') { P.subs = j(); applySubPick(); }
    else if (what === 'segments') { const m = j(); if (m) { if (m.ahead) P.segAhead = m; else P.seg[m.id] = m; } }
    else if (what === 'linked') draw();
    else if (what === 'lag-reset') lag.reset();
    else if (what === 'clocks') clocksMenu(j());
    else if (what === 'replay-links') replayLinks(j());
    else if (what === 'replay-extend') replayExtend(j());
    // an add-on episode's next one (titlecopies.js answerNext): what it is, then its best copy
    else if (what === 'next-info') { P.nextInfo = j(); draw(); }
    else if (what === 'queue-next') {
      const q = j() || {};
      if (q.entry && P.mode === 'vod' && !P.entries[P.index + 1]) P.entries.push(q.entry);
      if (q.none) P.nextNone = q;
      P.asker?.answered();
      if (P.wantNext) { P.wantNext = false; if (q.entry) nextEpisode(); else if ((P.ended || M?.eof) && q.none !== 'last') { P.ended = true; endCard(); say(q.say || 'No copy of the next episode yet'); } else say(q.say || (q.none === 'last' ? 'This is the last episode' : 'No copy of the next episode yet')); }
      draw();
    }
  },
  stop: () => end({}),
};
function unpack(o) {
  const [pre, post] = (o.tpl || '').split('{id}');
  return (o.entries || []).map((e) => ({ id: String(e[0]), name: e[1], num: e[2], logo: e[3], url: e[4] || (o.tpl ? `${pre}${e[0]}${post}` : '') }));
}

// ---------- mpv ----------
let making = null;
function ensureMpv() {
  if (!MPV || mid) return Promise.resolve({ ok: true });   // (no MPV: a browser, the views' tests; no picture)
  return making ||= makeMpv().finally(() => { making = null; });
}
async function makeMpv() {
  const id = `pv${Date.now() % 1e6}`;
  const r = await MPV.create(id, { volume: +localStorage.getItem('tuner.dkVol') || 100, mute: false });
  if (!r?.ok) return r || { ok: false };
  if (!P || mid) { MPV.quit(id); return { ok: !!mid }; }   // (closed meanwhile, or a picture was handed over)
  mid = id;
  M = { t: null, d: null, pause: false, mute: false, volume: +localStorage.getItem('tuner.dkVol') || 100, tracks: [], w: 0, h: 0 };
  place();
  return r;
}
// a picture made elsewhere (multiview's audio tile) becomes the player's: the same mpv, no new stream
let adoptedUrl = '';
export function adopt(id, state, url = '') { if (mid && mid !== id) MPV?.quit(mid); mid = id; adoptedUrl = url; M = { t: null, d: null, pause: false, ...(state || {}), tracks: state?.tracks || [] }; }
MPV?.onTick((all) => {
  if (!mid || !all[mid] || !M) return;
  Object.assign(M, all[mid]);
  if (!P) return;
  if (P.recon?.pending) M.pause = false;
  tick();
});
const trackRows = (l) => (l || []).map((t) => ({ id: t.id, type: t.type, lang: t.lang || '', title: t.title || '', codec: t.codec || '', selected: !!t.selected, external: !!t.external, forced: !!t.forced, channels: t['demux-channel-count'] || 0 }));
MPV?.onEvent((e) => {
  if (e.id !== mid || !M) return;
  if (e.type === 'prop') {
    const k = { 'track-list': 'tracks', width: 'w', height: 'h', 'hwdec-current': 'hwdec', 'eof-reached': 'eof', 'paused-for-cache': 'buffering' }[e.name] || e.name;
    if (e.name === 'track-list') M.tracks = trackRows(e.value); else M[k] = e.value;
    if (P?.recon?.pending) M.pause = false;   // (mpv pauses itself at the end of a stream, keep-open: that isn't him pausing)
    if (e.name === 'pause') { pausedAt = M.pause ? Date.now() : 0; mediaKeys(); stands(); }
    if (e.name === 'eof-reached' && e.value) onEnded();
    if (['pause', 'mute', 'volume', 'width', 'hwdec-current', 'track-list', 'paused-for-cache'].includes(e.name)) draw();
    if (e.name === 'track-list' && P) { ownSubs(); applySubPick(); }
  } else if (e.type === 'file-loaded') {
    if (P) { if (P.recon) clearTimeout(P.recon.t); P.playing = true; P.err = null; P.waiting = false; P.loadedAt = Date.now(); P.played = true; P.recon = null; P.stuckAt = 0; failedOnce = false; clearTimeout(P.startT); askNext(); ownSubs(); applySubPick(); draw(); }
    // (the next file's list can be the same as the last one's: no change to hear of, so it is asked for)
    const at = P?.loadedAt; MPV.get?.(mid, 'track-list')?.then((l) => { if (P?.loadedAt === at && P && M && Array.isArray(l)) { M.tracks = trackRows(l); ownSubs(); applySubPick(); draw(); } }).catch(() => {});
  } else if (e.type === 'restart') {
    if (P?.held) { P.held = false; stands(); }   // (its picture is there now: the names)
  } else if (e.type === 'end-file') {
    if (!P) return;
    if (e.reason === 'error') fail(e.error || 'The stream stopped.');
    else if (e.reason === 'eof') onEnded();
  } else if (e.type === 'exit') {
    if (mid === e.id) { mid = ''; M = null; MPV.quit(e.id); if (P) { P.err = e.error || 'The player stopped.'; draw(); } }
  }
});
const mset = (k, v) => (mid && MPV ? MPV.set(mid, k, v) : Promise.resolve());
const mcmd = (args) => (mid && MPV ? MPV.command(mid, args) : Promise.resolve());

// mpv itself stopped: a new one, then what was playing (Try again, another channel)
function reviveMpv() {
  const me = P;
  P.playing = false; P.err = null; P.waiting = true;
  draw();
  ensureMpv().then((r) => {
    if (P !== me) return;
    if (r.ok && mid) { if (layout.mini) hostInMini(); return load(); }
    P.waiting = false; P.err = r.error === 'missing' ? 'missing' : r.error || 'The player could not start.'; draw();
  });
}
function load() {
  if (MPV && !mid) return reviveMpv();
  P.playing = false; P.err = null; P.waiting = true; P.startedAt = Date.now(); P.stuckAt = 0; P.dropped = false; P.offline = null; P.ended = false;
  if (M) { M.eof = false; M.buffering = false; }
  P.subApplied = null; P.subOwn = false; P.lastT = 0;
  const src = sourceNow();
  P.src = src;
  P.subFile = null; P.cueFlag = false;
  P.checked = false; P.clip = false; P.loadedAt = 0;
  draw();
  if (!src?.url) { fail('There is no link to play.'); return; }
  clearTimeout(P.startT);
  const me = P;
  P.startT = setTimeout(() => { if (P === me && !P.playing && !P.err) fail('The stream didn\'t start in 20 seconds.'); }, 20000);
  if (MPV && mid && adoptedUrl && adoptedUrl === src.url) { adoptedUrl = ''; P.playing = true; P.waiting = false; clearTimeout(P.startT); requestAnimationFrame(place); draw(); }   // (multiview's audio tile: it plays already)
  else if (MPV && mid) { adoptedUrl = ''; const held = !!src.entry?.held; if (held) { src.entry.held = false; P.held = true; M.pause = true; } MPV.load(mid, { url: src.url, start: src.startAt || 0, title: titleBlock().name, paused: held }); }   // (held: paused where he left it, back from somebody's page)
  else setTimeout(() => { if (P === me) { P.playing = true; P.waiting = false; draw(); } }, 300);   // (a browser: no picture)
  if (P.mode === 'live') showBanner();
  mediaKeys();
}
function sourceNow() {
  if (P.mode === 'live') {
    const c = P.ring[P.index];
    const ch = catalog.live?.byId.get(c.id) || catalog.live?.byId.get(+c.id) || null;
    return { url: c.url || ch?.sources?.[0]?.url || '', ch: ch || c };
  }
  const e = P.entries[P.index];
  if (!e) return null;
  return { url: e.url, startAt: +e.startAt || 0, entry: e };
}
// error reports: what failed, never which stream (SPEC D10)
function report(why) {
  const e = P.mode === 'vod' ? P.entries[P.index] : null, wf = whyFacts(why);
  problem('play-failed', { stage: P.playing ? 'playing' : 'start', what: P.mode === 'live' ? 'live' : 'vod', source: e?.sourceKind === 'addon' ? 'addon' : S.acc?.type === 'm3u' ? 'm3u' : 'xtream', player: 'mpv', ...wf }, { key: wf.error });
}
function fail(why) {
  if (!P) return;
  clearTimeout(P.startT);
  if (P.offline) return;
  if (P.mode === 'live' && M?.pause && P.played) { P.dropped = true; return; }   // (dropped while paused: asked for again at Play)
  if (navigator.onLine === false) return waitNetwork();
  if (P.mode === 'live' && P.played) return reconnect(why);
  if (P.rp) { if (replayFailed()) return; }
  else if (P.mode === 'vod' && handOver(why)) return;
  if (P.mode === 'live' && !failedOnce && !P.playing) {
    failedOnce = true;
    const me = P, i = P.index;
    setTimeout(() => { if (P === me && P.index === i && !P.playing) load(); }, 1200);
    if (/in 20 seconds/.test(why)) noFeed();   // (it has waited long enough: a game goes to its next channel at once)
    return;
  }
  P.err = why; P.waiting = false;
  report(why);
  copyFailed();
  draw();
  noFeed();
  // the provider's own trouble first (ended, not answering), then its stream limit; an add-on's copy isn't the provider's
  const own = P.mode === 'live' || P.entries[P.index]?.sourceKind !== 'addon', me = P;
  (own ? providerTrouble() : Promise.resolve(null)).then((t) => t || limitReached()).then((x) => { if (x && P === me && P.err === why) { P.err = x; draw(); } });
}
// ---------- a drop, a dead copy, no internet: the TV's rules (PlayerActivity.reconnect, Handover) ----------
const lag = lagClock((sec) => { if (P?.mode === 'live') emitEvent({ type: 'lag', session: P.s, sec }); });
// a live channel that played and dropped: asked for again after 2, 4, 8, 16, 16, 16 s, then the message with Try again
// the app hears of a live channel that doesn't send: a game goes on to its next channel (player.js nextFeed)
const noFeed = () => { if (P?.mode === 'live' && navigator.onLine !== false) emitEvent({ type: 'nofeed', session: P.s, id: chNow()?.id }); };
// a stream that ends within a minute, twice in a row, is a clip in place of the channel ("no event right now")
function endedLive() {
  P.ends = Date.now() - (P.startedAt || 0) < 60e3 ? (P.ends || 0) + 1 : 0;
  reconnect('The stream stopped.');
  if (P.ends === 2) noFeed();
}
function reconnect(why) {
  const r = P.recon ||= { n: 0, limit: 0 }, me = P;
  if (r.pending) return;
  const wait = retryWait(r.limited ? r.limit++ : r.n++, r.limited);
  P.playing = false;
  if (wait == null) { P.recon = null; P.played = false; failedOnce = true; return fail(why); }
  P.waiting = true; P.err = null; r.pending = true;
  r.t = setTimeout(() => { r.pending = false; if (P === me && P.recon === r) load(); }, wait);
  draw();
  if (r.n === 4 && !r.limited) noFeed();
  // the provider's own trouble in words, while it goes on trying
  if (r.n >= 2 || r.limited) providerTrouble().then((t) => t || limitReached()).then((x) => { if (P === me && P.recon === r) { r.why = x; r.limited = !!x?.limit; draw(); } }).catch(() => {});
}
// this PC is offline: the place is kept, and it goes on by itself once the network is back
function waitNetwork() {
  clearTimeout(P.startT); if (P.recon) clearTimeout(P.recon.t);
  P.offline = { at: here() }; P.playing = false; P.waiting = false; P.err = null;
  draw();
}
window.addEventListener('online', () => { const me = P; if (P?.offline) setTimeout(() => { if (P === me && P.offline) again(P.offline.at); }, 2000); });
const here = () => (P.rp ? posNow() * 1000 : P.lastT || +P.entries?.[P.index]?.startAt || 0);
function again(at) { if (P.mode === 'live') return load(); if (P.rp) return openAt(at); P.entries[P.index].startAt = at; load(); }
// a film's or an episode's copy that fails: once more from here when it had played, then the next copy that plays, by
// itself (at most 3 in a row). The provider's copies alone keep the button, as on the TV.
function handOver(why) {
  const e = P.entries[P.index];
  if (!e || P.clip) return false;
  const at = here(), played = P.played;
  if (played && !P.retried) { P.retried = Date.now(); P.played = false; again(at); say('It stopped. Trying again from here…'); return true; }
  const ch = chainOf(e);
  if (!ch.some((c) => !(c.provider || c.source === 'provider'))) return false;
  report(why);
  copyFailed();
  return nextByItself(played || P.retried ? Math.max(0, at - 10) : at);
}
function nextByItself(at) {
  const nx = readyCopy(P.entries[P.index]);
  if (!nx || (P.autoCopies || 0) >= 3) return false;
  P.autoCopies = (P.autoCopies || 0) + 1;
  P.err = null; P.waiting = true; P.playing = false;
  if (mid) mcmd(['stop']);
  switchCopy(nx, at, true);
  say(`That copy didn't play · trying ${copyName(nx)}`, 4000);
  return true;
}
// from the tick: how far behind live the picture is, and a picture that has stood still without data for too long
function watchdog() {
  if (P.playing && M.t > 0) { P.lastT = M.t; if (P.rp) P.rp.at = M.t * 1000 + P.rp.off; }
  if (P.mode === 'live' && P.played) lag.set(P.playing && !M.pause && !M.buffering && !P.recon);
  const stuck = P.playing && M.buffering && !M.pause && !P.err && !P.switching;
  if (!stuck) P.stuckAt = 0;
  else if (!P.stuckAt) P.stuckAt = Date.now();
  else if (Date.now() - P.stuckAt > (P.mode === 'live' ? 12000 : 20000)) { P.stuckAt = 0; fail('The stream stopped sending.'); }
  if (P.retried && P.playing && Date.now() - P.retried > 60e3 && !M.buffering) P.retried = 0;   // (it held: a later stop gets its own second try)
}

// ---------- a replay (catchup/PORT-NATIVE.md): the window's links, from any moment in it ----------
// The first link is the archive's playlist (seeks anywhere); the others are .ts links that start on whole minutes, so a
// seek asks the app for one from that minute. P.rp: { li: the link, off: where it starts in the window (ms) }.
const posNow = () => (!P?.rp ? M?.t || 0 : P.playing && M?.t != null ? M.t + P.rp.off / 1000 : (P.rp.at || 0) / 1000);
const rSrc = () => P.R.sources[P.R.source] || {};
const whole = (l) => l.engine === 'native' || l.engine === 'hls' || /\.(m3u8|mp4|mkv)$/i.test(String(l.url).split('?')[0]);
const minuteFrom = (t) => { const ws = rSrc().windowStart || 0; return Math.max(0, Math.floor((ws + t) / MIN) * MIN - ws); };
function playLink(url, off, at) {
  P.rp.off = off; P.rp.from = null; P.rp.at = at;
  Object.assign(P.entries[0], { url, startAt: Math.max(0, at - off) / 1000 });
  if (M) M.t = P.entries[0].startAt;
  load();
}
function openAt(t) {
  const l = (rSrc().links || [])[P.rp.li];
  if (!l?.url) { fail('There is no link to play.'); return; }
  if (whole(l)) return playLink(l.url, 0, t);
  if (minuteFrom(t) <= 0) return playLink(l.url, 0, 0);
  P.rp.at = t;
  P.rp.from = minuteFrom(t);
  P.rp.off = P.rp.from; if (M) M.t = 0;
  P.waiting = true; P.playing = false; P.err = null;
  if (mid) mcmd(['stop']);
  clearTimeout(P.startT);
  { const me = P; P.startT = setTimeout(() => { if (P === me && !P.playing && !P.err) fail('The replay didn\'t answer.'); }, 20000); }
  emitEvent({ type: 'need', session: P.s, what: 'links', source: P.R.source, at: P.rp.from, link: P.rp.li });
  draw();
}
function replayLinks(o) {
  if (!P?.rp || !o || (o.source != null && o.source !== P.R.source)) return;
  if (o.from != null) {
    if (P.rp.from !== +o.from) return;
    const l = (o.links || [])[Math.min(P.rp.li, (o.links || []).length - 1)];
    if (!l) { fail('There is no link to play.'); return; }
    return playLink(l.url, +o.from, +o.from);
  }
  const x = rSrc(), was = posNow() * 1000, same = JSON.stringify(o.links) === JSON.stringify(x.links);
  if (o.links) x.links = o.links;
  if (o.windowStart) x.windowStart = o.windowStart;
  if (o.tipoffAt != null) P.R.tipoffAt = o.tipoffAt;
  if (o.chapters) P.R.chapters = o.chapters;
  if (o.keepPosition && same) { draw(); return; }   // (Sync: only the chapters moved)
  P.rp.li = 0;
  openAt(o.keepPosition ? was : P.R.tipoffAt || 0);
}
// the link failed: once more when it had played, then the next kind of link from the same moment
function replayFailed() {
  const at = here();
  if (P.played && !P.rp.retried) { P.rp.retried = true; P.played = false; openAt(at); return true; }
  if (P.rp.li + 1 < (rSrc().links || []).length) { P.rp.li++; P.rp.retried = false; P.played = false; openAt(at); return true; }
  P.rp.li = 0; P.rp.retried = false;
  emitEvent({ type: 'source-failed', session: P.s, source: P.R.source });
  return false;
}
function replayEnded() {
  const v = replayView(), pr = P.R.programme, len = pr ? pr.end - pr.start : v.win;
  if (v.src.kind !== 'video' && v.pos < len - 60e3) {   // the link ended before the window did (or it caught up with live): on from here
    if (Date.now() - (P.rp.reopened || 0) > 20e3) { P.rp.reopened = Date.now(); openAt(v.pos); return true; }
    if (v.live) say('You\'ve caught up with live');
  } else if (!pr && v.src.kind !== 'video' && P.rp.ext < (P.R.extensions || 0)) {
    const me = P;
    P.rp.wait = true;
    emitEvent({ type: 'need', session: P.s, what: 'extend', source: P.R.source, count: P.rp.ext, played: v.pos });
    setTimeout(() => { if (P === me && P.rp.wait) { P.rp.wait = false; P.ended = true; draw(); } }, 8000);
    return true;
  }
  return false;
}
function replayExtend(o) {
  if (!P?.rp || !o) return;
  P.rp.wait = false;
  if (o.ended) { P.ended = true; draw(); return; }
  const at = posNow() * 1000;
  P.rp.ext++;
  P.R.windowMs = Math.max(P.R.windowMs, +o.windowMs || 0);
  if (o.links) rSrc().links = o.links;
  P.rp.li = 0;
  openAt(at);
}
function onEnded() {
  if (!P || P.ended || P.clip || P.rp?.wait) return;
  if (P.mode === 'live') { if (P.playing && !P.err) { P.playing = false; M.pause = false; pausedAt = 0; endedLive(); } return; }   // (a live stream that ends: tune it again)
  if (P.rp && replayEnded()) return;
  if (P.mode === 'vod' && !P.R) {
    const i = P.index;
    sendProgress(true);
    if (hasNext()) {
      if ((P.upnext?.cancelled || (upCounts() && upHeld())) && !P.wantNext) { P.ended = true; endCard(); return; }   // (nor does it move on under an open menu)
      goNext();
      return;
    }
  }
  P.ended = true;
  draw();
}
// an episode's next one: lined up by the TV's code (queue), or asked for (an add-on episode: need next)
const isEpisode = () => P?.mode === 'vod' && !P.R && (P.entries[P.index]?.kind === 'episode' || /^episode:/.test(String(P.entries[P.index]?.id || '')) || / E\d+/.test(P.entries[P.index]?.sub || ''));
function askNext(now = false) {
  if (!isEpisode() || P.entries[P.index + 1]) return;
  P.asker ||= nextAsker();
  if (!now && !P.asker.due(M?.d ? M.d - (M.t || 0) : 0)) return;
  P.asker.asked();
  emitEvent({ type: 'need', session: P.s, what: 'next', index: P.index, binge: P.entries[P.index]?.binge || '' });
}
// (each tick: asked again while nothing is lined up; and one he asked for that never got an answer)
function nextTick() {
  if (P.wantNext && P.asker?.noAnswer()) { P.wantNext = false; P.asker.answered(); if (M?.eof) { P.ended = true; endCard(); } say('No answer from your add-ons'); return; }
  if (hasNext() && !P.wantNext && !M?.eof) askNext();
}
const hasNext = () => !!P && (!!P.entries?.[P.index + 1] || (isEpisode() && !P.nextInfo?.last && P.nextNone?.none !== 'last'));
function goNext() {
  if (!P) return;
  emitEvent({ type: 'watched', session: P.s, index: P.index });
  if (P.entries[P.index + 1]) return nextEpisode();
  if (upCounts()) P.upnext = { cancelled: true };
  P.wantNext = true; askNext(true); draw();   // (the card says so: Getting the next episode)
}
const nextLine = () => { const n = P.entries?.[P.index + 1]; return n ? { title: n.title || '', sub: n.sub || '' } : P.nextInfo && !P.nextInfo.last ? { title: P.nextInfo.title || '', sub: P.nextInfo.sub || '' } : { title: '', sub: '' }; };
function nextEpisode() {
  if (!P || !P.entries[P.index + 1]) return;
  sendProgress(true);
  P.index++; freshEpisode();
  emitEvent({ type: 'track', session: P.s, index: P.index });
  if (P.segAhead) { P.seg[P.segAhead.id] = P.segAhead; P.segAhead = null; }
  load();
}
// what was known about the episode before doesn't count for this one
function freshEpisode() { Object.assign(P, { upnext: null, ended: false, autoCopies: 0, done: {}, nextInfo: null, nextNone: null, asker: null, wantNext: false, played: false, retried: 0, subPicked: false, subs: null }); }
let progN = 0;
function tick() {
  if (!P || !M) return;
  // (a moment after the file opened: until then the length can still be the one before's)
  if (!P.checked && P.loadedAt && Date.now() - P.loadedAt > 500) clipCheck(M.d);
  if (P.clip) return;
  watchdog();
  if (!P) return;
  if (P.mode === 'vod' && M.t > 0) placeTick(M.pause, M.t);
  if (P.playing && !P.err) nextTick();
  if (film() && P.playing && !M.pause && mid) who.playing(P.entries[P.index]?.id, M.t);
  if (P.mode === 'live') askMeta([chNow().id]);
  segments();
  if (++progN % 2 === 0) drawTrack();
  if (P.waiting && P.playing === false && M.t > 0) { P.waiting = false; P.playing = true; draw(); }
  if (pausedAt && Date.now() - pausedAt > 120e3 && !P.dim) { P.dim = true; draw(); mediaKeys(); }   // (the OLED rule: paused 2 min, the controls fade)
}
// Who is that? (who.js): a film or an episode that stands still is looked at, and again after a seek while paused
const film = () => P?.mode === 'vod' && !P.R && !P.err && !P.clip;
function stands(now = false) { if (mid && film() && M?.pause && !M.eof && !P.ended && !layout.mini) who.paused(mid, { now }); else who.gone(); }
who.onRedraw(() => { if (P && !layout.mini) draw(); });
// where the picture itself is inside the layer (the black bars around it left out; Fill has none)
function pictureRect() {
  const st = stageRect(), vw = M?.w, vh = M?.h;
  if (!st || !vw || !vh) return null;
  const r = besideRect(st), k = (P.fill ? Math.max : Math.min)(r.w / vw, r.h / vh), w = vw * k, h = vh * k;
  return { x: r.x - st.x + (r.w - w) / 2, y: r.y - st.y + (r.h - h) / 2, w, h };
}
// beside the cast the picture stands between the title and the buttons, a little smaller where it has to be, so that its edge
// doesn't cut through them; not where that would cost it a fifth of its size
const ABOVE = 80, BELOW = 178, side = () => (innerWidth < 1200 ? 0 : 48);   // (its sides are the bar's, or the window's where that is small)
function besideRect(st) {
  if (!document.body.classList.contains('who-side') || P.fill || !M?.w || !M?.h) return st;
  const free = st.h - ABOVE - BELOW, w = st.w - 2 * side(), h = Math.min(st.h, (w * M.h) / M.w);
  return free < h * 0.8 ? st : { x: st.x + side(), y: st.y + ABOVE, w, h: free };
}
function whoHtml() {
  if (!film() || !M?.pause || upnextHtml() || P.dim) return '';
  const st = stageRect();
  return st ? who.tags(pictureRect(), { top: 120, bottom: st.h - 190, deep: st.h - 172, w: st.w }) : '';
}
const personPage = (p) => openPerson({ film: holdFilm(), role: partOf(p), tmdb: p.tmdb, imdb: p.imdb, name: p.name, photo: p.photos?.[0] });
function whoSheet() { if (film()) oneMenu('p-who', openWho); }
function openWho() { if (!M?.pause) { togglePause(); stands(true); } else if (!who.state()) stands(true); const from = posNow(); who.castSheet(personPage, whoSide, (s) => (s === 'back' ? seekTo(from) : seekBy(s)), () => (Math.abs(posNow() - from) > 1 ? fmtTime(from) : ''), () => fmtTime(posNow())); }
// the picture beside the cast instead of under it, where the window has the room
function whoSide(on) {
  const side = on && innerWidth >= 1020;
  document.body.classList.toggle('who-side', side);
  if (P && !layout.mini) place();
  return side;
}
// where he is, every 5 s while it plays; paused, once (an account is told then too), not again until it moves
function placeTick(paused, t) {
  if (paused && P.placeAt === t) return;
  if (!paused && Date.now() - (P.lastProg || 0) <= 5000) return;
  P.placeAt = paused ? t : null;
  sendProgress(paused);
  if (paused) emit('player-paused');
}
function sendProgress(final) {
  if (!P || P.mode !== 'vod' || !M || !maySave()) return;
  P.lastProg = Date.now();
  if (P.rp) { if (P.playing || final) emitEvent({ type: 'position', session: P.s, played: posNow() * 1000, duration: rSrc().kind === 'video' && M.d ? M.d * 1000 : 0 }); return; }
  const d = P.R ? P.R.windowMs / 1000 : M.d;
  if (!d || !isFinite(d)) return;
  emitEvent({ type: 'progress', session: P.s, index: P.index, t: M.t || 0, d, final: !!final });
}
// the player closes; quiet: another play replaces it (its exit carries where you got to)
function end({ quiet = false } = {}) {
  if (!P) return;
  const was = P;
  breaks.drop();
  if (P.played) sendProgress(true);
  if (P.recon) clearTimeout(P.recon.t);
  const t = P.rp ? posNow() : M?.t || 0, d = was.R ? was.R.windowMs / 1000 : maySave() ? M?.d || 0 : 0;   // (0: nothing is saved)
  P = null;
  clearTimeout(was.startT); clearTimeout(hideT); clearTimeout(bannerT);
  emitEvent({ type: 'exit', session: was.s, index: was.index, t, d: isFinite(d) ? d : 0, played: was.R ? t * 1000 : undefined });
  if (quiet) { if (mid) mcmd(['stop']); return; }
  if (mid) { MPV?.quit(mid); mid = ''; M = null; }
  if (layout.mini) { T?.mini?.close(); layout.mini = false; setMirror('mini', false); floatRoot('mini').innerHTML = ''; }
  exitTheater();
  mediaKeys();
  emit('player-ui');
  emit('desktop-player-closed');
}
export const closePlayer = () => end({});

// ---------- a link that only downloads (copies/RANKING.md 2.2): the add-on sent its short "downloading" clip ----------
// Known once the length is: the clip stops, nothing is saved for it, and the next copy that plays starts by itself (at
// most 3 in a row, and never when he chose the download). With none, the card says what is happening.
const isAddon = (e) => e?.sourceKind === 'addon';
const readyCopy = (e) => { const k = playingKey(e); return chainOf(e).find((y) => y.key !== k && !y.failed && !y.clip && !y.notReady) || null; };
function clipCheck(d) {
  const e = P?.mode === 'vod' && !P.R ? P.entries[P.index] : null;
  if (!e || P.checked || !isAddon(e) || !(d > 0) || !isFinite(d)) return;
  P.checked = true;
  if (!isPlaceholder({ sec: d, runtime: +e.runtime || 0, episode: /^episode:/.test(String(e.id)), download: !!e.download })) return;
  P.clip = true;
  mset('pause', true); if (M) M.pause = true;
  const k = playingKey(e) || e.copyKey, c = chainOf(e).find((y) => y.key === k);
  if (c) c.clip = true;
  emitEvent({ type: 'copy-notready', session: P.s, key: k });
  P.err = { clip: true }; P.waiting = false;
  const next = e.download ? null : readyCopy(e);
  if (next && (P.autoCopies = (P.autoCopies || 0) + 1) <= 3) { P.err.next = copyName(next); switchCopy(next, +e.startAt || 0); }
  draw();
}
// what may be saved: nothing for the clip, and nothing before it is known not to be one
const maySave = () => !P?.clip && (P?.checked || !isAddon(P?.entries?.[P.index]));
function clipWords() {
  const e = P.entries[P.index], what = /^episode:/.test(String(e?.id)) ? 'episode' : 'film';
  if (P.err.next && P.switching) return { b: 'That link only downloads', p: `Getting the next copy: ${P.err.next}…` };
  return { b: 'Downloading to your debrid service', p: `${e?.source || 'Your add-on'} has started it, and the ${what} plays once it's there. Small ones take a few minutes, big ones longer. It waits in Saved › Downloading.` };
}

// ---------- the layout: theater, full screen, docked, mini ----------
function enterTheater() {
  const { current } = window.__dkNav || {};
  void current;
  const scr = document.body.dataset.screen || 'home';
  fromName = scr;
  from = { home: 'Home', live: 'Live', nba: 'NBA', game: 'the game', team: 'NBA', lib: document.querySelector('.pg-lib h1')?.textContent || 'Movies', detail: document.querySelector('.pg-detail h1')?.textContent || document.querySelector('.pg-detail .logo')?.alt || 'Back', search: 'Search', saved: 'Saved', account: 'Account' }[scr] || 'Back';
  layout.mini = false;
  document.body.classList.add('playing');
  document.documentElement.classList.add('theater');   // (the bar is the 40 px strip; the overlay window gets the class too)
  pv().hidden = false;
  pv().innerHTML = '<div class="pv-stage"><div class="pv-black"></div></div><div class="pv-band"></div><aside class="pv-dock" hidden></aside>';
  wireStage();
  uiUp = true;
  setMirror('main', false);   // (until mpv's picture is placed: then the overlay draws the controls over it)
  emit('player-ui');
  requestAnimationFrame(place);
  showUi();
}
function exitTheater() {
  document.body.classList.remove('playing', 'docked', 'fs', 'who-side');
  document.documentElement.classList.remove('theater');
  layout.docked = false;
  if (layout.fs) { T?.win?.fullscreen(false); layout.fs = false; }
  pv().hidden = true; pv().innerHTML = '';
  floatRoot('main').querySelector('.pv-layer')?.remove();
  setPictures('main', []);
  setMirror('main', false);
  setCursor('main', '');
  emit('player-ui');
}
// the picture's rect: the stage (theater: under the strip; docked: the top of the area left of the panel at 16:9)
function stageRect() {
  const st = pv()?.querySelector('.pv-stage');
  if (!st) return null;
  const r = st.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}
function place() {
  if (!P || layout.mini) return;
  const st = stageRect();
  if (!st) return;
  const r = besideRect(st);
  if (mid && MPV) T.host.rect(mid, r);
  setPictures('main', [{ id: mid || 'pv', ...r }], onPicture);
  setMirror('main', !!(mid && MPV));
  draw();
  placeLayer();   // (the same controls in a window of another size: draw() has nothing to do then)
  if (breaks.active() && layout.docked) drawDock();   // (what fits is worked out from the window)
}
window.addEventListener('resize', () => { if (P && !layout.mini) requestAnimationFrame(place); });
T?.win?.onState?.((s) => { if ('fullscreen' in s && P) { layout.fs = !!s.fullscreen; document.body.classList.toggle('fs', layout.fs); setTimeout(place, 60); } if (s.hidden && P && !M?.pause) mset('pause', true); });
// the stage itself (a browser has no overlay: the page takes the pointer)
function wireStage() {
  const st = pv().querySelector('.pv-stage');
  st.addEventListener('click', () => onPicture({ type: 'click' }));
  st.addEventListener('dblclick', () => onPicture({ type: 'dblclick' }));
  st.addEventListener('wheel', (e) => { e.preventDefault(); onPicture({ type: 'wheel', dy: e.deltaY }); }, { passive: false });
  st.addEventListener('contextmenu', (e) => { e.preventDefault(); onPicture({ type: 'contextmenu', x: e.clientX, y: e.clientY }); });
  st.addEventListener('mousemove', () => showUi());
  pv().querySelector('.pv-dock').addEventListener('click', dockClick);
}
// the picture's own verbs (SPEC 6.2): click pauses, double-click is full screen, the wheel is volume, right-click Options
function onPicture(ev) {
  if (!P) return;
  if (layout.mini && ev.win === 'mini') return miniPointer(ev);
  showUi();
  if (ev.type === 'click') togglePause();
  else if (ev.type === 'dblclick') { togglePause(); fullscreen(); }
  else if (ev.type === 'wheel') volume(ev.dy < 0 ? 5 : -5);
  else if (ev.type === 'contextmenu') options({ x: ev.x, y: ev.y });
}
onPointerMove((ev) => { if (!P) return; if (ev.win === 'mini') return miniHover(true); showUi(); });
document.addEventListener('mousemove', () => { if (P && !layout.mini) showUi(); }, { passive: true });
export function fullscreen(on = !layout.fs) { layout.fs = on; T?.win?.fullscreen(on); document.body.classList.toggle('fs', on); setTimeout(place, 80); }
// Break mode (breaks.js): the ads quiet, the picture docked beside the stats, and back when the game is
let breakAll = false;    // (its box score with every player)
let breakDock = false;   // the panel is up for the break, not because he opened it
breaks.start({
  now: () => (P?.mode === 'live' && mid ? { mid, chId: chNow()?.id, gameId: P.game?.id, going: !!P.playing && !M?.pause && !M?.buffering && !P.err && !P.recon && !document.hidden } : null),
  enter: () => breakIn(),
  leave(seen) { if (seen && P && !layout.mini) say('The game is back', 1800, 'hi'); const mine = breakDock; breakDock = breakAll = false; document.body.classList.remove('brk'); if (!P) return; if (mine && layout.docked && !layout.mini) showDock(false); else { place(); drawDock(); } draw(); },
});
function breakIn() { if (!P) return; if (!layout.mini) document.body.classList.add('brk'); if (!layout.docked && !layout.mini) { showDock(true); breakDock = true; } else { place(); drawDock(); } draw(); }
function breakBack() { breaks.wave(); say('Full picture and sound until the next break', 3500, 'hi'); }
function dock(on = !layout.docked) {
  if (on && !layout.docked && breaks.canQuiet()) { breaks.quiet(); return; }
  if (breaks.active() && !on) { showDock(false); breakBack(); return; }
  showDock(on);
}
function showDock(on) {
  if (!P) return;
  if (on && !P.game && !P.R?.gameId) { say('No game on this channel'); return; }
  layout.docked = on;
  document.body.classList.toggle('docked', on);
  pv().querySelector('.pv-dock').hidden = !on;
  drawDock();
  requestAnimationFrame(place);
}
// controls up on any move or key, hidden after 3 s of rest (never while paused); the pointer hides with them
function showUi() {
  const now = Date.now();
  if (now - lastMove < 60 && uiUp) return;
  lastMove = now;
  if (P?.dim) { P.dim = false; }
  if (!uiUp) { uiUp = true; draw(); }
  setCursor('main', '');
  clearTimeout(hideT);
  hideT = setTimeout(hideUi, 3000);
}
function hideUi() {
  if (!P || layout.mini) return;
  if (M?.pause || P.err || P.ended || document.querySelector('#floats .fl')) { hideT = setTimeout(hideUi, 3000); return; }
  uiUp = false;
  setCursor('main', 'none');
  draw();
}

// ---------- what the screen says ----------
const chNow = () => (P?.mode === 'live' ? P.ring[P.index] : null);
const isGame = () => !!(P?.R?.gameId || P?.game);
function replayView() {
  const R = P.R, src = R.sources?.[R.source] || {};
  const ws = src.windowStart || 0, win = R.windowMs || 0;
  const pos = posNow() * 1000;
  const livePt = ws ? Math.max(0, Math.min(win, Date.now() - ws - (src.delay || 0) * 1000)) : win;
  const chapters = (R.chapters || []).filter((c) => c.at <= livePt);
  const cur = [...chapters].reverse().find((c) => c.at <= pos + 2000);
  const nextCh = chapters.find((c) => c.at > pos + 5000 && c.key !== 'tip');
  const hiddenNow = R.hidden && !(R.gameId && isSeen(gameById(R.gameId) || { id: R.gameId }));
  return { R, ws, win, pos, livePt, chapters, cur, nextCh, hiddenNow, src, live: livePt < win - 60e3 && Date.now() - ws < win };
}
const chapterWord = (c) => (!c ? '' : c.key === 'tip' ? 'Q1' : c.label);
const resTag = () => { const h = M?.h || 0; return h >= 2000 ? '4K' : h >= 1000 ? '1080p' : h >= 700 ? '720p' : h ? `${h}p` : ''; };
function titleBlock() {
  if (P.mode === 'live') {
    const c = chNow(), m = meta[c.id] || {}, g = P.game;
    return { name: g ? g.title : m.now || cleanCh(c.name), sub: [c.num ? String(c.num) : '', cleanCh(c.name), m.end ? `until ${hm(m.end)}` : '', resTag()].filter(Boolean), what: g?.hidden ? `${ic('eyeOff')}Score hidden · the spoiler shield` : m.next ? `Next · ${esc(m.next)}` : '', live: true };
  }
  const e = P.entries[P.index] || {};
  if (P.R) {
    const R = P.R, ch = R.sources?.[R.source]?.channel;
    return { name: R.title, sub: [cleanCh(ch?.name || ''), R.kind === 'game' ? 'From tip-off' : 'Replay', resTag()].filter(Boolean), what: `<span class="tick">${ic('tick')}</span>${R.kind === 'programme' ? 'From the start' : 'From tip-off'} · the archive copy` };
  }
  const label = e.label ? `${esc(e.label)}${e.source && e.source !== 'provider' ? ` · ${esc(e.source)}` : ''}` : '';
  return { name: e.title || '', sub: [e.sub || '', resTag()].filter(Boolean), what: label ? `<span class="tick">${ic('tick')}</span>${label}` : '' };
}
function corner() {
  if (P.R) {
    const v = replayView();
    if (P.R.kind === 'game' || P.R.gameId) {
      const where = v.cur ? `You're in ${chapterWord(v.cur)}` : 'Before tip-off';
      const gap = v.live ? Math.round((v.livePt - v.pos) / MIN) : 0;
      const behind = v.live && gap >= 1 ? `${gap >= 60 ? `${Math.floor(gap / 60)} h ${gap % 60} min` : `${gap} min`} behind live` : '';
      return v.hiddenNow ? [`${ic('eyeOff')}Score hidden`, esc([where, behind].filter(Boolean).join(' · '))] : [esc(where), esc(behind || 'Replay')];
    }
    const left = Math.max(0, v.win - v.pos) / 1000;
    return [`Ends at ${hm(Date.now() + left * 1000)}`, leftText(left)];
  }
  if (P.mode === 'live') {
    const g = P.game;
    if (g) {
      if (g.hidden) return [`${ic('eyeOff')}Score hidden`, esc(g.started === false ? g.clock : 'Live')];
      const sc = g.score && g.score[0] != null ? `<span class="pv-sc">${esc(g.away?.abbr || '')} ${esc(g.score[0])}<i>–</i>${esc(g.score[1])} ${esc(g.home?.abbr || '')}</span>` : '';
      return [`${sc}${esc(g.clock || '')}`, g.synced != null || g.delay ? `The score waits ${g.delay ?? 42} s for the picture` : ''];
    }
    const m = meta[chNow().id] || {};
    return m.end ? [`Ends at ${hm(m.end)}`, leftText((m.end - Date.now()) / 1000)] : ['', ''];
  }
  const d = M?.d, t = M?.t || 0;
  if (P.ended) return ['Finished', ''];
  if (M?.pause && d) return ['Paused', `Ends at ${hm(Date.now() + (d - t) * 1000)} if you play now`];
  return d ? [`Ends at ${hm(Date.now() + (d - t) * 1000)}`, leftText(d - t)] : ['', ''];
}
function trackModel() {
  if (P.R) {
    const v = replayView();
    const ticks = v.chapters.map((c) => ({ at: c.at / v.win, label: c.label === 'Halftime' ? 'Half' : c.key === 'tip' ? 'Tip-off' : c.label, on: v.cur === c }));
    return { p: v.pos / v.win, live: v.live ? v.livePt / v.win : null, ahead: v.live ? v.livePt / v.win : null, ticks, left: fmtTime(v.pos / 1000), right: v.hiddenNow ? 'End hidden' : `−${fmtTime((v.win - v.pos) / 1000)}`, endHidden: v.hiddenNow, seek: true, dur: v.win / 1000 };
  }
  if (P.mode === 'live') {
    const m = meta[chNow().id] || {};
    const p = m.start && m.end ? (Date.now() - m.start) / (m.end - m.start) : 1;
    return { p: Math.max(0, Math.min(1, p)), live: null, ticks: [], left: m.start ? hm(m.start) : '', right: m.end ? hm(m.end) : '', liveEnd: true, seek: false };
  }
  const d = M?.d || 0, t = M?.t || 0;
  const seg = segNow();
  const ticks = seg ? [...(seg.intro || []), ...(seg.credits || [])].filter((w) => w.start > 0 && d).map((w) => ({ at: w.start / 1000 / d, label: '' })) : [];
  return { p: d ? t / d : 0, ticks, left: fmtTime(t), right: d ? `−${fmtTime(d - t)}` : '', seek: d > 0, dur: d };
}
const pct = (x) => `${(Math.max(0, Math.min(1, x || 0)) * 100).toFixed(2)}%`;

// ---------- drawing (the float layer) ----------
const HINTS = 'tuner.dkHint';
const hintDue = (k) => { try { return ((JSON.parse(localStorage.getItem(HINTS) || '{}'))[k] || 0) < 5; } catch { return false; } };
const hintSeen = (k) => { try { const m = JSON.parse(localStorage.getItem(HINTS) || '{}'); m[k] = (m[k] || 0) + 1; localStorage.setItem(HINTS, JSON.stringify(m)); } catch { /* none */ } };
function hintLine() {
  const k = P.mode === 'live' ? (P.game ? 'game' : 'live') : P.R ? 'replay' : P.entries[P.index]?.kind === 'episode' || P.entries.length > 1 ? 'episode' : 'film';
  if (!hintDue(k)) return '';
  if (!P.hinted) { P.hinted = true; hintSeen(k); }
  const H = {
    episode: 'Space Pause · ← → 10 s · ↑ ↓ Volume · F Full screen · P Mini player · C Subtitles · W Who is that? · ? All shortcuts',
    film: 'Space Pause · ← → 10 s · ↑ ↓ Volume · F Full screen · C Subtitles · W Who is that? · ? All shortcuts',
    game: `Space Pause · End Back to live · ${breaks.active() ? '' : breaks.canQuiet() ? 'G Quiet the ads · ' : 'G Game panel · '}P Mini player · PgUp PgDn Feeds · ? All shortcuts`,
    live: 'PgUp PgDn Zap · 0–9 Channel · L Channels · F Full screen · P Mini player · ? All shortcuts',
    replay: 'Space Pause · ← → 1 min · End Back to live · G Game panel · ? All shortcuts',
  };
  // one line: what is said on the buttons too goes first
  if (breaks.active()) return '';   // (the way back is there: breakHtml)
  const keep = H[k].split(' · '), room = (floatRoot('main').querySelector('.pv-bottom')?.offsetWidth || innerWidth - 96) / 7;
  for (const x of [/^F /, /^P /, /^↑/, /^C /]) if (keep.join(' · ').length > room) { const i = keep.findIndex((s) => x.test(s)); if (i > 0) keep.splice(i, 1); }
  return `<div class="pv-hint">${esc(keep.join(' · ').replace('Space Pause', M?.pause ? 'Space Play' : 'Space Pause'))}</div>`;
}
const disc = (act, icon, label, key, cls = '') => `<button class="pv-k ${cls}" data-act="${act}" aria-label="${esc(label)}" data-tip="${esc(tip(label, key))}">${icon}</button>`;
function buttonsHtml() {
  const paused = !!M?.pause, game = isGame(), live = P.mode === 'live' && !P.R;
  const step = game ? 60 : 10;
  const left = [disc('pause', ic(paused ? 'play' : 'pause'), paused ? 'Play' : 'Pause', 'p-pause', 'big')];
  if (!live) {
    if (game) left.push(disc('start', ic('prev'), 'From tip-off', 'l-start'));
    left.push(`<button class="pv-k" data-act="rew" data-tip="${esc(tip(`Back ${step === 60 ? '1 min' : '10 s'}`, 'p-seek'))}">${ic('rew')}<small>${step === 60 ? '1m' : '10'}</small></button>`, `<button class="pv-k" data-act="fwd" data-tip="${esc(tip(`Forward ${step === 60 ? '1 min' : '10 s'}`, 'p-seek'))}">${ic('fwd')}<small>${step === 60 ? '1m' : '10'}</small></button>`);
  } else left.push(disc('zapup', ic('chevU'), 'Channel up', 'l-zap'), disc('zapdown', ic('chevD'), 'Channel down', 'l-zap'));
  const acts = [];
  const sk = skipNow();
  if (sk) acts.push(`<button class="pv-act on" data-act="skip-seg">${ic('fwd')}${esc(sk.label)}<span class="k">Enter</span></button>`);
  if (P.R && (P.R.gameId || P.R.kind === 'game')) {
    const v = replayView();
    if (v.nextCh) acts.push(`<button class="pv-act" data-act="skipch">Skip to ${esc(v.nextCh.label === 'Halftime' ? 'Half' : v.nextCh.label)} ${ic('chevR')}</button>`);
    if (v.live && P.R.live) acts.push(`<button class="pv-act" data-act="tolive"><span class="a-live compact">Live</span>Back to live</button>`);
  } else if (live && P.game?.kept && P.game?.started) acts.push(`<button class="pv-act" data-act="tipoff">${ic('tipoff')}From tip-off</button>`);
  if (film() && paused) acts.push(who.button());
  if (hasNext()) acts.push(`<button class="pv-act" data-act="next" data-tip="${esc(tip('Next episode', 'p-next'))}">Next episode ${ic('chevR')}</button>`);
  if (P.mode === 'vod' && !P.R && P.entries.length > 1) acts.push(`<button class="pv-act" data-act="eps" data-tip="${esc(tip('Episodes', 'p-eps'))}">${ic('list')}Episodes</button>`);
  const quiet = !layout.docked && breaks.canQuiet();
  if (game && !breaks.active()) acts.push(`<button class="pv-act${layout.docked ? ' sel' : ''}" data-act="panel" data-tip="${esc(tip(layout.docked ? 'Hide the panel' : quiet ? 'Quiet the ads' : 'Game panel', 'p-panel'))}">${ic(quiet ? 'mute' : 'panel')}${quiet ? 'Quiet the ads<span class="k">G</span>' : 'Game panel'}</button>`);
  const vol = Math.round(M?.volume ?? 100);
  const small = breaks.active() && layout.docked && innerWidth < 1600;   // (a break on a small screen: the stats get the room, the rest is in Options and on the keys)
  const right = [
    disc('subs', ic('cc'), 'Subtitles', 'p-subs'),
    `<span class="pv-vol${floatRoot('main').querySelector('.pv-vol.hov') ? ' hov' : ''}" data-hover="1"><button class="pv-k" data-act="mute" data-tip="${esc(tip(M?.mute ? 'Unmute' : 'Mute', 'p-mute'))}">${ic(M?.mute || vol === 0 || (breaks.active() && breakMode() === 'silent') ? 'mute' : breaks.active() ? 'volLow' : 'vol')}</button><span class="vs"><span class="vt" data-act="volset"><i style="width:${M?.mute ? 0 : Math.min(100, vol)}%"></i></span><b>${M?.mute ? 0 : vol}</b></span></span>`,
    disc('options', ic('sliders'), 'Options', 'p-options'),
    disc('mini', ic('pip'), 'Mini player', 'p-mini'),
    disc('full', ic(layout.fs ? 'unfull' : 'full'), layout.fs ? 'Leave full screen' : 'Full screen', 'p-full'),
  ];
  if (small) { right.splice(3, 1); right.shift(); }
  const tight = small || document.body.classList.contains('who-side') && innerWidth < 1100;   // (a class of its own: the overlay window doesn't have the page's body)
  return `<div class="pv-btns${tight ? ' tight' : ''}">${left.join('')}<span class="pv-acts">${acts.join('')}</span><span class="sp"></span>${right.join('')}</div>`;
}
function trackHtml() {
  const m = trackModel();
  const marks = m.ticks.filter((t, i, l) => t.label && !l.slice(0, i).some((x) => Math.abs(x.at - t.at) < 0.05)).map((t) => `<span class="ch${t.on ? ' on' : ''}" style="left:${pct(t.at)}">${esc(t.label)}</span>`).join('');
  return `<div class="pv-track${m.seek ? ' seek' : ''}" style="--p:${pct(m.p)}" data-act="${m.seek ? 'seekbar' : ''}"><div class="t"></div>${m.ahead != null ? `<div class="ahead" style="left:${pct(m.ahead)}"></div>` : ''}<div class="pp"></div>${m.ticks.map((t) => `<div class="tick" style="left:${pct(t.at)}"></div>`).join('')}${m.live != null ? `<div class="ld" style="left:${pct(m.live)}"></div>` : ''}${m.seek ? '<div class="th"></div>' : ''}<div class="bub" hidden></div></div>
    <div class="pv-ends"><span class="l">${esc(m.left)}</span>${marks}${m.live != null ? `<span class="a-live compact" style="left:${pct(m.live)}">Live</span>` : ''}<span class="r">${m.endHidden ? `${ic('eyeOff')}End hidden` : m.liveEnd ? '<span class="a-live compact">Live</span>' : esc(m.right)}</span></div>`;
}
function msgHtml() {
  if (P.offline) return `<div class="pv-msg"><b>This PC is offline</b><p>${P.mode === 'live' ? 'The channel comes back' : 'It goes on from here'} by itself once the internet is back.</p><div class="act"><button class="pill noicon" data-act="retry">Try now</button><button class="ghost" data-act="close">Close</button></div></div>`;
  if (P.recon && (P.recon.n > 1 || P.recon.limited)) return `<div class="pv-msg"><b>${esc(P.recon.why?.limit ? P.recon.why.text : P.recon.why?.title || 'The channel dropped out')}</b><p>${esc(P.recon.why?.limit ? 'Stop it on the other device.' : P.recon.why?.text || 'The provider stopped sending it.')} Trying again by itself…</p><div class="act"><button class="pill noicon" data-act="retry">Try now</button><button class="ghost" data-act="close">Close</button></div></div>`;
  if (P.err) {
    if (P.err === 'missing') return '<div class="pv-msg"><b>The player is not installed</b><p>Rapt\'s copy of mpv is missing. Reinstall Rapt from the GitHub release.</p><div class="act"><button class="pill noicon" data-act="reinstall">Get Rapt</button></div></div>';
    if (P.err.clip) {
      const w = clipWords(), nc = P.switching ? null : nextCopy();
      return `<div class="pv-msg"><b>${esc(w.b)}</b><p>${esc(w.p)}</p>${nc ? `<p class="nx">Next: ${esc(nc.line)}</p>` : ''}<div class="act">${P.switching ? '' : `${nc ? '<button class="pill noicon" data-act="nextcopy">Play the next copy</button>' : ''}<button class="${nc ? 'ghost' : 'pill noicon'}" data-act="retry">Check again</button>`}<button class="ghost" data-act="close">Close</button></div></div>`;
    }
    const lim = typeof P.err === 'object' && P.err.limit;
    const nx = lim ? null : nextCopy();
    return `<div class="pv-msg"><b>${esc(lim ? P.err.text : P.err.title || 'This stream stopped')}</b><p>${lim ? 'Stop it on the other device, then try again.' : esc(P.err.text || String(P.err))}</p>${nx ? `<p class="nx">Next: ${esc(nx.line)}</p>` : ''}<div class="act">${nx ? '<button class="pill noicon" data-act="nextcopy">Try the next copy</button>' : ''}<button class="${nx ? 'ghost' : 'pill noicon'}" data-act="retry">Try again</button><button class="ghost" data-act="external">Open in mpv's own window</button></div></div>`;
  }
  const slow = (P.waiting && Date.now() - (P.startedAt || 0) > 2000) || M?.buffering;
  return slow ? '<div class="pv-msg spin-only"><span class="spin"></span></div>' : '';
}
function bannerHtml() {
  if (P.mode !== 'live' || Date.now() > bannerUntil) return '';
  const c = chNow(), m = meta[c.id] || {};
  const p = m.start && m.end ? (Date.now() - m.start) / (m.end - m.start) : 0;
  return `<div class="pv-banner">${tileOf(c)}<div class="col"><div class="no">${esc(String(c.num || ''))} · ${esc(cleanCh(c.name))}${P.game ? '' : ' <span class="a-live compact">Live</span>'}</div><b>${esc(P.game ? P.game.title : m.now || 'No guide information')}</b>${m.start ? `<div class="tm">${hm(m.start)} – ${hm(m.end)}<span class="bar4"><i style="width:${pct(p)}"></i></span>${m.next ? `<span>Next · ${esc(m.next)}${m.nextStart ? ` ${hm(m.nextStart)}` : ''}</span>` : ''}</div>` : ''}</div><div class="feeds">${esc(P.ringName)} · ${P.index + 1} of ${P.ring.length}</div></div>`;
}
const upCounts = () => !!P?.upnext && !P.upnext.cancelled;
// what is left of the count: never more than what is left of the episode, which moves on at its end anyway
const toEnd = () => (M?.d ? Math.max(0, M.d - (M.t || 0)) / (M.speed || 1) : 15);
const upLeft = () => Math.max(0, Math.ceil(Math.min((P.upnext.at + 15000 - Date.now()) / 1000, toEnd())));
// (a key or a click meant for something else, just as the card came)
const tooSoon = () => Date.now() - (P.upnext?.shown || 0) < 700;
// (an open sheet or menu can cover the card: the count waits for it, as it does while paused)
const upHeld = () => !!M?.pause || !!document.querySelector('#floats .fl');
const upTitle = (short) => (P.wantNext ? 'Getting the next episode…' : !upCounts() ? 'Next episode' : `Next ${short ? '' : 'episode '}in ${upLeft()} s`);
const upLine = () => [upCounts() && M?.pause ? 'Paused' : '', upName()].filter(Boolean).join(' · ');
// "Getting the next episode…" called off: it is lined up when it comes, and doesn't start by itself
function cancelNext() { P.wantNext = false; if (P.ended || M?.eof) { P.ended = true; endCard(); } else draw(); }
function stayHere() { P.upnext = { ...P.upnext, cancelled: true }; draw(); }
// ("S1 · E3 · Episode 3: Whiteout" says its number twice)
const upName = () => { const n = nextLine(); return (n.sub || n.title || '').replace(/(E0*(\d+) · )Episode 0*\2(?:\s*[:–-]\s*)(?=\S)/i, '$1'); };
function upnextHtml() {
  const u = P.upnext, counts = upCounts(), paused = counts && !!M?.pause;
  if (!counts && !u?.endCard && !P.wantNext) return '';
  const name = upLine(), left = counts ? upLeft() : 0;
  const disc = `<span class="ring${counts ? '' : ' end'}" style="--p:${pct(left / (u?.from || 15))}"><i>${ic('next')}</i></span>`;
  const no = P.wantNext ? '<button class="ghost" data-act="upcancel">Cancel<span class="k">Esc</span></button>' : counts ? '<button class="ghost" data-act="upstay">Stay here<span class="k">Esc</span></button>' : '<button class="ghost" data-act="close">Close player<span class="k">Esc</span></button>';
  return `<div class="pv-upnext${counts && Date.now() - u.at < 400 ? ' new' : ''}${paused ? ' held' : ''}">${disc}<div class="col"><b>${upTitle()}</b>${name ? `<small>${esc(name)}</small>` : ''}</div>${P.wantNext ? '' : '<button class="pill noicon" data-act="upnow">Play now<span class="k">Enter</span></button>'}${no}</div>`;
}
// what a break says, under the picture: why it's quiet, the run since the last stop, and the way back
// who led and by how much, tip-off to now: the away team above the line, the home team below, the quarters marked
function leadSvg({ pts, end, away, home }) {
  const more = (Math.max(away, 4) + Math.max(home, 4)) * 0.24, top = Math.max(away, 4) + (away ? more : 1), h = top + Math.max(home, 4) + (home ? more : 1), x = (t) => Math.round((t / (end || 1)) * 985), y = (d) => Math.round(((top - d) / h) * 100);
  const now = pts[pts.length - 1][1], area = (f) => `M0 ${y(0)}${pts.map(([t, d], i) => `H${x(t)}V${y(f(d))}${i === pts.length - 1 ? 'H985' : ''}`).join('')}V${y(0)}Z`;
  const marks = [], names = []; for (let n = 0; n < 12; n++) { const t = n < 5 ? n * 720 : 2880 + (n - 4) * 300; if (t >= end - 30) break; if (n) marks.push(`<path class="q" d="M${x(t)} 0V100"/>`); if (end - t > 120) names.push(`<small style="left:${x(t) / 10}%">${n < 4 ? `Q${n + 1}` : n < 5 ? 'OT' : `${n - 3}OT`}</small>`); }
  return `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${marks.join('')}<path class="x" d="${area((d) => Math.max(0, d))}"/><path class="y" d="${area((d) => Math.min(0, d))}"/><path class="o" d="M0 ${y(0)}H1000"/></svg><i class="now ${now < 0 ? 'y' : 'x'}" style="top:calc((100% - 28px) * ${y(now) / 100})"></i>${[[away, 'x'], [-home, 'y']].filter(([d]) => d).map(([d, c]) => { const i = pts.findIndex(([, v]) => v === d), to = pts[i + 1]?.[0] ?? end, at = Math.min(97, Math.max(3, (x(pts[i][0]) + x(to)) / 20)); return `<b class="${c}" style="left:${at.toFixed(1)}%;top:calc((100% - 28px) * ${y(d) / 100})">+${Math.abs(d)}</b>`; }).join('')}${names.join('')}`;
}
const lead0 = (b) => b.lead?.pts[b.lead.pts.length - 1][1] || 0;
function breakHtml() {
  const b = breaks.about();
  if (!b || layout.mini || msgHtml()) return '';   // (a message about the channel has the screen)
  const g = P.game, shown = g && !g.hidden, run = shown ? runText(b.run, g.away.name, g.home.name) : '', tell = shown ? tellApart(g) : {};
  const title = `<b>${esc(b.name)}</b>`;
  const [, who, since] = /^(.*?\d–\d+) (.*)$/.exec(run) || [];
  const list = shown ? basketsOf(g).slice(0, 8) : [];
  // (as many baskets as fit above the way back, which is one button in one place)
  return `<div class="pv-break"><div class="hd">${title}${run ? `<div class="rn"><small>${esc(since[0].toUpperCase() + since.slice(1))}</small>${esc(who)}</div>` : ''}</div>
    ${list.length ? `<h3>Latest baskets</h3><div class="bk-last">${list.map((p) => `<div><span class="c">${esc(p.clock)}</span><b>${esc(p.score)}</b><span class="t" style="--te:${tell[p.team] || 'transparent'}">${basket(p.n > 1 ? `${p.ft} makes ${p.n} free throws` : p.text)}</span></div>`).join('')}</div>` : ''}</div>
    <div class="pv-breakway"><button class="pv-act on" data-act="breakback">Full picture and sound<span class="k">G</span></button><p><strong>${breakMode() === 'silent' ? 'Sound off' : 'Sound down'} for the ads</strong>Comes back with the game</p></div>`;
}
let lastHtml = '';
// (Up next is the layer's own, not the controls': it shows while they are hidden, and stays where it is when they come)
function draw() {
  document.documentElement.classList.toggle('pv-up', !!P && !layout.mini && !!(uiUp || M?.pause || P.err));
  if (!P) { floatRoot('main').querySelector('.pv-layer')?.remove(); return; }
  if (layout.mini) { drawMini(); emit('player-ui'); return; }
  const tb = titleBlock();
  const [c1, c2] = corner();
  const chip = skipChipHtml();
  const html = `<div class="pass pv-layer${uiUp || M?.pause || P.err ? ' up' : ''}${P.dim ? ' dim' : ''}${layout.docked ? ' docked' : ''}${breaks.active() && !layout.mini ? ' brk' : ''}${layout.fs ? ' fs' : ''}${M?.pause && who.state()?.names.length ? ' names' : ''}${document.body.classList.contains('who-side') && pictureRect()?.y >= ABOVE ? ' beside' : ''}">
    <div class="nohit pv-scrim-t"></div><div class="nohit pv-scrim-b"></div>
    <div class="pv-top"><h1>${esc(tb.name)}</h1><div class="sub"><span>${esc(tb.sub.join(' · '))}</span></div>${tb.what ? `<div class="what">${tb.what}</div>` : ''}</div>
    <div class="pv-corner"><b>${c1}</b><span>${c2 || ''}</span></div>
    <div class="pv-bottom">${buttonsHtml()}${trackHtml()}${document.body.classList.contains('who-side') && innerWidth < 1100 ? '' : hintLine()}</div>
    ${bannerHtml()}${upnextHtml() || chip}${whoHtml()}${msgHtml()}${P.say ? `<div class="pv-say ${P.sayCls || ''}">${esc(P.say)}</div>` : ''}${breakHtml()}
  </div>`;
  const layer = floatRoot('main').querySelector('.pv-layer');
  if (html === lastHtml && layer) return;
  lastHtml = html;
  const box = layer || floatRoot('main');
  if (layer) layer.outerHTML = html; else box.insertAdjacentHTML('afterbegin', html);
  placeLayer();
  emit('player-ui');
}
// the layer sits over the stage (theater, full screen) or the stage and the band (docked)
function placeLayer() {
  const l = floatRoot('main').querySelector('.pv-layer');
  const st = stageRect();
  if (!l || !st) return;
  const band = pv().querySelector('.pv-band')?.getBoundingClientRect();
  const h = layout.docked && band ? band.bottom - st.y : st.h;
  Object.assign(l.style, { left: `${st.x}px`, top: `${st.y}px`, width: `${st.w}px`, height: `${h}px` });
  l.style.setProperty('--ph', `${st.h}px`);
  // what a break says, under the picture: what fits above the way back (80). The controls stand on the picture, so nothing here moves
  const under = h - st.h, big = innerHeight >= 1000;
  l.style.setProperty('--bh', `${under}px`);
  for (const [c, on] of [['one', under < 300], ['low', !big && under < 400]]) l.classList.toggle(c, on);
}
function drawTrack() {
  const l = floatRoot('main').querySelector('.pv-layer');
  if (!l || !P || layout.mini) { if (layout.mini) drawMini(); return; }
  if (P.upnext || P.say || P.mode === 'live' || P.R) { draw(); return; }
  const m = trackModel();
  const tr = l.querySelector('.pv-track');
  // (the length came after the last redraw, as after a switch of episode: until it is drawn again the bar takes no clicks)
  if (tr && tr.classList.contains('seek') !== !!m.seek) { draw(); return; }
  if (tr && !dragging) tr.style.setProperty('--p', pct(m.p));
  const a = l.querySelector('.pv-ends .l'); if (a && a.textContent !== m.left) a.textContent = m.left;
  const b = l.querySelector('.pv-ends .r'); if (b && !m.endHidden && b.textContent !== m.right) b.textContent = m.right;
  const [c1, c2] = corner();
  const co = l.querySelector('.pv-corner');
  const ch = `<b>${c1}</b><span>${c2 || ''}</span>`;
  if (co && co.innerHTML !== ch) co.innerHTML = ch;
  const sk = !!skipNow(), had = !!l.querySelector('[data-act="skip-seg"]');
  if (sk !== had || !!skipChipHtml() !== !!l.querySelector('.pv-chip')) { lastHtml = ''; draw(); }
}
export function stripHtml() {
  const tb = P ? titleBlock() : { name: '' };
  return `<img class="mk" src="tv/brand/assets/mark-small-chalk.svg" alt="Rapt" draggable="false"><button class="pv-back" data-act="pback" data-tip="Back · Esc">${ic('back')}<span>${esc(from)}</span></button><div class="pv-strip-t">${esc(tb.name)}${tb.sub?.length ? `<small>${esc(tb.sub.join(' · '))}</small>` : ''}</div>`;
}

// ---------- the pointer on the controls ----------
let dragging = null;
floatRoot('main').addEventListener('click', (e) => {
  if (!P || !e.target.closest('.pv-layer')) return;
  const b = e.target.closest('[data-act]');
  showUi();
  if (b) act(b.dataset.act, e, b);
});
floatRoot('main').addEventListener('mousedown', (e) => {
  const tr = e.target.closest('.pv-track.seek');
  if (!tr || !P) return;
  dragging = { tr };
  scrub(e.clientX);
  const mv = (ev) => scrub(ev.clientX);
  const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); const to = dragging?.to; dragging = null; if (to != null) seekTo(to); };
  window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
});
// (the overlay's hover reaches the page as mouseover / mouseout on [data-hover]: the volume slider unfolds the same in both)
floatRoot('main').addEventListener('mouseover', (e) => { const v = e.target.closest?.('.pv-vol'); if (v) v.classList.add('hov'); });
floatRoot('main').addEventListener('mouseout', (e) => { const v = e.target.closest?.('.pv-vol'); if (v && !v.contains(e.relatedTarget)) v.classList.remove('hov'); });
floatRoot('main').addEventListener('mousedown', (e) => {
  const vt = e.target.closest('.vt');
  if (!vt) return;
  const set = (x) => { const r = vt.getBoundingClientRect(); const v = Math.round(Math.max(0, Math.min(1, (x - r.left) / r.width)) * 100); setVolume(v); };
  set(e.clientX);
  const mv = (ev) => set(ev.clientX);
  const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
  window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
});
function scrub(x) {
  // (a redraw during the drag puts a new bar there; the old one has no width, and would read as the very end)
  const tr = dragging.tr.isConnected ? dragging.tr : dragging.tr = floatRoot('main').querySelector('.pv-track.seek') || dragging.tr;
  const r = tr.getBoundingClientRect();
  if (!r.width) return;
  let f = Math.max(0, Math.min(1, (x - r.left) / r.width));
  let sec;
  if (P.R) { const v = replayView(); let ms = f * v.win; if (v.live) ms = Math.min(ms, v.livePt - 5000); f = ms / v.win; sec = ms / 1000; } else sec = (M?.d || 0) * f;
  dragging.to = sec;
  tr.style.setProperty('--p', pct(f));
  const bub = tr.querySelector('.bub');
  if (bub) { bub.hidden = false; bub.style.left = pct(f); bub.textContent = fmtTime(sec); }
}
function act(a, e, b) {
  if (b?.closest('.pv-upnext') && a !== 'upcancel' && tooSoon()) return;
  if (a === 'pause') return togglePause();
  if (a === 'rew' || a === 'fwd') return seekBy((a === 'rew' ? -1 : 1) * (isGame() ? 60 : 10));
  if (a === 'start') return seekTo(0);
  if (a === 'zapup' || a === 'zapdown') return tune(P.index + (a === 'zapup' ? -1 : 1));
  if (a === 'mute') return mute();
  if (a === 'volset') return;
  if (a === 'subs') return oneMenu('p-subs', subsMenu);
  if (a === 'options') return oneMenu('p-options', options);
  if (a === 'mini') return toMini();
  if (a === 'full') return fullscreen();
  if (a === 'retry') { failedOnce = false; if (P.recon) { clearTimeout(P.recon.t); P.recon.pending = false; P.recon.n = 0; } if (P.offline) return again(P.offline.at); if (P.rp) { P.rp.li = 0; return openAt(posNow() * 1000); } if (P.mode === 'vod' && P.played && !P.clip) return again(here()); return load(); }
  if (a === 'nextcopy') { const nx = nextCopy(); if (nx) nx.go(); return; }
  if (a === 'external') return handOff(P.src?.url);
  if (a === 'reinstall') return T?.openExternal?.('https://github.com/Burger-Nice/tuner/releases/latest');
  if (a === 'next') return goNext();
  if (a === 'eps') return oneMenu('p-eps', episodesSheet);
  if (a === 'skipch') { const n = replayView().nextCh; if (n) seekTo(Math.max(0, n.at / 1000 - 10)); return; }
  if (a === 'tolive') return toLive();
  if (a === 'tipoff') return emitEvent({ type: 'tipoff', session: P.s });
  if (a === 'panel') return dock();
  if (a === 'breakback') return breakBack();
  if (a === 'skip-seg') return doSkip('press');
  if (a === 'upnow') return goNext();
  if (a === 'upstay') return stayHere();
  if (a === 'upcancel') return cancelNext();
  if (a === 'who') return whoSheet();
  if (/^who-\d+$/.test(a)) { const p = who.person(+a.slice(4)); if (p) personPage(p); return; }
  if (a === 'close') return end({});
  if (a === 'skipback') { const b0 = P.skipped; P.skipped = null; if (b0) seekTo(b0.from); return; }
  if (a === 'seekbar') return;
  void e; void b;
}
function togglePause() { if (!P || P.err || P.offline) return; const to = !M?.pause; if (!to && menuUp === 'p-who' && floatOpen()) closeAllFloats(); if (M) M.pause = to; mset('pause', to); if (!to && P.dropped) load(); draw(); }
function seekTo(sec) {
  if (!P || P.mode !== 'vod') return;
  let to = sec;
  if (P.R) { const rv = replayView(); if (rv.live) to = Math.min(to, rv.livePt / 1000 - 5); }
  if (P.rp) {
    to = Math.max(0, to);
    const l = (rSrc().links || [])[P.rp.li], off = P.rp.off / 1000, end0 = whole(l || {}) ? M?.d || Infinity : (M?.t || 0) + (M?.cache || 0);
    P.ended = false;
    if (P.err || P.offline || to < off || to - off > end0 - 1) { openAt(to * 1000); return; }
    if (M) M.t = to - off;
    mcmd(['seek', to - off, 'absolute+exact']);
    drawTrack();
    return;
  }
  if (M?.d) to = Math.min(to, M.d - 1);
  to = Math.max(0, to);
  if (M) M.t = to;
  mcmd(['seek', to, 'absolute+exact']);
  if (M?.pause) stands();
  if (upCounts()) P.upnext = null;
  if (P.upnext?.endCard) { P.upnext = { cancelled: true }; P.ended = false; draw(); }   // (back into this one: the card at its end comes again there)
  drawTrack();
}
function seekBy(sec) {
  if (!P || P.mode !== 'vod') return;
  seekTo(posNow() + sec);
  if (film() && M?.pause && who.auto()) return;   // (the bar says where it is, and a name may stand where the words would)
  say(`${sec < 0 ? '−' : '+'}${Math.abs(sec) >= 60 ? `${Math.abs(sec) / 60} min` : `${Math.abs(sec)} s`}`, 900);
}
function setVolume(v) { v = Math.max(0, Math.min(130, Math.round(v))); if (M) { M.volume = v; M.mute = false; } mset('volume', v); mset('mute', false); try { localStorage.setItem('tuner.dkVol', String(v)); } catch { /* none */ } draw(); }
function volume(d) { setVolume((M?.volume ?? 100) + d); say(`Volume ${Math.round(M?.volume ?? 100)}`, 900); }
function mute() { const to = !M?.mute; if (M) M.mute = to; mset('mute', to); draw(); }
function say(text, ms = 2600, cls = '') { if (!P || !text) return; P.say = text; P.sayCls = cls; clearTimeout(P.sayT); P.sayT = setTimeout(() => { if (P) { P.say = ''; draw(); } }, ms); draw(); }
function toLive() {
  const R = P.R, ch = R?.live && (catalog.live?.byId.get(String(R.live.id)) || catalog.live?.byId.get(+R.live.id));
  if (!ch) { say('No live channel for this game'); return; }
  const go = () => { const ring = catalog.live?.items || [ch]; end({ quiet: true }); playLive(ch, ring, 'All channels'); };
  const g = R.gameId ? gameById(R.gameId) : null;
  if (g && shielded(g) && !isSeen(g)) confirm({ title: 'Going live may show the score', text: `${cleanCh(ch.name)} is live now. Your replay stays where you left it.`, no: 'Stay in the replay', yes: 'Go live', onYes: go });
  else go();
}

// ---------- live: tuning inside the ring ----------
function tune(i) {
  if (!P || P.mode !== 'live') return;
  const was = P.ring[P.index];
  P.index = (i + P.ring.length) % P.ring.length;
  if (was && was.id !== P.ring[P.index].id) lastLive = was.id;
  P.game = null; failedOnce = false;
  if (P.recon) clearTimeout(P.recon.t);
  P.recon = null; P.played = false; P.ends = 0; lag.stop();
  breaks.drop();
  if (layout.docked) showDock(false);
  emitEvent({ type: 'track', session: P.s, id: P.ring[P.index].id });
  load();
}
function showBanner() { bannerUntil = Date.now() + 4000; clearTimeout(bannerT); bannerT = setTimeout(() => draw(), 4100); emitEvent({ type: 'need-meta', session: P.s, ids: [P.ring[P.index].id] }); }
function groupsMenu(list) { radio('Channels', list.map((g) => ({ v: g.key, l: g.name, sub: `${g.count} channel${+g.count === 1 ? '' : 's'}` })), list.find((g) => g.name === P?.ringName)?.key, (k) => { if (P) emitEvent({ type: 'group', session: P.s, key: k }); }); }
const askMeta = metaAsker(meta, (ids) => emitEvent({ type: 'need-meta', session: P.s, ids }));
function channelList() {
  if (!P || P.mode !== 'live') return;
  const n = P.ring.length, i = P.index;
  const ids = []; for (let k = -3; k <= 12 && ids.length < Math.min(n, 16); k++) ids.push((i + k + n) % n);
  const uniq = [...new Set(ids)];
  askMeta(uniq.map((x) => P.ring[x].id));
  const rows = uniq.map((x) => { const c = P.ring[x], m = meta[c.id] || {}; return `<button class="lv-ch${x === i ? ' cur' : ''}" data-act="${x}"><span class="no">${c.num || ''}</span>${tileOf(c)}<span class="col"><b>${esc(cleanCh(c.name))}</b><small>${esc(m.now || 'No guide information')}</small></span>${m.live ? '<span class="a-live compact">Live</span>' : ''}</button>`; }).join('');
  sheet(`<h3>Channels</h3><div class="sub">${esc(P.ringName)} · ${i + 1} of ${n} <button class="ghost sm" data-act="groups">Groups · Shift L</button></div><div class="body">${rows}</div>`, { cls: 'left', onClick: (a, t, close) => { if (a === 'groups') { close(); emitEvent({ type: 'need', session: P.s, what: 'groups' }); return; } close(); tune(+a); } });
}

// ---------- the keys (keys.js ids; main.js routes them here) ----------
// the key that opened a menu closes it, and another menu's key takes its place: they were laid on top of each other, and
// each needed its own Esc
let menuUp = '';
function oneMenu(id, open) { const same = floatOpen() && menuUp === id; closeAllFloats(); menuUp = same ? '' : id; if (!same) open(); }
export function key(id, e) {
  if (!P || layout.mini) { if (id === 'p-mini' && layout.mini) { fromMini(); return; } return false; }
  showUi();
  const live = P.mode === 'live' && !P.R;
  switch (id) {
    case 'p-pause': return togglePause();
    case 'p-seek': if (live) return false; return seekBy((/left|j/i.test(e.key) ? -1 : 1) * (isGame() ? 60 : 10));
    case 'p-seekbig': if (live) return false; return seekBy(/left/i.test(e.key) ? -60 : 60);
    case 'p-vol': return volume(/up/i.test(e.key) ? 5 : -5);
    case 'p-mute': return mute();
    case 'p-full': return fullscreen();
    case 'p-subs': return oneMenu('p-subs', subsMenu);
    case 'p-audio': return oneMenu('p-audio', audioMenu);
    case 'p-quality': return oneMenu('p-quality', copiesMenu);
    case 'p-speed': if (P.mode !== 'vod' || P.R) return; return setSpeed(e.key === ']' ? 1 : -1);
    case 'p-options': return oneMenu('p-options', options);
    case 'p-panel': return dock();
    case 'p-mini': return toMini();
    case 'p-next': if (hasNext()) goNext(); return;
    case 'p-eps': return oneMenu('p-eps', episodesSheet);
    case 'p-who': return whoSheet();
    case 'p-skip': if (skipNow()) return doSkip('press'); if (upCounts() || P.upnext?.endCard) return tooSoon() ? undefined : goNext(); return false;   // (not after Stay here)
    case 'p-esc': return escape();
    case 'p-close': return end({});
    case 'l-zap': if (live) return tune(P.index + (/up/i.test(e.key) ? -1 : 1)); return false;
    case 'l-digits': if (live) return digit(e.key); return false;
    case 'l-last': if (live && lastLive) { const i = P.ring.findIndex((c) => c.id === lastLive); if (i >= 0) tune(i); } return;
    case 'l-list': if (live) return oneMenu('l-list', channelList); return false;
    case 'l-groups': if (live) return emitEvent({ type: 'need', session: P.s, what: 'groups' }); return false;
    case 'l-tolive': if (P.R) return toLive(); if (live) { lag.reset(); load(); return; } return false;
    case 'l-start': if (P.R || P.mode === 'vod') return seekTo(0); if (P.game?.kept) return emitEvent({ type: 'tipoff', session: P.s }); return false;
    case 'l-reveal': return reveal();
    default: return false;
  }
}
let digs = '', digT = 0;
function digit(d) { digs = (digs + d).slice(-4); say(`Channel ${digs}`, 1500); clearTimeout(digT); digT = setTimeout(() => { const n = +digs; digs = ''; const i = P?.ring.findIndex((c) => +c.num === n); if (i >= 0) tune(i); else if (P) emitEvent({ type: 'number', session: P.s, num: n }); }, 1300); }
// Esc: full screen, then the controls, then the player (SPEC 8's one ladder)
export function escape() {
  if (!P) return;
  if (P.wantNext) return cancelNext();
  if ((upCounts() || P.upnext?.endCard) && tooSoon()) return;
  if (upCounts()) return stayHere();
  if (P.upnext?.endCard) return end({});   // (as Back on the TV's)
  if (layout.fs) return fullscreen(false);
  if (uiUp && !M?.pause && !P.err) { uiUp = false; setCursor('main', 'none'); draw(); return; }
  leave();
}
// leaving: a live game or channel goes to the mini player (Account › Playback), a film or an episode stops
let leaving = null;   // (the play being left: asked twice, it steps aside once)
export async function leave() {
  if (!P || leaving === P) return;
  const me = leaving = P, prefs = await T?.prefs?.get().catch(() => null);
  leaving = null;
  if (P !== me || layout.mini) return;
  if (mid && (P.mode === 'live' || P.R?.live) && MPV && prefs?.miniOnLeave !== false) return toMini();
  end({});
}
function reveal() {
  const g = P.game?.id ? gameById(P.game.id) : P.R?.gameId ? gameById(P.R.gameId) : null;
  if (!g) return;
  confirm({ title: `Reveal ${g.away.name} at ${g.home.name}?`, text: revealText(), no: 'Keep hidden', yes: 'Reveal', risky: true, onYes: () => emitEvent({ type: 'reveal', session: P.s, id: g.id }) });
}
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
function setSpeed(d) { const cur = M?.speed || 1; const i = Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(SPEEDS.reduce((a, b) => (Math.abs(b - cur) < Math.abs(a - cur) ? b : a))) + d)); mset('speed', SPEEDS[i]); if (M) M.speed = SPEEDS[i]; say(`Speed ${SPEEDS[i]}×`, 1200); }

// ---------- Options, subtitles, audio, copies ----------
function options(at) {
  const rows = [
    { label: 'Subtitles', sub: subLabel(), icon: 'cc', key: 'C', run: subsMenu },
    { label: 'Audio', sub: audioLabel(), icon: 'vol', key: 'A', run: audioMenu },
    P.mode === 'live' && !P.R ? { label: 'Feeds', sub: 'This channel at another quality', icon: 'tv', key: 'Q', run: copiesMenu } : !P.R ? { label: 'Quality and copies', sub: copiesSub(), icon: 'film', key: 'Q', run: copiesMenu } : null,
    P.mode === 'vod' && !P.R ? { label: `Speed · ${M?.speed || 1}×`, icon: 'fwd', key: '[ ]', run: () => radio('Speed', SPEEDS.map((x) => ({ v: x, l: `${x}×` })), M?.speed || 1, (x) => { mset('speed', +x); if (M) M.speed = +x; }) } : null,
    { label: `Picture size · ${P.fill ? 'Fill' : 'Fit'}`, icon: 'full', run: () => { P.fill = !P.fill; mset('panscan', P.fill ? 1 : 0); } },
    isGame() ? { label: 'Sync', sub: 'Match the score to the clock on the picture', icon: 'tipoff', run: syncMenu } : null,
    isGame() ? { label: breaks.active() ? 'Full picture and sound' : layout.docked ? 'Hide the game panel' : 'Game panel', icon: 'panel', key: 'G', run: () => dock() } : null,
    isGame() && P.mode === 'live' ? { label: `Break mode · ${breakName()}`, sub: breakMode() === 'off' ? 'Turns the ads down and shows the stats' : breaks.ready() ? 'Ready on this channel' : 'Getting to know this channel, about a minute of play', icon: 'mute', run: breakMenu } : null,
    P.rp && P.R.gameId && rSrc().kind === 'channel' ? { label: 'Not the game?', sub: 'Move this channel\'s replays by an hour', icon: 'hist', run: () => radio('The replay starts', [{ v: 1, l: 'Too early', sub: 'Start 1 hour later' }, { v: -1, l: 'Too late', sub: 'Start 1 hour earlier' }], null, (h) => { say(+h > 0 ? 'Moving the replay 1 hour later…' : 'Moving the replay 1 hour earlier…'); emitEvent({ type: 'not-the-game', session: P.s, source: P.R.source, hours: +h }); }) } : null,
    seg0()?.show ? { label: 'Intros in this show', sub: { auto: 'Skipped by themselves', button: 'The Skip intro button', off: 'Off' }[seg0().mode] || 'Same as Account', icon: 'tipoff', run: introMenu } : null,
    film() ? { label: 'Who is that?', sub: 'The cast, and who is on screen', icon: 'user', key: 'W', run: whoSheet } : null,
    { label: 'Connection', sub: connLine(), icon: 'globe', info: true },
    { label: 'Open in its own window', icon: 'ext', run: () => handOff(P.src?.url) },
  ];
  menu('Options', rows, { at: at && at.x ? at : null });
}
export function breakMenu() { radio('Break mode', BREAKS, breakMode(), (v) => { saveSettings({ breakMode: v }); breaks.level(); if (P && (v === 'off' || !breaks.active())) say(v === 'off' ? 'Break mode is off' : 'Break mode starts with the next ads, after about a minute of play', 4000, 'hi'); }, { sub: 'In the ads, the picture shrinks beside the stats' }); }
function connLine() {
  const u = P.src?.url || '';
  let h = ''; try { h = new URL(u).host; } catch { /* none */ }
  return [/\.m3u8/i.test(u) ? 'HLS' : (u.split('?')[0].split('.').pop() || '').toUpperCase().slice(0, 4), resTag() || 'quality not known yet', M?.hwdec ? `hardware (${M.hwdec})` : 'software', M?.cache ? `${Math.round(M.cache)} s buffered` : '', h].filter(Boolean).join(' · ');
}
// Sync: the game clock that was on the picture when he asked, picked from ESPN's plays (the TV's Match the clock)
function syncMenu() {
  if (!P) return;
  if (P.R && rSrc().kind !== 'channel') { say('A video has no clock to match'); return; }
  if (P.R && !P.rp) return;
  say('Getting the game clocks…', 6000);
  emitEvent({ type: 'need', session: P.s, what: 'clocks', seenAt: Date.now(), played: posNow() * 1000 });
}
function clocksMenu(d, all = false) {
  if (!P || !d?.list?.length) return;
  P.say = '';
  const rows = clockRows(d, all);
  if (!d.replay) rows.push({ v: 'hand', l: 'Set it by hand', sub: 'How many seconds behind live the picture is' });
  radio('Sync · which clock was on the picture just now?', rows, all ? null : String(d.list[Math.max(0, d.current || 0)]?.at), (v) => {
    if (v === 'newer') return clocksMenu(d, true);
    if (v === 'hand') return delayMenu();
    emitEvent({ session: P.s, ...syncEvent(d, v) });
  }, { sub: d.note || '' });
}
function delayMenu() {
  const g = P.game;
  const cur = g?.delay ?? 42;
  radio('Set it by hand · how far behind live is the picture?', [0, 15, 30, 42, 60, 90, 120, 180].map((s) => ({ v: s, l: s ? `${s} s behind` : 'Live (no delay)', sub: s === cur ? 'now' : '' })), cur, (s) => { const now = Date.now(); emitEvent({ type: 'sync', session: P.s, at: now - (+s + 1) * 1000, seenAt: now, said: false }); });
}
const subTracks = () => (M?.tracks || []).filter((t) => t.type === 'sub');
const ownTracks = () => subTracks().filter((t) => !t.external);
const audioTracks = () => (M?.tracks || []).filter((t) => t.type === 'audio');
const trackName = (t) => [t.title || langName(t.lang) || t.lang || `Track ${t.id}`, t.title && t.lang ? langName(t.lang) || t.lang : '', t.codec ? t.codec.toUpperCase() : '', t.channels ? `${t.channels >= 6 ? '5.1' : t.channels === 2 ? 'stereo' : `${t.channels} ch`}` : ''].filter(Boolean).join(' · ');
function subLabel() { const s = subTracks().find((t) => t.selected); return s ? trackName(s) : P.subFile ? `${langName(P.subFile.lang) || P.subFile.lang} · found online` : 'Off'; }
function audioLabel() { const a = audioTracks().find((t) => t.selected); return a ? trackName(a) : ''; }
function subsMenu() {
  if (!P) return;
  if (!P.subs && P.mode === 'vod') emitEvent({ type: 'need', session: P.s, what: 'subs' });
  const files = P.subs?.files || [];
  const rows = [{ label: 'Subtitles off', icon: !subTracks().some((t) => t.selected) ? 'tick' : '', run: () => { mset('sid', 'no'); pickSet({ source: 'off' }); } }];
  for (const t of subTracks().filter((x) => !x.external)) rows.push({ label: trackName(t), sub: 'In the copy', icon: t.selected ? 'tick' : '', run: () => { mset('sid', t.id); pickSet({ source: 'file', id: `track:${t.lang}`, lang: trackLang(t.lang) || t.lang }); } });
  for (const f of files) rows.push({ label: langName(f.lang) || f.lang, sub: ['Found online', f.verdict === 'unchecked' ? 'timing not checked' : '', f.release || ''].filter(Boolean).join(' · '), icon: P.subFile?.id === f.id ? 'tick' : '', run: () => addSubFile(f, true) });
  if (P.subFile || subTracks().some((t) => t.selected)) rows.push({ sep: true }, { label: 'Early', sub: 'Subtitles 0.5 s sooner', icon: 'rew', run: () => nudge(-0.5) }, { label: 'Late', sub: 'Subtitles 0.5 s later', icon: 'fwd', run: () => nudge(0.5) });
  menu('Subtitles', rows, { sub: P.subs?.status === 'looking' ? 'Looking online for your languages…' : (P.subs?.others || []).length ? `Other languages · ${P.subs.others.length}` : '' });
}
function pickSet(v) { P.subPicked = true; if (P.subs) P.subs.pick = v; if (P.subs?.title) emitEvent({ type: 'setting', session: P.s, key: 'subpick', title: P.subs.title, value: v }); }
async function addSubFile(f, picked) {
  if (!f?.text) return;
  P.subFile = f;
  await mcmd(['sub-add', `memory://${f.text}`, 'select', `Rapt ${f.lang}`, f.lang]);
  mset('sub-speed', f.speed || 1);
  mset('sub-delay', (f.autoOffset || 0) + (f.mine || 0));
  if (picked) pickSet({ source: 'opensubtitles', id: f.id, lang: f.lang, ...(fileSub(P.subPrefs, ownTracks(), f.lang) ? { over: true } : {}) });
  draw();
}
function nudge(d) {
  const f = P.subFile;
  if (f) { f.mine = Math.max(-60, Math.min(60, (f.mine || 0) + d)); mset('sub-delay', (f.autoOffset || 0) + f.mine); emitEvent({ type: 'setting', session: P.s, key: 'subtime', title: P.subs?.title, copy: P.subs?.copy, sub: f.id, value: f.mine, release: f.release }); say(`Subtitles ${f.mine > 0 ? `${f.mine} s later` : f.mine < 0 ? `${-f.mine} s sooner` : 'on time'}`); }
  else mcmd(['add', 'sub-delay', d]).then(() => say(`Subtitles ${d > 0 ? 'later' : 'sooner'} · 0.5 s`));
}
// what the app picked for this title (subs.js forPlayer): a file's own track, a file found online, or off
// the file's own subtitles before the app has an answer: English first (hostkit.js ownSubtitle, the TV's OwnSub.java)
function ownSubs() {
  if (P.mode !== 'vod' || P.R || P.subOwn || P.subPicked || P.subApplied || !P.playing || !M?.tracks?.length) return;
  P.subOwn = true;
  const own = ownTracks(), au = audioTracks().find((t) => t.selected);
  const t = ownSubtitle(P.subPrefs, own, au?.lang);
  if (t && !t.selected) mset('sid', t.id); else if (!t && own.some((x) => x.selected)) mset('sid', 'no');
}
function applySubPick() {
  const s = P?.subs;
  if (!s || P.subApplied === s || !P.playing) return;
  const p = s.pick;
  if (!p) return;
  if (p.source !== 'off' && !M?.tracks?.length) return;   // (what the file has isn't known yet: asked again when it is)
  // the file's own subtitles before one found online (the owner's rule: hostkit.js insteadOf)
  const own = p.source === 'file' ? pickedOwn(p, P.subPrefs, ownTracks()) : insteadOf(p, P.subPrefs, ownTracks());
  if (own) { P.subApplied = s; mset('sid', own.id); }
  else if (p.source === 'opensubtitles') { const f = (s.files || []).find((x) => x.id === p.id); if (f) { P.subApplied = s; addSubFile(f, false); } }
  else if (p.source === 'off' && M?.tracks?.length) { P.subApplied = s; mset('sid', 'no'); }
}
function audioMenu() {
  const list = audioTracks();
  menu('Audio', list.length ? list.map((t) => ({ label: trackName(t), icon: t.selected ? 'tick' : '', run: () => mset('aid', t.id) })) : [{ label: 'One sound track', info: true }], { sub: list.length > 1 ? '' : 'This stream has no other tracks' });
}
// other copies while watching (the TV's Copies / Feeds; addons/PORT-NATIVE.md 2 to 4), as the iPhone does
const copyName = (c) => (c.label && c.label !== 'Copy' ? c.label : c.provider || !c.source || c.source === 'provider' ? 'Your provider' : c.source);
const srcName = (c) => (c.provider || !c.source || c.source === 'provider' ? 'Your provider' : c.source);
function chainOf(e) {
  if (!e) return [];
  if (!e._chain) {
    const first = { key: e.copyKey || e.id, source: e.source || 'provider', provider: !e.source || e.source === 'provider', label: e.label || '', url: e.url };
    e._chain = e.copies?.length ? [first, ...e.copies.filter((c) => c.key !== first.key).map((c) => ({ ...c }))] : [];
  }
  return e._chain;
}
const playingKey = (e) => e?._playing || chainOf(e)[0]?.key || '';
function copiesSub() {
  const e = P.entries[P.index], ch = chainOf(e);
  if (ch.length > 1) return `${ch.length} copies · playing ${copyName(ch.find((c) => c.key === playingKey(e)) || ch[0])}`;
  const n = P.versions?.list?.length || 0;
  return n > 1 ? `${n} copies` : 'Another copy of this';
}
const vodTime = () => Math.max(0, here() - 5);
function copiesMenu() {
  if (!P) return;
  if (P.mode === 'live') return feedsMenu();
  const e = P.entries[P.index], ch = chainOf(e);
  if (ch.length > 1) {
    const now = playingKey(e);
    return menu('Copies', ch.map((c, i) => ({ label: copyName(c), sub: [srcName(c) !== copyName(c) ? srcName(c) : '', i === 0 ? 'Best' : '', c.key === now ? 'playing' : '', c.clip ? 'still downloading' : c.notReady ? 'downloads to your debrid service first' : c.failed ? 'didn\'t play' : ''].filter(Boolean).join(' · '), icon: c.key === now ? 'tick' : c.notReady || c.clip ? 'download' : 'film', run: () => switchCopy(c) })), { sub: 'Switching keeps your place' });
  }
  const v = P.versions;
  if (!v) { P.openCopies = true; emitEvent({ type: 'need', session: P.s, what: 'versions' }); const me = P; setTimeout(() => { if (P === me && P.openCopies) { P.openCopies = false; say('No other copies came'); } }, 6000); return; }
  const list = v.list || [];
  if (list.length < 2) return menu('Copies', [{ label: 'This is the only copy', sub: 'Your provider has one copy of this', icon: 'film', info: true }]);
  menu('Copies', list.map((x) => ({ label: x.line1 || x.name, sub: [x.line1 && x.name !== x.line1 ? x.name : x.label, x.line2 || (x.id === v.id ? 'playing' : '')].filter(Boolean).join(' · '), icon: x.id === v.id ? 'tick' : 'film', run: () => { if (x.id !== v.id) pickVersion(x); } })), { sub: 'Switching keeps your place' });
}
function feedsMenu() {
  const v = P.versions, c = chNow();
  if (!v || v.id !== String(c.id)) { P.openCopies = true; emitEvent({ type: 'need', session: P.s, what: 'versions' }); return; }
  const list = v.list || [];
  if (list.length < 2) return menu('Feeds', [{ label: 'This channel has one feed', sub: 'No other channel in your list has its name', icon: 'tv', info: true }]);
  menu('Feeds', list.map((x) => ({ label: x.name, sub: [x.label, x.id === v.id ? 'playing' : ''].filter(Boolean).join(' · '), icon: x.id === v.id ? 'tick' : 'tv', run: () => { if (x.id === v.id) return; const i = P.ring.findIndex((r) => r.id === x.id); if (i >= 0) { tune(i); say(`Switching to ${cleanCh(x.name)}`); return; } pending = { t: 0, say: `Switching to ${cleanCh(x.name)}`, at: Date.now() }; emitEvent({ type: 'pick', session: P.s, id: x.id, from: 'version' }); } })), { sub: 'The same channel at another quality' });
}
function pickVersion(x, next) {
  const t = vodTime();
  pending = { id: x.id, t, say: `Switching to ${x.line1 || x.name}`, at: Date.now() };
  say(`${pending.say}…`);
  emitEvent({ type: 'version', session: P.s, id: x.id, index: P.index, t, d: M?.d || 0, ...(next ? { next: true } : {}) });
}
function switchCopy(c, t = P.clip ? +P.entries[P.index].startAt || 0 : vodTime(), auto = false) {
  const e = P.entries[P.index];
  if (c.key === playingKey(e) && !P.clip) { say('This copy is playing'); return; }
  const w = { key: c.key, t, label: copyName(c), index: P.index, auto, prov: srcName(c) === 'Your provider' && srcName(chainOf(e).find((y) => y.key === playingKey(e)) || {}) === 'Your provider' };
  P.switching = w;
  say(`Switching to ${w.label}…`);
  emitEvent({ type: 'need', session: P.s, what: 'copy', key: c.key, index: P.index });
  const me = P;
  setTimeout(() => { if (P === me && P.switching === w) { P.switching = null; c.failed = true; copyGone(w, 'That copy didn\'t answer · try another'); } }, 12000);
}
// a copy that has gone: the next one when the player chose it by itself, else he is told
function copyGone(w, text) {
  if (w.auto && nextByItself(w.t)) return;
  if (w.auto) { P.waiting = false; P.err = { title: 'That copy didn\'t play', text: 'No other copy answered.' }; }
  say(text); draw();
}
function gotCopy(x) {
  const w = P.switching;
  if (!w || !x || x.key !== w.key) return;
  P.switching = null;
  const e = P.entries[w.index], ch = chainOf(e), c = ch.find((y) => y.key === x.key);
  if (x.error || !x.entry?.url) { if (c) c.failed = true; copyGone(w, 'That copy has gone · try another'); return; }
  if (c) c.clip = false;
  P.entries[w.index] = { ...x.entry, title: x.entry.title || e.title, sub: x.entry.sub || e.sub, copies: e.copies, startAt: w.t, _chain: ch, _playing: x.key };
  if (w.index !== P.index) return;
  failedOnce = false;
  P.played = false; P.retried = 0;
  // (from one provider copy to another: the provider's count of this PC's stream clears first)
  const me = P, go = () => { if (P === me && P.index === w.index) { load(); say(`Switching to ${w.label}`); } };
  if (w.prov) { if (mid) mcmd(['stop']); P.waiting = true; draw(); setTimeout(go, 5000); } else go();
}
function copyFailed() {
  if (P.mode !== 'vod' || P.R) return;
  const e = P.entries[P.index], ch = chainOf(e);
  if (ch.length > 1) { const k = playingKey(e), c = ch.find((y) => y.key === k); if (c && !c.failed) { c.failed = true; emitEvent({ type: 'copy-failed', session: P.s, key: k }); } }
  else emitEvent({ type: 'failed', session: P.s, index: P.index });
}
function nextCopy() {
  if (!P || P.mode !== 'vod' || P.R) return null;
  const e = P.entries[P.index], ch = chainOf(e);
  if (ch.length > 1) { const k = playingKey(e), c = readyCopy(e) || ch.find((y) => y.key !== k && !y.failed && !y.clip); return c ? { line: [c.notReady ? 'Download' : '', copyName(c), srcName(c) !== copyName(c) ? srcName(c) : ''].filter(Boolean).join(' · '), go: () => switchCopy(c) } : null; }
  const nx = P.versions?.next;
  return nx ? { line: nx.line || 'Another copy', go: () => pickVersion({ id: nx.id, name: nx.line }, true) } : null;
}
// (an episode left part-way: picked again in this list, it goes on from there)
function keepPlace() { const e = P.entries[P.index], t = M?.t || 0, d = M?.d || 0; if (e && maySave() && d > 0) e.startAt = t > 30 && t < d * 0.94 ? t : 0; }
function episodesSheet() {
  if (!P || P.mode !== 'vod' || P.entries.length < 2) return;
  sheet(`<h3>Episodes</h3><div class="sub">${P.entries.length - P.index - 1} after this one</div><div class="body">${P.entries.map((e, i) => `<button class="lr${i === P.index ? ' cur' : ''}" data-act="${i}">${i === P.index ? ic('play') : '<span class="ic-sp"></span>'}<span class="col">${esc(e.title || '')}<small>${esc(e.sub || '')}</small></span></button>`).join('')}</div>`, {
    onClick: (a, t, close) => { const i = +a; close(); if (!P || i === P.index) return; sendProgress(true); keepPlace(); P.index = i; freshEpisode(); emitEvent({ type: 'track', session: P.s, index: i }); load(); },
  });
}

// ---------- Skip intro / recap, Up next (design/ui-v1/skip/SPEC.md 3, 5) ----------
const seg0 = () => (P?.mode === 'vod' && !P.R ? segNow() : null);
function segNow() { const e = P?.entries?.[P.index]; if (!e) return null; return P.seg[e.id] || P.seg[`${e.kind || 'episode'}:${e.id}`] || Object.values(P.seg).find((s) => s.id.endsWith(`:${e.id}`)) || null; }
function windowNow() {
  const s = seg0(), t = (M?.t || 0) * 1000, d = (M?.d || 0) * 1000;
  if (!s || s.mode === 'off' || !d) return null;
  const end = (w) => (w.end || d);
  const win = (list, kind) => (list || []).find((w) => end(w) - w.start >= 8000 && t >= w.start && t < end(w) - 1000) && { kind, w: (list || []).find((w) => t >= w.start && t < end(w) - 1000) };
  return win(s.recap, 'recap') || win(s.intro, 'intro') || null;
}
function skipNow() { const w = windowNow(); if (!w) return null; return { ...w, label: w.kind === 'recap' ? 'Skip recap' : 'Skip intro' }; }
function skipChipHtml() {
  const w = skipNow();
  if (!w && P?.skipped && Date.now() < P.skipped.until) return `<div class="pv-chip"><span>${esc(P.skipped.label)}</span><button class="ghost sm" data-act="skipback">Back to ${esc(P.skipped.kind)}</button></div>`;
  if (!w || uiUp) return '';
  return `<button class="pv-chip pv-act on" data-act="skip-seg">${ic('fwd')}${esc(w.label)}<span class="k">Enter</span></button>`;
}
function doSkip(how) {
  const w = windowNow();
  if (!w) return;
  const d = (M?.d || 0) * 1000, to = ((w.w.end || d) - 500) / 1000;
  const s = seg0(), e = P.entries[P.index];
  P.skipped = { kind: w.kind, from: M?.t || 0, label: w.kind === 'recap' ? 'Recap skipped' : 'Intro skipped', until: Date.now() + 5000 };
  seekTo(to);
  if (s?.show) emitEvent({ type: 'skip', session: P.s, index: P.index, show: s.show.key, episode: s.show.episode, how, level: s.level, anchored: true, back: false });
  void e;
  draw();
}
let segAt = 0;
function segments() {
  const s = seg0() || {};   // (no skip times known: Up next still comes)
  if (P.mode !== 'vod' || P.R || !P.playing || !M) return;
  const t = (M.t || 0) * 1000, d = (M.d || 0) * 1000;
  // skips by itself where the show says so (intro: mode auto; a recap after an episode he watched)
  for (const [kind, list] of [['recap', s.recap], ['intro', s.intro]]) {
    for (const w of list || []) {
      const k = `${kind}:${w.start}`;
      if (P.done[k] || !(t >= w.start && t < w.start + 2500)) continue;
      const auto = kind === 'intro' ? s.mode === 'auto' : s.recapAuto === true;
      if (auto && (w.end || d) - w.start >= 8000) { P.done[k] = true; doSkip('self'); }
    }
  }
  // Up next: at the credits (known), else the last 40 s of an episode with one after it
  if (hasNext() && !P.upnext && d) {
    const cr = (s.credits || [])[0]?.start || (s.preview || [])[0]?.start || 0;
    const at = cr > 0 && cr < d ? Math.min(cr, d - 15000 * (M.speed || 1)) : d - 40000;   // (the whole count fits)
    if (t >= at && t < d - 1000) { P.upnext = { at: Date.now(), shown: Date.now(), from: Math.min(15, toEnd()) }; draw(); }
  }
  if (upCounts()) {
    if (upHeld()) { P.upnext.at += Date.now() - segAt; P.upnext.held = !M.pause; }
    else if (P.upnext.held) { P.upnext.held = false; P.upnext.at = Math.max(P.upnext.at, Date.now() - 10000); }   // (at least 5 s once the menu closes)
  }
  segAt = Date.now();
  if (P.upnext && !P.upnext.cancelled && Date.now() - P.upnext.at >= 15000) { P.upnext = { cancelled: true }; goNext(); }
  else if (P.upnext && !P.upnext.cancelled) draw();
}
function endCard() { P.upnext = { cancelled: true, endCard: true, shown: Date.now() }; uiUp = true; draw(); }
function introMenu() {
  const s = seg0();
  radio('Intros in this show', [{ v: 'auto', l: 'Skip by themselves' }, { v: 'button', l: 'Show the Skip intro button' }, { v: '', l: 'Same as Account' }], s.show?.choice || '', (v) => emitEvent({ type: 'setting', session: P.s, key: 'skipShow', show: s.show.key, value: v || null, index: P.index }));
}

// ---------- the docked game panel (SPEC 6.3; the same component serves the game page) ----------
const BREAK_COLS = ['PTS', 'REB', 'AST', 'FG', '3PT', 'PF'], BREAK_COLS2 = ['PTS', 'REB', 'AST', 'FG', 'PF'], ZERO = /^0(-0)?$/;   // (one team; both side by side)
let dockTab = 'box', dockTeam = 'away';
export function panelHtml(g, { tab = dockTab, team = dockTeam, header = true } = {}) {
  if (!g) return '<div class="gp-empty">No game data yet</div>';
  if (header && breaks.active() && !breakAll && !g.hidden) return breakPanel(g);
  const brk = header && breaks.active(), both = brk && innerWidth >= 1320, tell = brk ? tellApart(g) : null;   // (a break: the numbers a fan looks for, no substitutions)
  const crest = (t) => `<span class="gp-crest" style="--te:${tell?.[t.abbr] || t.a || 'transparent'}">${crestImg({ abbr: t.abbr, logo: window.NBA?.logoFor?.(t.abbr) }, 44)}</span>`;
  const plate = g.hidden ? `<div class="gp-plate">${crest(g.away)}<div class="mid"><b class="hid">${ic('eyeOff')}Score hidden</b><small>${esc(g.started === false ? g.clock : 'The box score comes after the final buzzer')}</small></div>${crest(g.home)}</div>`
    : brk ? `<div class="gp-plate"><span class="hf" style="--te:${tell[g.away.abbr]};background:${g.away.p};color:${g.away.fg}">${crest(g.away)}<b class="ab">${esc(g.away.abbr)}</b><b class="sc">${esc(g.score?.[0] ?? '–')}</b></span><div class="mid"><small>${esc(breaks.about()?.clock || g.clock || '')}</small></div><span class="hf" style="--te:${tell[g.home.abbr]};background:${g.home.p};color:${g.home.fg}"><b class="sc">${esc(g.score?.[1] ?? '–')}</b><b class="ab">${esc(g.home.abbr)}</b>${crest(g.home)}</span></div>${counts(g)}`
    : `<div class="gp-plate">${crest(g.away)}<b class="sc">${esc(g.score?.[0] ?? '–')}</b><div class="mid"><small>${esc(g.clock || '')}${g.delay ? ` · as aired · ${g.delay} s behind` : ''}</small></div><b class="sc">${esc(g.score?.[1] ?? '–')}</b>${crest(g.home)}</div>`;
  const tabs = [['box', 'Box score'], ['plays', 'Plays'], ['quarters', 'Quarters'], ['feeds', 'Feeds']].map(([k, l]) => `<button class="chip${tab === k ? ' sel' : ''}" data-gtab="${k}">${l}</button>`).join('');
  let body = '';
  const latest = () => { const l = brk ? (g.plays || []).filter((p) => p.scoring) : g.plays || []; return l.length ? `<div class="gp-h">Latest ${brk ? 'baskets' : 'plays'}</div><div class="gp-latest">${playsHtml(l.slice(0, brk ? 5 : 8), tell)}</div>` : ''; };
  // (in a break: the top scorer stands out, the bench is set apart, a 0 steps back)
  const top = (b) => { const i = b.cols.indexOf('PTS') + 1; return i ? Math.max(...b.rows.map((r) => +r[i] || 0)) : 0; };
  const more = () => (brk ? '<button class="ghost sm gp-all" data-act="gall">Top players</button>' : '');
  const table = (b, at) => (b?.rows?.length ? `<table class="gp-box"${brk ? ` style="--p:${tell[g[b === g.box.home || b.of === 'home' ? 'home' : 'away'].abbr]}"` : ''}><thead><tr><th>Player</th>${at.map((i) => `<th>${esc(b.cols[i])}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r, n) => `<tr${brk ? ` class="${n >= b.starters ? 'sub ' : ''}${n === b.starters ? 'bench ' : ''}${top(b) && +r[b.cols.indexOf('PTS') + 1] === top(b) ? 'top' : ''}"` : ''}><td>${esc(r[0])}</td>${at.map((i) => `<td${brk ? ` class="${b.cols[i] === 'PTS' ? 'b' : ''}${ZERO.test(r[i + 1]) ? ' z' : ''}"` : ''}>${brk && b.cols[i] === 'PTS' ? `<span>${esc(r[i + 1])}</span>` : esc(r[i + 1])}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<div class="gp-note">${g.loading ? 'Loading the box score…' : 'No box score yet'}</div>`);
  const pick = (b, cols) => (b ? cols.map((c) => b.cols.indexOf(c)).filter((i) => i >= 0) : []);
  if (tab === 'box' && both && !g.hidden) body = `<div class="gp-both">${['away', 'home'].map((k) => `<div><div class="gp-h" style="--te:${tell[g[k].abbr]}">${esc(g[k].name)}</div>${table(g.box?.[k], pick(g.box?.[k], innerWidth < 1580 ? BREAK_COLS2 : ['MIN', ...BREAK_COLS, '+/-']))}</div>`).join('')}</div>${latest()}`;
  else if (tab === 'box') {
    if (g.hidden) body = '<div class="gp-note">The box score comes after the final buzzer · Reveal is in ⋯</div>';
    else {
      const b = g.box?.[team];
      body = `<div class="chips gp-team"><button class="chip${team === 'away' ? ' sel' : ''}" data-gteam="away">${esc(g.away.name)}</button><button class="chip${team === 'home' ? ' sel' : ''}" data-gteam="home">${esc(g.home.name)}</button></div>${table(b, brk ? pick(b, BREAK_COLS) : (b?.cols || []).slice(0, 6).map((c, i) => i))}`;
    }
    if (!g.hidden) body += latest();
  } else if (tab === 'plays') body = g.hidden ? '<div class="gp-note">Plays are hidden by the spoiler shield</div>' : playsHtml(g.plays || []);
  else if (tab === 'quarters') {
    const R = P?.R, v = R ? replayView() : null;
    body = v ? v.chapters.map((c) => `<button class="gp-row${v.cur === c ? ' on' : ''}" data-chap="${c.at}"><b>${esc(c.key === 'tip' ? 'Tip-off' : c.label)}</b><span>${fmtTime(c.at / 1000)}</span></button>`).join('') || '<div class="gp-note">The chapters come as ESPN sends the plays</div>' : `<div class="gp-note">${g.kept ? 'From tip-off has the chapters: ' : ''}Quarters are a replay's chapters. ${g.kept ? '<button class="ghost sm" data-act="tipoff">Watch from tip-off</button>' : ''}</div>`;
  } else body = (g.feeds || []).length ? g.feeds.map((f, i) => `<button class="gp-row" data-feed="${esc(f.id)}"><b>${esc(cleanCh(f.name))}</b><span>${esc(f.label)}${i === 0 ? ' · best' : ''}</span></button>`).join('') : '<div class="gp-note">No other channel carries this game</div>';
  return `${header ? `<div class="gp-head"><b>${brk ? `${esc(g.away.name)} at ${esc(g.home.name)}` : 'Game panel'}</b>${brk ? '' : '<span class="k">G</span>'}<span class="sp"></span><button class="ib" data-act="gmore" aria-label="More">${ic('more')}</button><button class="ib" data-act="gclose" aria-label="${brk ? 'Full picture and sound' : 'Hide the panel'}" data-tip="${brk ? 'Full picture and sound' : 'Hide the panel'} · G">${ic('close')}</button></div>` : ''}${plate}<div class="chips gp-tabs">${tabs}${g.hidden ? '' : more()}</div><div class="gp-body">${body}</div>`;
}
// In a break: the score, each team's top scorer and the next few, the last baskets. Everything else is behind one button.
// (free throws of one trip to the line are one line; newest first, so the score is the first one's)
function basketsOf(g) {
  const last = [];
  for (const p of (g.plays || []).filter((x) => x.scoring)) {
    const ft = /^(.+?) makes free throw/.exec(p.text || '')?.[1], l = last[last.length - 1];
    if (ft && l?.ft === ft && l.clock === p.clock) l.n++; else last.push({ ...p, ft, n: 1 });
  }
  return last;
}
function breakPanel(g) {
  const tell = tellApart(g), wide = innerWidth >= 1260, room = innerHeight - 40;
  const [per, time] = /^(\S+) (\d.*)$/.exec(breaks.about()?.clock || g.clock || '')?.slice(1) || [breaks.about()?.clock || g.clock || '', ''];
  const crest = (t) => crestImg({ abbr: t.abbr, logo: window.NBA?.logoFor?.(t.abbr) || t.logo }, 72);
  const big = room >= 960, rows = Math.max(room < 640 ? 2 : 3, Math.min(room >= 850 ? 5 : 4, Math.floor((room - (big ? 640 : 480)) / (big ? 52 : 38))));
  const left = (k) => { const o = (x) => (g.teamStats || []).find((t) => t.key === x)?.[k]; return [[o('timeoutsLeft'), 'timeout', 's left'], [o('teamFouls'), 'team foul', 's']].filter(([n]) => n != null && n !== '' && n !== '–').map(([n, w, more]) => `<small>${esc(n)} ${w}${+n === 1 ? more.replace(/^s/, '') : more}</small>`).join(''); };
  const side = (k) => `<span class="sd ${k}"><span class="c">${crest(g[k])}</span>${wide ? `<span class="nm"><strong>${esc(g[k].name)}</strong>${left(k)}</span>` : ''}</span>`;
  const cols = ['PTS', 'REB', 'AST', ...(wide ? ['FG'] : [])];
  const team = (k) => {
    const b = g.box?.[k], t = g[k], at = (c) => (b?.cols || []).indexOf(c) + 1, v = (r, c) => (at(c) ? r[at(c)] : ''), num = (r, c) => parseInt(v(r, c), 10) || 0;
    if (!b?.rows?.length) return `<div class="bk-t"><div class="gp-note">${g.loading ? 'Loading the box score…' : 'No box score yet'}</div></div>`;
    const list = b.rows.slice().sort((x, y) => num(y, 'PTS') - num(x, 'PTS') || num(y, 'REB') + num(y, 'AST') - num(x, 'REB') - num(x, 'AST')), top = list[0], f = b.faces?.[top[0]];
    const fouls = (r) => (num(r, 'PF') >= 4 ? `<i>${num(r, 'PF')} fouls</i>` : '');
    return `<div class="bk-t" style="--te:${tell[t.abbr]};--p:${t.p};--e:${t.panel || t.p}">
      <div class="bk-hero"><span class="ph">${f?.photo ? `<img src="${esc(f.photo)}" alt="" onerror="this.parentNode.classList.add('no')">` : ''}<span class="cr">${crest(t)}</span></span>
        <span class="tx"><small>Top scorer</small><b>${esc((innerWidth >= 1200 && f?.name) || top[0])}</b><span>${[[v(top, 'FG').replace('-', '/'), 'shots'], num(top, 'REB') > num(top, 'AST') ? [v(top, 'REB'), 'reb'] : [v(top, 'AST'), 'ast']].filter(([x]) => x).map(([x, l]) => `<span><u>${esc(x)}</u> ${l}</span>`).join('')}</span></span><span class="n">${num(top, 'PTS')}<small>points</small></span></div>
      <table><thead><tr><th>Next scorers</th>${cols.filter(at).map((c) => `<th>${c === 'FG' ? 'SHOTS' : c}</th>`).join('')}</tr></thead><tbody>${list.slice(1, 1 + rows).map((r) => `<tr><td><div><span>${esc(r[0])}</span>${fouls(r)}</div></td>${cols.filter(at).map((c) => `<td>${esc(c === 'FG' ? v(r, c).replace('-', '/') : v(r, c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  const L = breaks.about()?.lead, by = L ? lead0({ lead: L }) : 0;
  return `<div class="bk${wide ? ' both' : ''}" style="--x:${tell[g.away.abbr]};--y:${tell[g.home.abbr]}">
    <div class="bk-score${(g.score || []).some((n) => +n > 99) ? ' c3' : ''}">${side('away')}<b>${esc(g.score?.[0] ?? '–')}</b><div class="bk-ck"><small>${esc(per)}</small>${time ? `<strong>${esc(time)}</strong>` : ''}</div><b>${esc(g.score?.[1] ?? '–')}</b>${side('home')}</div>${wide ? '' : `<div class="bk-left">${['away', 'home'].map((k) => `<div><strong>${esc(g[k].name)}</strong>${left(k)}</div>`).join('')}</div>`}
    <div class="bk-two">${g.box?.away?.rows?.length || g.box?.home?.rows?.length ? team('away') + team('home') : `<div class="gp-note">${g.loading ? 'Loading the box score…' : 'No box score yet'}</div>`}</div>
    ${L ? `<div class="ld"><h3>The lead${by ? ` <u class="${by > 0 ? 'x' : 'y'}">${esc(g[by > 0 ? 'away' : 'home'].name)} by ${Math.abs(by)}</u>` : ' <u>Level</u>'}${wide ? `<span><i class="x">▲</i> ${esc(g.away.name)} ahead <i class="y">▼</i> ${esc(g.home.name)} ahead</span>` : ''}</h3><div class="gr">${leadSvg(L)}</div></div>` : ''}
    <div class="bk-foot"><button class="ghost sm" data-act="gall">Full box score and plays</button></div></div>`;
}
// "Ty Jerome makes 15-foot two point shot (Al assists)": the name, and how in a few words
function basket(text) {
  const m = /^(.+?) makes (.*?)(?: \(.*)?$/.exec(text || '');
  if (!m) return esc(text || '');
  const how = m[2].replace(/three point (jumper|jump shot|shot)|three pointer/i, '3-pointer').replace(/two point (shot|jumper)/i, '$1').replace(/ jump shot/i, ' jumper').replace(/ floating jumper/i, ' floater').replace(/fade ?away (jumper|shot)/i, 'fadeaway').replace(/^free throw.*/i, 'free throw').replace(/^(driving|running|cutting|alley oop|putback) /i, '').replace(/ (driving|running|cutting) /i, ' ');
  return `<strong>${esc(m[1])}</strong> ${esc(how)}`;
}
// (under each team's score in a break: what it has left)
function counts(g) {
  const of = (k, x) => (g.teamStats || []).find((t) => t.key === k)?.[x];
  const one = (x) => [['Timeouts left', of('timeoutsLeft', x)], ['Fouls', of('teamFouls', x)]].filter(([, v]) => v != null && v !== '').map(([l, v]) => `<span>${l} <b>${esc(v)}</b></span>`).join('');
  return one('away') + one('home') ? `<div class="gp-left"><div>${one('away')}</div><div>${one('home')}</div></div>` : '';
}
// The two teams' colours, one each that can be told apart on the dark panel (the Grizzlies and the Warriors both have gold)
const rgbOf = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function tellApart(g) {
  const far = (x, y) => Math.hypot(...rgbOf(x).map((v, i) => v - rgbOf(y)[i])), lit = (c) => far(c, '#1c1926') > 95;
  const of = (t) => { const l = [t.p, t.a].filter((c) => /^#[0-9a-f]{6}$/i.test(c || '') && lit(c)); return l.length ? l : ['#918ba7']; };
  const [x, y] = of(g.away).flatMap((p) => of(g.home).map((q) => [p, q])).sort((m, n) => Math.min(far(...n), 160) - Math.min(far(...m), 160))[0];
  const up = (c) => { while (far(c, '#1c1926') < 190) c = `#${rgbOf(c).map((v) => Math.min(255, Math.round(v * 1.1 + 4)).toString(16).padStart(2, '0')).join('')}`; return c; };   // (thin lines need a brighter one)
  return { [g.away.abbr]: up(x), [g.home.abbr]: up(y) };
}
const playsHtml = (list, tell = null) => list.map((p) => `<div class="gp-play${p.scoring ? ' sc' : ''}"><span class="c">${esc(p.clock)}</span>${tell ? `<span class="tm"${tell[p.team] ? ` style="--te:${tell[p.team]}"` : ''}>${esc(p.team)}</span>` : ''}<span class="t">${p.scoring && !tell ? '<i></i>' : ''}${esc(p.text.replace(/ (Full|Short) timeout$/i, ' timeout'))}${tell && p.score ? ` <b>${esc(p.score)}</b>` : ''}</span>${p.score && !tell ? `<b>${esc(p.score)}</b>` : ''}</div>`).join('') || '<div class="gp-note">No plays yet</div>';
export const testGame = () => gameView();
function gameView() {
  if (P?.game) return P.game;
  const g = P?.R?.gameId ? gameById(P.R.gameId) : null;
  if (!g) return null;
  const pal = (t) => ({ ...t, ...teamPalette(t) });
  return { id: g.id, title: `${g.away.name} at ${g.home.name}`, away: pal(g.away), home: pal(g.home), hidden: replayView().hiddenNow, score: replayView().hiddenNow ? null : [String(g.away.score), String(g.home.score)], clock: replayView().cur ? `You're in ${chapterWord(replayView().cur)}` : '', plays: [], feeds: [], box: null, kept: true };
}
function drawDock() {
  const d = pv()?.querySelector('.pv-dock');
  if (!d || d.hidden) return;
  const html = panelHtml(gameView());
  if (d._html !== html) { const y = d.querySelector('.gp-body')?.scrollTop || 0; d.innerHTML = html; d._html = html; const b = d.querySelector('.gp-body'); if (b) b.scrollTop = y; }
}
function dockClick(e) {
  const t = e.target.closest('[data-gtab]'); if (t) { dockTab = t.dataset.gtab; drawDock(); return; }
  const tm = e.target.closest('[data-gteam]'); if (tm) { dockTeam = tm.dataset.gteam; drawDock(); return; }
  const ch = e.target.closest('[data-chap]'); if (ch) { seekTo(Math.max(0, +ch.dataset.chap / 1000 - 10)); return; }
  const f = e.target.closest('[data-feed]'); if (f) { const i = P.ring?.findIndex((c) => c.id === f.dataset.feed); if (i >= 0) tune(i); else emitEvent({ type: 'pick', session: P.s, id: f.dataset.feed, from: 'feed' }); return; }
  const b = e.target.closest('[data-act]');
  if (b?.dataset.act === 'gall') { breakAll = !breakAll; drawDock(); return; }
  if (b?.dataset.act === 'gclose') dock(false);
  if (b?.dataset.act === 'gmore') menu('Game panel', [{ label: 'Reveal the score', sub: 'Ctrl Shift R', icon: 'eye', run: reveal }, { label: 'Sync', icon: 'tipoff', run: syncMenu }]);
  if (b?.dataset.act === 'tipoff') emitEvent({ type: 'tipoff', session: P.s });
}
pv()?.addEventListener('keydown', (e) => { if (e.key === 'Tab' && layout.docked && e.target.closest?.('.pv-dock') && pv().querySelector('.pv-dock [data-gtab]')) { e.preventDefault(); const k = ['box', 'plays', 'quarters', 'feeds']; dockTab = k[(k.indexOf(dockTab) + 1) % 4]; drawDock(); } });
void tabT;

// ---------- the mini player (SPEC 6.1, 9): the host moves into its own always-on-top window ----------
let miniSize = { width: 480, height: 270 }, miniUp = false, miniT = 0;
export async function toMini() {
  if (!P || !MPV || !mid || layout.mini) return;
  if (menuUp === 'p-who') closeAllFloats();   // (the list is about the picture that leaves)
  const me = P, b = await T.mini.open();
  if (P !== me || !mid) { if (!P) T.mini.close(); return; }   // (it closed meanwhile)
  miniSize = { width: b.width, height: b.height };
  layout.mini = true;
  breakDock = false; document.body.classList.remove('brk');
  if (layout.fs) { T.win.fullscreen(false); layout.fs = false; }
  await hostInMini();
  exitTheater();
  setMirror('mini', true);
  drawMini();
  emit('player-ui');
}
async function hostInMini() {
  const box = { x: 0, y: 0, w: miniSize.width, h: miniSize.height };
  await T.host.moveTo(mid, 'mini');
  T.host.rect(mid, box);
  sizeRoot('mini', box.w, box.h);
  setPictures('mini', [{ id: mid, ...box }], (ev) => miniPointer({ ...ev, win: 'mini' }));
}
export async function fromMini() {
  if (!P || !layout.mini) return;
  layout.mini = false;
  setMirror('mini', false);
  floatRoot('mini').innerHTML = '';
  await T.host.moveTo(mid, 'main');
  enterTheater();
  T.mini.close();
  if (breaks.active()) breakIn();
}
export function toggleMini() { if (layout.mini) fromMini(); else if (P) toMini(); }
export function toggleTop() { if (!layout.mini) return; P.top = P.top === false; T.mini.top(P.top); say(P.top ? 'Always on top' : 'Not on top'); }
T?.mini?.onState?.((s) => {
  if (s.closed && layout.mini) { layout.mini = false; mid = ''; M = null; end({}); }
  if (s.size && layout.mini) { miniSize = { width: s.size.width, height: s.size.height }; T.host.rect(mid, { x: 0, y: 0, w: miniSize.width, h: miniSize.height }); sizeRoot('mini', miniSize.width, miniSize.height); setPictures('mini', [{ id: mid, x: 0, y: 0, w: miniSize.width, h: miniSize.height }]); drawMini(); }
});
function miniPointer(ev) {
  miniHover(true);
  if (ev.type === 'click') togglePause();
  if (ev.type === 'dblclick') fromMini();
  if (ev.type === 'wheel') volume(ev.dy < 0 ? 5 : -5);
}
function miniHover(on) { if (on !== miniUp) { miniUp = on; drawMini(); } clearTimeout(miniT); if (on) miniT = setTimeout(() => miniHover(false), 2500); }
export function miniState() {
  if (!P || !layout.mini) return null;
  const tb = titleBlock();
  const g = P.game;
  return { title: tb.name, sub: `In the corner · ${cleanCh(chNow()?.name || '')}${g?.hidden ? ' · Score hidden' : ''}`, pic: g ? `<span class="np-f" style="--away:${g.away.p};--home:${g.home.p}"></span>` : '' };
}
function drawMini() {
  if (!P || !layout.mini) return;
  const tb = titleBlock(), g = P.game, live = P.mode === 'live';
  const line = P.recon || P.offline ? esc(P.offline ? 'This PC is offline' : 'Trying again…') : g?.hidden ? `${ic('eyeOff')}Score hidden` : live ? esc(corner()[0] || '') : esc(corner()[1] || '');
  const up = upCounts() || P.upnext?.endCard || P.wantNext, name = up ? upLine() : '';
  // (its own row at the bottom: with the pointer there, the buttons come above it and it doesn't move)
  const row = up ? `<div class="mini-un"${upCounts() ? ` style="--f:${(upLeft() / (P.upnext.from || 15)).toFixed(3)}"` : ''}><div class="col"><b>${upTitle(miniSize?.width < 420)}</b>${name ? `<small>${esc(name)}</small>` : ''}</div>${P.wantNext ? '' : '<button class="pill noicon sm" data-mact="next">Play now</button>'}${upCounts() ? '<button class="ghost sm" data-mact="stay">Stay here</button>' : P.wantNext ? '<button class="ghost sm" data-mact="nonext">Cancel</button>' : ''}</div>` : '';
  const html = `<div class="pass mini-layer${miniUp || M?.pause ? ' up' : ''}${up ? ' un' : ''}"><div class="nohit mini-scrim"></div>
    <div class="mini-top" data-drag="1">${live ? '<span class="a-live compact">Live</span>' : ''}<span class="ch">${esc(cleanCh(chNow()?.name || tb.sub?.[0] || ''))}</span><span class="sp"></span><button class="ib" data-mact="top" aria-label="Pin">${ic('pin')}</button><button class="ib" data-mact="close" aria-label="Close">${ic('close')}</button></div>
    <div class="mini-bot"><div class="col">${up ? '' : `<b>${esc(tb.name)}</b><small>${line}</small>`}</div><button class="ib" data-mact="pause" aria-label="Pause">${ic(M?.pause ? 'play' : 'pause')}</button><button class="ib" data-mact="mute" aria-label="Mute">${ic(M?.mute ? 'mute' : 'vol')}</button><button class="ib" data-mact="back" aria-label="Back to Rapt">${ic('full')}</button></div>${row}</div>`;
  const r = floatRoot('mini');
  if (r._html !== html) { r.innerHTML = html; r._html = html; }
}
floatRoot('mini').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mact]');
  if (!b || !P) return;
  const a = b.dataset.mact;
  if (a === 'pause') togglePause();
  if (a === 'mute') mute();
  if ((a === 'stay' || a === 'next') && tooSoon()) return;
  if (a === 'stay') stayHere();
  if (a === 'nonext') cancelNext();
  if (a === 'next') goNext();
  if (a === 'back') fromMini();
  if (a === 'top') toggleTop();
  if (a === 'close') end({});
  drawMini();
});

// ---------- media keys: registered only while airglow plays ----------
let mediaOn = false;
function mediaKeys() {
  const want = !!P && !!M && !(M.pause && pausedAt && Date.now() - pausedAt > 120e3);
  if (want !== mediaOn) { mediaOn = want; T?.media?.keys(want); }
}
T?.media?.onKey?.((k) => {
  if (!P) return;
  if (k === 'playpause') togglePause();
  if (k === 'next') { if (P.mode === 'live') tune(P.index + 1); else if (hasNext()) goNext(); }
  if (k === 'prev') { if (P.mode === 'live') tune(P.index - 1); else seekTo(0); }
  if (k === 'stop') end({});
});
on('nba', () => { if (P?.R) draw(); if (layout.docked) drawDock(); });
export function testState() {
  if (!P) return null;
  return { mode: P.mode, layout: { ...layout }, replay: !!P.R, url: P.src?.url ? P.src.url.replace(/\/\/[^/]+/, '//host') : '', playing: !!P.playing, err: P.err ? String(P.err.text || P.err) : '', t: M?.t || 0, mid, title: titleBlock().name, game: !!P.game, upnext: !!P.upnext, skip: !!skipNow(), brk: breaks.testBreak(), ui: uiUp };
}
void S; void settings; void teamPalette;
