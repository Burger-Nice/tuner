// The iPhone player (SPEC 3.7, 06 portrait / 07 landscape): an HTML5 <video playsinline> wearing the TV's v2 bar.
// It is "the native player" of the TV's protocol (bridge.js): the TV's player.js / replay.js start it with
// play({ mode: 'live' | 'vod', ... }) and send it commands (meta, game, ring, tune, queue, show-text…); it answers
// with events (track, progress, need, exit…). So tuning, rings, progress, Continue watching, the shield's game data and
// replays from tip-off are the TV's own code.
// Streams (review 2, M1): HLS only. Live is /live/u/p/<id>.m3u8; a replay is core.js catchup()'s .m3u8 link; a film or
// an episode its MP4 / M4V / MOV / HLS link. An MKV (or anything AVFoundation refuses) gets a clear message and the
// hand-off to VLC or Infuse. hls.js is only loaded in a desktop browser (tests): the iPhone plays HLS itself.
// Subtitles are drawn by the app inside the picture (WebKit's own drawing landed off it on the iPhone); Options >
// Copies (films, episodes) and Feeds (live) switch to another copy from the same place, as the TV's Copies does.
import { isPlaceholder } from '../tv/js/copies.js';
import { host, emitEvent } from './bridge.js';
import { problem, whyFacts } from '../tv/js/reports.js';
import { S, on, emit } from '../tv/js/state.js';
import { catalog } from '../tv/js/catalog.js';
import { gameById, shielded, isSeen, hidden as gameHidden, chaptersOf } from '../tv/js/games.js';
import { replay as replayState } from '../tv/js/games.js';
import { playLive, whoQuery, holdFilm } from '../tv/js/player.js';
import { findFaces } from './facefind.js';
import { castFor, titleOf, photoCredits, photoFace, photoPage, smallPhoto } from '../tv/js/who/who.js';
import { initials } from '../tv/js/people.js';
import { openPerson } from './person.js';
import { hasPart, partOf, playing as titlePlaying, showPart } from '../tv/js/who/asked.js';
import { castSheet, SPOT, FROM, crop, creditRow, creditsRow } from '../tv/js/who/castsheet.js';
import { hm, leftText, fmtTime, keyOf } from '../tv/js/util.js';
import { ic, esc, sheet, radio, menu, confirm, tileOf, facts, haptic, cleanCh } from './ui.js';
import { providerTrouble } from '../tv/js/session.js';
import { hlsOf, tsOf, vlcUrl, infuseUrl, handOff, playsHere, limitReached } from './streams.js';
import { subSettings } from '../tv/js/subs.js';
import { langName, trackLang, NAME_ISO1 } from '../tv/js/subs/lang.js';
import { parse } from '../tv/js/subs/parse.js';
import { lagClock, retryWait, clockRows, syncEvent, ownSubtitle, fileSub, insteadOf, pickedOwn, nextAsker, metaAsker } from '../tv/js/hostkit.js';

const $p = () => document.getElementById('ph-player');
const MIN = 60e3;
let P = null;          // the open session: { s, mode, ring, ringName, index, entries, meta, game, R, kind }
let video = null, hls = null, hideT = 0, progT = 0, startT = 0, tapT = 0, lastTap = 0, fill = false, dragging = null, failedOnce = false;
const meta = {};       // channel id -> { now, start, end, next, nextStart, live, fav, kept }
let lastR = null;      // the replay replay.js announced (replay-started), matched to the next vod play by its id
on('replay-started', (R) => { lastR = { R, at: Date.now() }; });
const CAP = window.Capacitor;
const plug = (n) => CAP?.Plugins?.[n] || null;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const playerOpen = () => !!P;
export const leavePlayer = () => { if (P) end({}); };   // (a page is opened from inside it: person.js)

// ---------- the host (bridge.js) ----------
host.impl = {
  async play(o, s) {
    lag.stop();
    if (P) end({ quiet: true });   // one stream: the old session ends first (its progress is saved by its exit)
    if (o.mode === 'live') {
      const ring = o.entries ? unpack(o) : lastRing || [];
      if (!ring.length) return { ok: false, error: 'No channels to play.' };
      lastRing = ring;
      P = { s, mode: 'live', ring, ringName: o.ring || 'All channels', index: Math.max(0, Math.min(ring.length - 1, o.index || 0)), game: null };
    } else if (o.mode === 'vod') {
      // another copy picked in Copies (the TV plays it as a new play): from where he was, a few seconds back
      if (pending && Date.now() - pending.at < 15000 && pending.id && o.entries?.[0]?.id === pending.id) o.entries[0].startAt = pending.t;
      const R = lastR && Date.now() - lastR.at < 15000 && o.entries?.[0]?.id === lastR.R.id ? lastR.R : null;
      lastR = null;
      P = { s, mode: 'vod', entries: o.entries || [], index: o.index || 0, R, kind: R ? R.kind : 'vod', game: null, seg: {}, done: {} };
    } else return { ok: false, error: 'The phone player plays live channels, films, episodes and replays.' };
    P.subPrefs = o.subs || null;
    subWant = null;   // (a pick belongs to its title: kept with it, and asked for again by autoSubs)
    open();
    load();
    if (pending && Date.now() - pending.at < 15000) say(pending.say);
    pending = null;
    return { ok: true };
  },
  command(what, arg) {
    if (!P) return;
    const j = () => { try { return typeof arg === 'string' ? (arg ? JSON.parse(arg) : null) : arg; } catch { return null; } };
    if (what === 'meta') { Object.assign(meta, j() || {}); draw(); }
    else if (what === 'game') { P.game = j(); draw(); }
    else if (what === 'ring') { const r = j(); if (r?.entries) { P.ring = unpack(r); P.ringName = r.name; const i = r.tune ? P.ring.findIndex((c) => c.id === String(r.tune)) : -1; if (i >= 0) tune(i); else draw(); } }
    else if (what === 'tune') { const i = P.ring?.findIndex((c) => c.id === String(arg)); if (i >= 0) tune(i); }
    else if (what === 'show-text') say(String(arg || ''));
    else if (what === 'queue') { const q = j(); if (q?.entries && P.mode === 'vod') P.entries.push(...q.entries); draw(); }
    else if (what === 'groups') { const g = j(); if (Array.isArray(g)) groupsSheet(g); }
    else if (what === 'chip') { const c = j(); if (c?.title) say(`${c.title} · ${c.sub || ''}`); }
    else if (what === 'versions') { P.versions = j(); if (P.openCopies) { P.openCopies = false; copiesSheet(); } if (P.err) drawMsg(); }
    else if (what === 'copy') gotCopy(j());
    else if (what === 'lag-reset') lag.reset();
    else if (what === 'clocks') clocksSheet(j());
    else if (what === 'replay-links') replayLinks(j());
    else if (what === 'subs') { P.subs = j(); onlineSubs(); syncSubs(); }
    else if (what === 'segments') { const m = j(); if (m) { if (m.ahead) P.segAhead = m; else P.seg[m.id] = m; drawFloat(); } }
    // an add-on episode's next one (titlecopies.js answerNext): what it is, then its best copy
    else if (what === 'next-info') { P.nextInfo = j(); draw(); }
    else if (what === 'queue-next') {
      const q = j() || {};
      if (q.entry && P.mode === 'vod' && !P.entries[P.index + 1]) P.entries.push(q.entry);
      if (q.none) P.nextNone = q;
      P.asker?.answered();
      if (P.wantNext) { P.wantNext = false; if (q.entry) nextEpisode(); else { if (video?.ended && q.none !== 'last') P.upnext = { cancelled: true, endCard: true }; say(q.say || (q.none === 'last' ? 'This is the last episode' : 'No copy of the next episode yet')); } }
      draw();
    }
  },
  stop: () => end({}),
};
let lastRing = null;   // (the list the app sent with its last play: a play without one means that list, not a group picked in here)
// English sound first when the stream has more than one (the owner's rule); a pick in Audio still wins after this
function englishSound() {
  const at = [...(video?.audioTracks || [])]; if (at.length < 2) return;
  const en = at.find((t) => /^en\b|^eng|english/i.test(t.language || t.label || ''));
  if (en && !en.enabled) { en.enabled = true; at.forEach((t) => { if (t !== en) t.enabled = false; }); }
}
// the TV's packed ring: { tpl: '…/live/u/p/{id}.ts', entries: [[id, name, num, logo, url?]] }
function unpack(o) {
  const [pre, post] = (o.tpl || '').split('{id}');
  return (o.entries || []).map((e) => ({ id: String(e[0]), name: e[1], num: e[2], logo: e[3], url: e[4] || (o.tpl ? `${pre}${e[0]}${post}` : '') }));
}

// ---------- the element ----------
function open() {
  const el = $p();
  el.hidden = false;
  document.body.classList.add('playing');
  el.innerHTML = '<div class="pv"><div class="pv-video"><video playsinline webkit-playsinline x-webkit-airplay="allow" preload="auto"></video><div class="pv-paused" hidden></div><div class="pv-subs" hidden></div><div class="ov"></div><div class="pv-float"></div><div class="pv-msgbox"></div></div><div class="pv-under"></div></div>';
  video = el.querySelector('video');
  online.clear();
  video.addEventListener('playing', () => { clearTimeout(startT); clipCheck(); if (!P || P.clip) return; if (P.recon) clearTimeout(P.recon.t); Object.assign(P, { playing: true, played: true, err: null, waiting: false, recon: null }); failedOnce = false; askNext(); draw(); });
  video.addEventListener('waiting', () => { if (P) { P.waiting = true; drawMsg(); } });
  video.addEventListener('pause', () => draw());
  video.addEventListener('play', () => draw());
  video.addEventListener('loadedmetadata', () => { if (P?.startAt && isFinite(video.duration) && video.duration > P.startAt) { try { video.currentTime = P.startAt; } catch { /* (seeks after) */ } } P && (P.startAt = 0); englishSound(); draw(); syncSubs(); });
  video.addEventListener('error', () => fail(video.error?.code === 4 ? 'This iPhone can\'t play this stream\'s format.' : 'The stream stopped.'));
  video.addEventListener('ended', onEnded);
  video.addEventListener('timeupdate', () => { if (!dragging) drawTrack(); });
  video.addEventListener('webkitpresentationmodechanged', () => { draw(); syncSubs(); });
  // subtitles: drawn by the app over the picture inline; WebKit's own only where the app can't draw (PiP, AirPlay)
  for (const ev of ['enterpictureinpicture', 'leavepictureinpicture', 'webkitcurrentplaybacktargetiswirelesschanged', 'webkitbeginfullscreen', 'webkitendfullscreen']) video.addEventListener(ev, () => syncSubs());
  video.addEventListener('resize', placeSubs);
  video.textTracks?.addEventListener?.('addtrack', () => syncSubs());
  video.textTracks?.addEventListener?.('change', () => syncSubs());
  if (!document.getElementById('ph-safe')) document.body.insertAdjacentHTML('beforeend', '<div id="ph-safe" aria-hidden="true"></div>');
  gestures(el.querySelector('.pv-video'));
  el.onscroll = passed;
  orient(true);
  clearInterval(progT);
  progT = setInterval(tick, 1000);
  window.addEventListener('resize', onResize);
  showOverlay();
}
const onResize = () => { if (P) { orient(); draw(); } };
let wasLand = null;
const isLand = () => window.innerWidth > window.innerHeight;
function orient(first) {
  const land = isLand();
  if (land === wasLand && !first) return;
  wasLand = land;
  // the tabs are portrait; the player follows the phone (open item 1): unlocked while it's up, the status bar hidden in landscape
  try { plug('ScreenOrientation')?.unlock?.(); } catch { /* none */ }
  try { const sb = plug('StatusBar'); if (sb) land ? sb.hide() : sb.show(); } catch { /* none */ }
}
function load() {
  const v = video;
  P.playing = false; P.err = null; P.waiting = true; P.startedAt = Date.now(); P.checked = false; P.clip = false;
  P.offline = null; P.dropped = false; P.stuckAt = 0; P.lastT = 0; P.ct = null;
  destroyHls();
  const src = sourceNow();
  P.src = src;
  drawSubs();
  draw();
  if (!src?.url) { fail('There is no link to play.'); return; }
  if (src.mkv) { fail('mkv'); return; }
  P.startAt = src.startAt || 0;
  mediaSession();
  clearTimeout(startT);
  startT = setTimeout(() => { if (P && !P.playing && !P.err) fail('The stream didn\'t start in 20 seconds.'); }, 20000);
  const isHls = /\.m3u8(\?|$)/i.test(src.url) || src.hls;
  if (isHls && !v.canPlayType('application/vnd.apple.mpegurl') && !IOS) {
    loadHlsJs().then((H) => {
      if (!P || P.src !== src) return;
      if (!H?.isSupported()) { fail('This browser can\'t play HLS.'); return; }
      hls = new H({ startPosition: P.startAt || -1, manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 2 });
      hls.on(H.Events.MANIFEST_PARSED, () => v.play().catch(() => {}));
      hls.on(H.Events.ERROR, (_, d) => { if (d.fatal) fail(d.response?.code ? `The provider answered ${d.response.code}.` : 'The stream stopped.'); });
      hls.loadSource(src.url);
      hls.attachMedia(v);
      P.startAt = 0;
    });
    return;
  }
  v.src = src.url;
  v.play().catch(() => {});
}
function destroyHls() { if (hls) { try { hls.destroy(); } catch { /* gone */ } hls = null; } }
let hlsP = null;
function loadHlsJs() {
  if (window.Hls) return Promise.resolve(window.Hls);
  return hlsP || (hlsP = new Promise((res) => { const s = document.createElement('script'); s.src = 'node_modules/hls.js/dist/hls.min.js'; s.onload = () => res(window.Hls); s.onerror = () => res(null); document.head.appendChild(s); }));
}
// what plays now: { url, hls, mkv, startAt, title, ch?, entry? }
function sourceNow() {
  if (P.mode === 'live') {
    const c = P.ring[P.index];
    const ch = catalog.live?.byId.get(c.id) || catalog.live?.byId.get(+c.id) || null;
    return { url: hlsOf(ch, c.url), hls: true, ch: ch || c, vlc: tsOf(ch, c.url) };
  }
  const e = P.entries[P.index];
  if (!e) return null;
  return { url: e.url, startAt: +e.startAt || 0, mkv: !playsHere({ url: e.url, mime: e.mime, filename: e.filename }), entry: e, vlc: e.url };
}
// error reports: what failed, never which stream (SPEC D10)
function report(why) {
  const e = P.mode === 'vod' ? P.entries[P.index] : null, wf = whyFacts(why);
  problem('play-failed', { stage: P.playing ? 'playing' : 'start', what: P.mode === 'live' ? 'live' : 'vod', source: e?.sourceKind === 'addon' ? 'addon' : S.acc?.type === 'm3u' ? 'm3u' : 'xtream', player: 'native', ...wf }, { key: wf.error });
}
function fail(why) {
  if (!P) return;
  clearTimeout(startT);
  if (P.offline) return;
  if (why !== 'mkv') {
    if (P.mode === 'live' && P.played && video?.paused && P.playing) { P.dropped = true; return; }   // (dropped while paused: asked for again at Play)
    if (navigator.onLine === false) return waitNetwork();
    if (P.mode === 'live' && P.played) return reconnect(why);
    if (P.mode === 'vod' && handOver(why)) return;
  }
  // a live channel's HLS answer that fails once is asked again before giving up (some panels need a second ask)
  if (why !== 'mkv' && P.mode === 'live' && !failedOnce && !P.playing) {
    failedOnce = true;
    const me = P, i = P.index;
    setTimeout(() => { if (P === me && P.index === i && !P.playing) load(); }, 1200);
    if (/in 20 seconds/.test(why)) noFeed();   // (it has waited long enough: a game goes to its next channel at once)
    return;
  }
  P.err = why; P.waiting = false;
  report(why);
  if (why !== 'mkv') copyFailed();
  draw();
  if (why !== 'mkv') noFeed();
  // the provider's own trouble first (ended, not answering), then its stream limit; an add-on's copy isn't the provider's
  const own = P.mode === 'live' || P.entries[P.index]?.sourceKind !== 'addon', me = P;
  if (why !== 'mkv') (own ? providerTrouble() : Promise.resolve(null)).then((t) => t || limitReached()).then((x) => { if (x && P === me && P.err === why) { P.err = x; draw(); } });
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
// the iPhone is offline: the place is kept, and it goes on by itself once the network is back
function waitNetwork() {
  clearTimeout(startT); if (P.recon) clearTimeout(P.recon.t);
  P.offline = { at: here() }; P.playing = false; P.waiting = false; P.err = null;
  draw();
}
window.addEventListener('online', () => { const me = P; if (P?.offline) setTimeout(() => { if (P === me && P.offline) again(P.offline.at); }, 2000); });
const here = () => P.lastT || +P.entries?.[P.index]?.startAt || 0;
function again(at) { if (P.mode === 'vod') P.entries[P.index].startAt = at; load(); }
// a film's or an episode's copy that fails: once more from here when it had played, then the next copy that plays, by
// itself (at most 3 in a row). The provider's copies alone keep the button, as on the TV.
function handOver(why) {
  const e = P.entries[P.index];
  if (!e || P.clip) return false;
  const at = here(), played = P.played;
  if (played && !P.retried) { P.retried = Date.now(); P.played = false; again(at); say('It stopped. Trying again from here…'); return true; }
  if (P.R) return false;
  if (!chainOf(e).some((c) => !(c.provider || c.source === 'provider'))) return false;
  report(why);
  copyFailed();
  return nextByItself(played || P.retried ? Math.max(0, at - 10) : at);
}
function nextByItself(at) {
  const nx = readyCopy(P.entries[P.index]);
  if (!nx || (P.autoCopies || 0) >= 3) return false;
  P.autoCopies = (P.autoCopies || 0) + 1;
  P.err = null; P.waiting = true; P.playing = false;
  switchCopy(nx, at, true);
  say(`That copy didn't play · trying ${copyName(nx)}`);
  draw();
  return true;
}
// once a second: how far behind live the picture is, and a picture that has stood still without data for too long
function watchdog() {
  const t = video.currentTime, now = Date.now(), was = P.ct;
  P.ct = { t, now };
  if (P.playing && t > 0) P.lastT = t;
  const moved = !!was && t !== was.t;
  if (P.mode === 'live' && P.played) {
    if (was && P.playing) { const jump = t - was.t - (now - was.now) / 1000; if (jump > 2) lag.skip(jump); }
    lag.set(P.playing && !video.paused && (moved || !was) && !P.recon);
  }
  if (moved || !P.playing || video.paused || video.ended || P.err || P.switching || document.hidden) P.stuckAt = 0;
  else if (!P.stuckAt) P.stuckAt = now;
  else if (now - P.stuckAt > (P.mode === 'live' ? 12000 : 20000)) { P.stuckAt = 0; fail('The stream stopped sending.'); }
  if (P?.retried && P.playing && moved && now - P.retried > 60e3) P.retried = 0;   // (it held: a later stop gets its own second try)
}
// a replay's links moved (Sync, Not the game?): the chapters, and the picture when it is another moment
function replayLinks(o) {
  const R = P?.R, x = R?.sources?.[R.source];
  if (!x || !o || (o.source != null && o.source !== R.source)) return;
  const url = o.links?.[0]?.url, same = !url || url === P.entries[0].url, at = here();
  if (o.links) x.links = o.links;
  if (o.windowStart) x.windowStart = o.windowStart;
  if (o.tipoffAt != null) R.tipoffAt = o.tipoffAt;
  if (o.chapters) R.chapters = o.chapters;
  if (o.keepPosition && same) return draw();
  if (url) P.entries[0].url = url;
  again(o.keepPosition ? at : (R.tipoffAt || 0) / 1000);
}
function onEnded() {
  if (!P || P.clip) return;
  if (P.mode === 'live') { P.playing = false; endedLive(); return; }
  if (!P.R) {
    sendProgress(true);
    if (hasNext()) {
      if (P.upnext?.cancelled && !P.wantNext) { P.upnext = { cancelled: true, endCard: true }; draw(); return; }
      goNext();
      return;
    }
    emitEvent({ type: 'watched', session: P.s, index: P.index });
  }
  draw();
}
// an episode's next one: lined up by the TV's code (queue), or asked for (an add-on episode: need next)
const isEpisode = () => P?.mode === 'vod' && !P.R && /^episode:/.test(String(P.entries[P.index]?.id || ''));
function askNext(now = false) {
  if (!isEpisode() || P.entries[P.index + 1]) return;
  P.asker ||= nextAsker();
  if (!now && !P.asker.due(video?.duration ? video.duration - video.currentTime : 0)) return;
  P.asker.asked();
  emitEvent({ type: 'need', session: P.s, what: 'next', index: P.index, binge: P.entries[P.index]?.binge || '' });
}
// (each second: asked again while nothing is lined up; and one he asked for that never got an answer)
function nextTick() {
  if (P.wantNext && P.asker?.noAnswer()) { P.wantNext = false; P.asker.answered(); if (video?.ended) P.upnext = { cancelled: true, endCard: true }; say('No answer from your add-ons'); return; }
  if (hasNext() && !P.wantNext && !video?.ended) askNext();
}
const hasNext = () => !!P && P.mode === 'vod' && !P.R && (!!P.entries[P.index + 1] || (isEpisode() && !P.nextInfo?.last && P.nextNone?.none !== 'last'));
function goNext() {
  if (!P) return;
  sendProgress(true);
  emitEvent({ type: 'watched', session: P.s, index: P.index });
  if (P.entries[P.index + 1]) return nextEpisode();
  P.wantNext = true; askNext(true); say('Getting the next episode…');
}
const nextLine = () => { const n = P.entries[P.index + 1]; return n ? { title: n.title || '', sub: n.sub || '' } : P.nextInfo && !P.nextInfo.last ? { title: P.nextInfo.title || '', sub: P.nextInfo.sub || '' } : { title: '', sub: '' }; };
function nextEpisode() {
  if (!P || !P.entries[P.index + 1]) return;
  P.index++;
  Object.assign(P, { upnext: null, autoCopies: 0, done: {}, skipped: null, nextInfo: null, nextNone: null, asker: null, wantNext: false, played: false, retried: 0, subs: null });
  dropOnline();
  emitEvent({ type: 'track', session: P.s, index: P.index });
  if (P.segAhead) { P.seg[P.segAhead.id] = P.segAhead; P.segAhead = null; }
  load();
}

// ---------- Skip intro / recap, Up next (design/ui-v1/skip/SPEC.md 3, 5), as the TV's and the Windows player's ----------
const segNow = () => (P?.mode === 'vod' && !P.R ? P.seg[P.entries[P.index]?.id] || null : null);
const durMs = () => (isFinite(video?.duration) ? video.duration * 1000 : 0);
function skipNow() {
  const s = segNow(), t = (video?.currentTime || 0) * 1000, d = durMs();
  if (!s || s.mode === 'off' || !d) return null;
  for (const [kind, list] of [['recap', s.recap], ['intro', s.intro]]) {
    const w = (list || []).find((x) => (x.end || d) - x.start >= 8000 && t >= x.start && t < (x.end || d) - 1000);
    if (w) return { kind, w, label: kind === 'recap' ? 'Skip recap' : 'Skip intro' };
  }
  return null;
}
function doSkip(how) {
  const k = skipNow();
  if (!k) return;
  const s = segNow();
  P.skipped = { kind: k.kind, from: video.currentTime, label: k.kind === 'recap' ? 'Recap skipped' : 'Intro skipped', until: Date.now() + 5000 };
  video.currentTime = ((k.w.end || durMs()) - 500) / 1000;
  if (s.show) emitEvent({ type: 'skip', session: P.s, index: P.index, show: s.show.key, episode: s.show.episode, how, level: s.level, anchored: true, back: false });
  drawFloat(); drawTrack();
}
function segments() {
  if (P.mode !== 'vod' || P.R || P.clip || !P.playing) return;
  const s = segNow(), t = video.currentTime * 1000, d = durMs(), k = skipNow();
  // skips by itself where the show says so (an intro: mode auto; a recap after an episode he watched)
  if (k && !P.done[`${k.kind}:${k.w.start}`] && t < k.w.start + 2500 && (k.kind === 'intro' ? s.mode === 'auto' : s.recapAuto === true)) { P.done[`${k.kind}:${k.w.start}`] = true; doSkip('self'); }
  // Up next: at the credits (known), else the last 40 s of an episode with one after it
  if (hasNext() && !P.upnext && d > 120e3) {
    const cr = s?.credits?.[0]?.start || s?.preview?.[0]?.start || 0, at = cr > 0 && cr < d ? cr : d - 40000;
    if (t >= at && t < d - 1000) P.upnext = { left: 15 };
  }
  if (P.upnext && !P.upnext.cancelled && !video.paused && --P.upnext.left < 0) { P.upnext = { cancelled: true }; goNext(); }
  drawFloat();
}
function drawFloat() {
  const box = $p()?.querySelector('.pv-float');
  if (!box || !P) return;
  const u = P.upnext, k = skipNow();
  let html = '';
  if (P.err || P.offline || P.recon) html = '';
  else if (u && (!u.cancelled || u.endCard)) {
    const n = nextLine();
    html = `<div class="pv-upnext"><div class="col"><small>${u.endCard ? 'Next episode' : `Next episode in ${Math.max(0, u.left)} s`}</small><b>${esc(n.sub || n.title)}</b></div><button class="pill noicon" data-act="next">Play now</button><button class="ghost" data-act="${u.endCard ? 'close' : 'upstay'}">${u.endCard ? 'Close' : 'Stay here'}</button></div>`;
  } else if (k) html = `<button class="pv-act pri" data-act="skip-seg">${ic('fwd')}${esc(k.label)}</button>`;
  else if (P.skipped && Date.now() < P.skipped.until) html = `<button class="pv-act" data-act="skipback">${esc(P.skipped.label)} · go back</button>`;
  if (box._html !== html) { box.innerHTML = html; box._html = html; }
}
function tick() {
  if (!P || !video) return;
  watchdog();
  if (!P || !video) return;
  segments();
  if (P.mode === 'vod' && video.currentTime > 0) placeTick(video.paused, video.currentTime);
  if (P.playing && !P.err) nextTick();
  if (P.mode === 'live' || P.R) drawTrack();
  if (P.mode === 'live') askMeta([chNow().id]);
  subsCame();
  if (Math.floor(Date.now() / 1000) % 15 === 0) drawCorner();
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
  if (!P || P.mode !== 'vod' || !video || !maySave()) return;
  P.lastProg = Date.now();
  const d = P.R ? P.R.windowMs / 1000 : video.duration;
  if (!isFinite(d) || !d) return;
  emitEvent({ type: 'progress', session: P.s, index: P.index, t: video.currentTime, d, final: !!final });
}
// the player closes (X, swipe down): its exit carries where you got to; quiet: another play replaces it
function end({ quiet = false, then } = {}) {
  if (!P) return;
  const was = P;
  if (P.recon) clearTimeout(P.recon.t);
  sendProgress(true);
  const t = video?.currentTime || 0, d = was.R ? was.R.windowMs / 1000 : maySave() ? video?.duration || 0 : 0;   // (0: nothing is saved)
  P = null;
  clearTimeout(startT); clearInterval(progT); clearTimeout(hideT);
  destroyHls();
  if (video) { try { video.pause(); video.removeAttribute('src'); video.load(); } catch { /* gone */ } }
  emitEvent({ type: 'exit', session: was.s, index: was.index, t, d: isFinite(d) ? d : 0, played: was.R ? t * 1000 : undefined, ...(then ? { then } : {}) });
  if (quiet) return;
  window.removeEventListener('resize', onResize);
  $p().hidden = true; $p().innerHTML = ''; video = null;
  document.body.classList.remove('playing');
  try { plug('StatusBar')?.show?.(); } catch { /* none */ }
  try { plug('ScreenOrientation')?.lock?.({ orientation: 'portrait' }); } catch { /* none */ }
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  emit('phone-player-closed');
}
export const closePlayer = () => end({});

// ---------- a link that only downloads (copies/RANKING.md 2.2): the add-on sent its short "downloading" clip ----------
// Known once the length is: the clip stops, nothing is saved for it, and the next copy that plays starts by itself (at
// most 3 in a row, and never when he chose the download). With none, the card says what is happening.
const isAddon = (e) => e?.sourceKind === 'addon';
const readyCopy = (e) => { const k = playingKey(e); return chainOf(e).find((y) => y.key !== k && !y.failed && !y.clip && !y.notReady && hereC(y)) || null; };
function clipCheck(d = video?.duration) {
  const e = P?.mode === 'vod' && !P.R ? P.entries[P.index] : null;
  if (!e || P.checked || !isAddon(e) || !(d > 0) || !isFinite(d)) return;
  P.checked = true;
  if (!isPlaceholder({ sec: d, runtime: +e.runtime || 0, episode: /^episode:/.test(String(e.id)), download: !!e.download })) return;
  P.clip = true;
  try { video.pause(); } catch { /* gone */ }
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
  return { b: 'Downloading to your debrid service', p: `${e?.source || 'Your add-on'} has started it, and the ${what} plays once it's there. Small ones take a few minutes, big ones longer. It waits in Library › Saved.` };
}

// ---------- live: tuning inside the ring ----------
function tune(i) {
  if (!P || P.mode !== 'live') return;
  P.index = (i + P.ring.length) % P.ring.length;
  P.game = null;
  failedOnce = false;
  if (P.recon) clearTimeout(P.recon.t);
  P.recon = null; P.played = false; P.ends = 0; lag.stop();
  emitEvent({ type: 'track', session: P.s, id: P.ring[P.index].id });
  haptic();
  load();
}
function groupsSheet(list) {
  radio('Channels', list.map((g) => ({ v: g.key, l: g.name, sub: `${g.count} channel${g.count === '1' || g.count === 1 ? '' : 's'}` })), list.find((g) => g.name === P?.ringName)?.key, (k) => { if (P) emitEvent({ type: 'group', session: P.s, key: k }); });
}

// ---------- what the screen says ----------
const chNow = () => (P?.mode === 'live' ? P.ring[P.index] : null);
const isGame = () => !!(P?.R?.gameId || P?.game);
const gameOfR = () => (P?.R?.gameId ? gameById(P.R.gameId) : null);
// the replay's window: where the live point is (an archive can't be past now) and the chapters (Tip-off to Q4 as aired)
function replayView() {
  const R = P.R, src = R.sources?.[R.source] || {};
  const ws = src.windowStart || 0, win = R.windowMs || 0;
  const pos = (video?.currentTime || 0) * 1000;
  const livePt = ws ? Math.max(0, Math.min(win, Date.now() - ws - (src.delay || 0) * 1000)) : win;
  const chapters = (R.chapters || []).filter((c) => c.at <= livePt);
  const cur = [...chapters].reverse().find((c) => c.at <= pos + 2000);
  const nextCh = chapters.find((c) => c.at > pos + 5000 && c.key !== 'tip');
  const hiddenNow = R.hidden && !(R.gameId && isSeen(gameById(R.gameId) || { id: R.gameId }));
  return { R, ws, win, pos, livePt, chapters, cur, nextCh, hiddenNow, src, live: livePt < win - 60e3 && Date.now() - ws < win };
}
const chapterWord = (c) => (!c ? '' : c.key === 'tip' ? 'Q1' : c.label);
function titleBlock() {
  if (P.mode === 'live') {
    const c = chNow(), m = meta[c.id] || {};
    const g = P.game;
    const name = g ? g.title : m.now || c.name;
    const sub = [c.num ? String(c.num) : '', cleanCh(c.name), m.end ? `until ${hm(m.end)}` : '', resTag()].filter(Boolean);
    const what = g?.hidden ? `${ic('eyeOff')}Score hidden · the spoiler shield` : m.next ? `Next ${esc(m.next)}` : '';
    return { name, sub, what, live: true };
  }
  const e = P.entries[P.index] || {};
  if (P.R) {
    const R = P.R, ch = R.sources?.[R.source]?.channel;
    return { name: R.title, sub: [cleanCh(ch?.name || ''), R.kind === 'game' ? 'From tip-off' : 'Replay', resTag()].filter(Boolean), what: `<span class="tick">${ic('tick')}</span>${R.kind === 'programme' ? 'From the start' : 'From tip-off'} · the archive copy · HLS`, live: false };
  }
  return { name: e.title || '', sub: [e.sub || '', resTag()].filter(Boolean), what: e.label ? `<span class="tick">${ic('tick')}</span>${esc(e.label)}${e.source && e.source !== 'provider' ? ` · ${esc(e.source)}` : ''}` : '' };
}
// the quality the picture really has (review 2, S2: the badge says what plays)
function resTag() {
  const h = video?.videoHeight || 0;
  return h >= 2000 ? '4K' : h >= 1000 ? '1080p' : h >= 700 ? '720p' : h ? `${h}p` : '';
}
function cornerHtml() {
  if (P.R) {
    const v = replayView();
    if (P.R.kind === 'game' || P.R.gameId) {
      const where = v.cur ? `You're in ${chapterWord(v.cur)}` : 'Before tip-off';
      const gap = v.live ? Math.round((v.livePt - v.pos) / MIN) : 0;
      const behind = v.live && gap >= 1 ? ` · ${gap >= 60 ? `${Math.floor(gap / 60)} h ${gap % 60} min` : `${gap} min`} behind live` : '';
      return v.hiddenNow ? `<b>${ic('eyeOff')}Score hidden</b><span>${esc(where + behind)}</span>` : `<b>${esc(where)}</b><span>${esc(behind.replace(/^ · /, '') || 'Replay')}</span>`;
    }
    const left = Math.max(0, v.win - v.pos) / 1000;
    return `<b>Ends ${hm(Date.now() + left * 1000)}</b><span>${leftText(left)}</span>`;
  }
  if (P.mode === 'live') {
    const g = P.game;
    if (g) {
      if (g.hidden) return `<b>${ic('eyeOff')}Score hidden</b><span>${esc(g.started === false ? g.clock : 'Live')}</span>`;
      return `<b>${esc(g.away?.abbr || '')} ${esc(g.score?.[0] ?? '')}–${esc(g.score?.[1] ?? '')} ${esc(g.home?.abbr || '')}</b><span>${esc(g.clock || '')}${g.synced != null ? ` · synced ${g.synced} s` : ''}</span>`;
    }
    const m = meta[chNow().id] || {};
    return m.end ? `<b>Ends ${hm(m.end)}</b><span>${leftText((m.end - Date.now()) / 1000)}</span>` : '';
  }
  const d = video?.duration, t = video?.currentTime || 0;
  return isFinite(d) && d ? `<b>Ends ${hm(Date.now() + (d - t) * 1000)}</b><span>${leftText(d - t)}</span>` : '';
}
function draw() {
  if (!P || !video) return;
  const root = $p().querySelector('.pv');
  const land = isLand();
  root.classList.toggle('land', land);
  root.querySelector('.pv-video').classList.toggle('fill', fill);
  root.querySelector('.pv-paused').hidden = !video.paused || !P.playing;
  const tb = titleBlock(), strip = land ? '' : castStrip(), d = video.duration;
  root.classList.toggle('faces', !!strip || (land && P.mode === 'vod' && !P.R && !!P.cast?.list.length));   // (a film standing still, its cast at hand: the picture bright, to compare)
  if (strip && isFinite(d) && d) tb.sub = [...tb.sub, `Ends ${hm(Date.now() + (d - video.currentTime) * 1000)}`];
  const pip = '<button class="pv-ovb" data-act="pip" aria-label="Picture in picture">' + ic('pip') + '</button>';
  const air = '<button class="pv-ovb" data-act="airplay" aria-label="AirPlay">' + ic('airplay') + '</button>';
  const titleHtml = `<div class="pv-title"><h1>${esc(tb.name)}</h1><div class="sub"><span class="tx">${esc(tb.sub.join(' · '))}</span>${tb.live && !P.R ? '<span class="live sm">Live</span>' : ''}</div>${tb.what ? `<div class="what">${tb.what}</div>` : ''}</div>`;
  const ov = root.querySelector('.ov');
  if (land) {
    ov.innerHTML = `<div class="tsc"></div><div class="bsc"></div>
      <div class="ltop"><button class="pv-ovb" data-act="close" aria-label="Close">${ic('close')}</button>${titleHtml}<div class="pv-tr pv-corner2">${cornerHtml()}</div></div>
      <div class="lbar">${btnsHtml(true, pip, air)}${trackHtml()}${endsHtml(true)}</div>`;
    root.querySelector('.pv-under').innerHTML = '';
  } else {
    ov.innerHTML = `<div class="tsc"></div><div class="bsc"></div><button class="pv-ovb" data-act="close" style="left:8px" aria-label="Close">${ic('close')}</button>
      <div style="position:absolute;right:8px;top:6px;display:flex;gap:4px">${air.replace('pv-ovb', 'pv-ovb" style="position:static')}${pip.replace('pv-ovb', 'pv-ovb" style="position:static')}</div>
      <div class="pv-corner">${cornerHtml()}</div>${netChip()}${strip ? `<button class="who-play" data-act="pause" aria-label="Play">${ic('play')}</button><button class="who-back" data-act="rew" aria-label="Back 10 seconds">${ic('rew')}<small>10</small></button>` : ''}`;
    const x = root.querySelector('.pv-cast .rail')?.scrollLeft || 0;
    root.querySelector('.pv-under').innerHTML = `${strip ? `<div class="pv-now"><div><b>${esc(tb.name)}</b><span class="left">${isFinite(d) && d ? leftText(d - video.currentTime) : ''}</span><button data-act="options" aria-label="Options">${ic('sliders')}</button></div></div>` : ''}${titleHtml}${trackHtml()}${endsHtml(false)}${btnsHtml(false)}${actsHtml()}${zapHtml()}${strip}`;
    if (x) root.querySelector('.pv-cast .rail')?.scrollTo({ left: x, behavior: 'instant' });
  }
  drawFloat();
  root.style.setProperty('--vh', `${root.querySelector('.pv-video').offsetHeight}px`);
  drawMsg();
  placeSubs();
  passed();
}
function netChip() {
  const t = navigator.connection?.type;
  return t === 'cellular' ? `<span class="pv-chip">${ic('data')}Mobile data${resTag() ? ` · ${resTag()}` : ''}</span>` : '';
}
// scrolled down the cast: the buttons go before the pinned picture cuts them, and Play stands on it instead
function passed() {
  const root = $p()?.querySelector('.pv'), b = root?.querySelector('.pv-under .pv-btns');
  root?.classList.toggle('past', !!b && root.classList.contains('faces') && b.getBoundingClientRect().top < root.querySelector('.pv-video').getBoundingClientRect().bottom + 4);
}
function drawCorner() { const c = $p()?.querySelector('.pv-corner, .pv-corner2'); if (c && P) { c.innerHTML = cornerHtml(); placeSubs(); } }
function drawMsg() {
  const box = $p()?.querySelector('.pv-msgbox');
  if (!box || !P) return;
  if (P.offline || (P.recon && (P.recon.n > 1 || P.recon.limited))) {
    const w = P.recon?.why, b = P.offline ? 'This iPhone is offline' : w?.limit ? w.text : w?.title || 'The channel dropped out';
    const t = P.offline ? 'It goes on by itself once the internet is back.' : `${w?.limit ? 'Stop it on the other device.' : w?.text || 'The provider stopped sending it.'} Trying again by itself…`;
    box.innerHTML = `<div class="pv-msg"><b>${esc(b)}</b><p>${esc(t)}</p><div class="act"><button class="pill noicon" data-act="retry">Try now</button></div></div>`;
    return;
  }
  if (P.err) {
    if (P.err.clip) {
      const w = clipWords(), nc = P.switching ? null : nextCopy();
      box.innerHTML = `<div class="pv-msg"><b>${esc(w.b)}</b><p>${esc(w.p)}</p>${nc ? `<p class="nx">Next: ${esc(nc.line)}</p>` : ''}<div class="act">${P.switching ? '' : `${nc ? '<button class="pill noicon" data-act="nextcopy">Play the next copy</button>' : ''}<button class="${nc ? 'ghost' : 'pill noicon'}" data-act="retry">Check again</button>`}</div></div>`;
      return;
    }
    const src = P.src || {};
    const mkv = P.err === 'mkv';
    const lim = typeof P.err === 'object' && P.err.limit;
    const title = mkv ? 'Only an MKV copy · this iPhone can\'t play MKV' : lim ? P.err.text : P.err.title || 'This stream won\'t play on this iPhone';
    const text = mkv ? 'Infuse or VLC plays it. Subtitles don\'t go with it.' : lim ? 'Stop it on the other device, then try again.' : P.err.title ? esc(P.err.text) : `${esc(P.err)} ${P.mode === 'live' ? 'The provider may not send this channel as HLS. VLC plays it as it is.' : 'VLC or Infuse may play it.'}`;
    // a copy that fails (or is MKV): the next copy that plays here, as the TV offers it (SPEC 7.6)
    const nx = lim ? null : nextCopy();
    const next = nx ? `<button class="pill noicon" data-act="nextcopy">Try the next copy</button>` : '';
    const nxLine = nx ? `<p class="nx">Next: ${esc(nx.line)}</p>` : '';
    box.innerHTML = `<div class="pv-msg"><b>${esc(title)}</b><p>${text}</p>${nxLine}<div class="act">${next}${mkv ? `<button class="${next ? 'ghost' : 'pill noicon'}" data-act="infuse">Open in Infuse</button>` : `<button class="${next ? 'ghost' : 'pill noicon'}" data-act="retry">Try again</button>`}<button class="ghost" data-act="vlc">Open in VLC</button></div></div>`;
    return;
  }
  const slow = P.waiting && Date.now() - (P.startedAt || 0) > 2000;
  box.innerHTML = P.waiting ? `<div class="pv-msg" style="background:${P.playing ? 'transparent' : '#000'}">${slow || P.playing ? '<div class="spin"></div>' : ''}</div>` : '';
  if (P.waiting && !slow) setTimeout(() => P?.waiting && drawMsg(), 2100);
}

// ---------- the track (the TV's v2 bar) ----------
function trackModel() {
  if (P.R) {
    const v = replayView();
    const ticks = v.chapters.filter((c) => c.key !== 'tip' || true).map((c) => ({ at: c.at / v.win, label: c.label === 'Halftime' ? 'Half' : c.label, on: v.cur === c }));
    return { p: v.pos / v.win, live: v.live ? v.livePt / v.win : null, ahead: v.hiddenNow ? (v.live ? v.livePt / v.win : null) : null, ticks, left: fmtTime(v.pos / 1000), right: v.hiddenNow ? 'End hidden' : `−${fmtTime((v.win - v.pos) / 1000)}`, endHidden: v.hiddenNow, seek: true };
  }
  if (P.mode === 'live') {
    const m = meta[chNow().id] || {};
    const p = m.start && m.end ? (Date.now() - m.start) / (m.end - m.start) : 1;
    return { p: Math.max(0, Math.min(1, p)), live: null, ticks: [], left: m.start ? hm(m.start) : '', right: m.end ? hm(m.end) : '', liveEnd: true, seek: false };
  }
  const d = video?.duration, t = video?.currentTime || 0;
  return { p: isFinite(d) && d ? t / d : 0, ticks: [], left: fmtTime(t), right: isFinite(d) && d ? `−${fmtTime(d - t)}` : '', seek: isFinite(d) && d > 0 };
}
const pct = (x) => `${(Math.max(0, Math.min(1, x)) * 100).toFixed(2)}%`;
function trackHtml() {
  const m = trackModel();
  return `<div class="pv-track" data-seek="${m.seek ? 1 : 0}" style="--p:${pct(m.p)}"><div class="t"></div>${m.ahead != null ? `<div class="ahead" style="left:${pct(m.ahead)}"></div>` : ''}<div class="p"></div>${m.ticks.map((t) => `<div class="tick" style="left:${pct(t.at)}"></div>`).join('')}${m.live != null ? `<div class="ld" style="left:${pct(m.live)}"></div>` : ''}${m.seek ? '<div class="th"></div>' : ''}</div>`;
}
function endsHtml(land) {
  const m = trackModel();
  const marks = m.ticks.filter((t, i, l) => !l.slice(0, i).some((x) => Math.abs(x.at - t.at) < 0.09)).map((t) => `<span class="ch${t.on ? ' on' : ''}" style="left:${pct(t.at)}">${esc(t.label)}</span>`).join('');
  const hint = land && P.mode === 'vod' && hintDue() ? `<span class="hint">double-tap the edges ${isGame() ? '1 min' : '10 s'} · drag the bar</span>` : '';
  return `<div class="pv-ends"><span class="l">${esc(m.left)}</span>${marks}${m.live != null ? `<span class="live sm" style="left:${pct(m.live)}">Live</span>` : ''}${hint}<span class="r">${m.endHidden ? `${ic('eyeOff')}` : m.liveEnd ? '<span class="live sm">Live</span>' : esc(m.right)}</span></div>`;
}
function drawTrack() {
  const root = $p()?.querySelector('.pv');
  if (!root || !P) return;
  const tr = root.querySelector('.pv-track');
  if (!tr) return;
  const m = trackModel();
  if (tr.dataset.seek !== (m.seek ? '1' : '0')) { draw(); return; }   // (the length came after the last redraw)
  tr.style.setProperty('--p', pct(m.p));
  const en = root.querySelector('.pv-ends .l');
  if (en) en.textContent = m.left;
  const r = root.querySelector('.pv-ends .r');
  if (r && !m.endHidden && !m.liveEnd) r.textContent = m.right;
}
const HINT = 'tuner.phHint';
const hintDue = () => { try { return (+localStorage.getItem(HINT) || 0) < 5; } catch { return false; } };
const hintSeen = () => { try { localStorage.setItem(HINT, String((+localStorage.getItem(HINT) || 0) + 1)); } catch { /* none */ } };

// ---------- the buttons ----------
const step = () => (isGame() ? 60 : 10);
function btnsHtml(land, pip = '', air = '') {
  const paused = video?.paused;
  const pp = `<button class="pv-k big" data-act="pause" aria-label="${paused ? 'Play' : 'Pause'}">${ic(paused ? 'play' : 'pause')}</button>`;
  const seekable = P.mode === 'vod';
  const s = step();
  const rew = seekable ? `<button class="pv-k" data-act="rew" aria-label="Back ${s} seconds">${ic('rew')}<small>${s === 60 ? '1m' : '10'}</small></button>` : '';
  const fwd = seekable ? `<button class="pv-k" data-act="fwd" aria-label="Forward ${s} seconds">${ic('fwd')}<small>${s === 60 ? '1m' : '10'}</small></button>` : '';
  const subs = `<button class="pv-k" data-act="subs" aria-label="Subtitles and audio">${ic('cc')}</button>`;
  const opts = `<button class="pv-k" data-act="options" aria-label="Options">${ic('sliders')}</button>`;
  // (portrait: the two side buttons carry their words, as in the mock: Subs & audio, Options)
  if (!land) return `<div class="pv-btns capd">${subs.replace('</button>', '<span class="cap l">Subs &amp; audio</span></button>')}${rew || '<span style="width:48px"></span>'}${pp}${fwd || '<span style="width:48px"></span>'}${opts.replace('</button>', '<span class="cap r">Options</span></button>')}</div>`;
  return `<div class="pv-btns">${rew}${pp}${fwd}${actsInline()}<span class="sp"></span>${subs}${air.replace('pv-ovb', 'pv-k sm')}${pip.replace('pv-ovb', 'pv-k sm')}${opts}</div>`;
}
// the game's actions (Skip to Q3, Back to live, Game) and an episode's Next episode
function actList() {
  const out = [];
  if (P.R && (P.R.gameId || P.R.kind === 'game')) {
    const v = replayView();
    if (v.nextCh) out.push(`<button class="pv-act" data-act="skip">${ic('chevR')}Skip to ${esc(v.nextCh.label === 'Halftime' ? 'Half' : v.nextCh.label)}</button>`);
    if (v.live && P.R.live) out.push('<button class="pv-act" data-act="tolive"><span class="live sm">Live</span>Back to live</button>');
    out.push(`<button class="pv-act" data-act="game">${ic('ball')}Game</button>`);
  } else if (P.mode === 'live' && P.game) {
    if (P.game.kept && P.game.started) out.push(`<button class="pv-act" data-act="tipoff">${ic('tipoff')}From tip-off</button>`);
    out.push(`<button class="pv-act" data-act="game">${ic('ball')}Game</button>`);
  } else if (hasNext()) out.push(`<button class="pv-act" data-act="next">Next episode ${ic('chevR')}</button>`);
  if (CAST_HERE && P.mode === 'vod' && !P.R && video?.paused && (isLand() || !P.cast?.list.length)) out.push(`<button class="pv-act" data-act="cast">${ic('user')}See the cast</button>`);   // (standing still is when one asks)
  return out;
}
const personPage = (p) => openPerson({ film: holdFilm(), role: partOf(p), tmdb: p.tmdb, imdb: p.imdb, name: p.name, photo: p.photos?.[0] });
// upright and standing still, the cast is there under the buttons, without a press (an episode's guests only in the list, when asked for)
// (built, but the owner wants it out only once it's as good as on the TV and Windows: design/ui-v1/who/SPEC.md 7. The tests turn it on.)
const CAST_HERE = globalThis.__castHere === true;
function castStrip() {
  if (!CAST_HERE || P.mode !== 'vod' || P.R || !video?.paused || !P.playing) return '';
  const me = P, id = P.entries[P.index]?.id;
  if (P.castAsked !== id) return '';   // (who is in it can give something away: only once asked for)
  if (P.cast?.id !== id) {
    const c = P.cast = { id, list: [] };
    whoQuery().then((q) => { if (q) titlePlaying(titleOf(q)); return q && castFor(q); }).then((r) => { const all = (r?.people || []).filter((p) => !p.guest); c.n = all.length; c.from = r?.from; c.few = c.n <= 12 && all.length === r.people.length; all.sort((a, b) => !a.photos?.length - !b.photos?.length); c.list = all.slice(0, c.few ? 12 : 8); if (P !== me || P.cast !== c || !c.list.length) return; draw(); if (c.few && c.from === 'wikidata') photoCredits(c.list).then((x) => { if (P === me && P.cast === c && [...x.values()].length) { c.by = x; draw(); } }); findFaces(c.list, (u) => { if (P === me && P.cast === c) stripFace(c.list, u); }); }).catch(() => {});
  }
  if (!P.cast.list.length) return '';
  return `<div class="pv-cast${P.cast.few ? ' few' : ''}"><div class="h"><span>Cast${P.cast.few ? ` <i>${P.cast.n}</i>` : ''}<small>${SPOT}</small></span>${P.cast.few ? '' : `<button data-act="cast">All ${P.cast.n}${ic('chevR')}</button>`}</div><div class="rail">${P.cast.list.map((p, i) => `<div class="pp"><button class="who-cover" data-act="cast-${i}" aria-label="${esc(p.name)}"></button><span class="ph"><i>${esc(initials(p.name))}</i>${p.photos?.[0] ? `<img src="${esc(smallPhoto(p))}"${photoFace(p.photos[0]) ? ` data-face="${photoFace(p.photos[0]).join()}"` : ''} alt="" onerror="this.remove()">` : ''}</span><b>${esc(p.name)}</b>${partOf(p) ? `<small>${esc(partOf(p))}</small>` : hasPart(p) ? `<button class="who-part" data-act="part-${i}" aria-label="Show ${esc(p.name)}'s character">Character</button>` : ''}</div>`).join('')}</div>${P.cast.few ? `<div class="cr">${FROM[P.cast.from] || ''}</div>${P.cast.by ? `${creditsRow(!!P.cast.open, ic)}${P.cast.open ? credited().map((p, i) => creditRow(p, P.cast.by.get(p.photos[0]), `by-${i}`, esc, ic('ext'))).join('') : ''}` : ''}` : `<button class="ghost all" data-act="cast">See all ${P.cast.n}</button><div class="cr">${FROM[P.cast.from] || ''}</div>`}</div>`;
}
const credited = () => P.cast.list.filter((p) => P.cast.by?.has(p.photos?.[0]));
// a photo's face is known now: the round one is cropped to it where it stands
function stripFace(list, u) {
  for (const b of $p()?.querySelectorAll('.pv-cast .pp') || []) {
    const p = list[+b.querySelector('.who-cover').dataset.act.slice(5)], img = b.querySelector('img');
    if (!img || p?.photos?.[0] !== u) continue;
    img.dataset.face = photoFace(u).join();
    if (img.getAttribute('src') !== smallPhoto(p)) img.src = smallPhoto(p); else if (img.complete) crop(img);
  }
}
document.addEventListener('load', (e) => { if (e.target.closest?.('.pv-cast')) crop(e.target); }, true);
// the cast (Who is that?): the film stands still meanwhile, and its picture stays in view above the list, or beside it sideways
async function cast() {
  // upright, a short cast is all there under the player already: the page goes to it
  if (!isLand() && video) {
    video.pause(); P.castAsked = P.entries[P.index]?.id; draw();
    const me = P, id = P.entries[P.index]?.id;
    for (let i = 0; i < 20 && P === me && !P.cast?.n; i++) await new Promise((r) => setTimeout(r, 100));
    if (P !== me || P.entries[P.index]?.id !== id) return;
    const b = P.cast?.few && $p()?.querySelector('.pv-cast');
    if (b) { const q = $p(), v = q.querySelector('.pv-video'); q.scrollTo({ top: q.scrollTop + b.getBoundingClientRect().top - v.getBoundingClientRect().bottom - 48, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
  }
  const play = video && !video.paused, low = isLand() ? 0 : Math.round(video?.getBoundingClientRect().bottom || 0);
  if (play) video.pause();
  if (low) document.documentElement.style.setProperty('--who-top', `${low}px`); else document.documentElement.style.removeProperty('--who-top');
  $p()?.classList.add('casting');   // (the player's own Close and corner buttons step back: the list has a Close)
  return castSheet({
    ui: { ic, esc, sheet: (h, o) => sheet(h, { ...o, cls: 'under' }) }, names: false, full: true, onPlay: () => video?.play().catch(() => {}), onBack: () => seekBy(-10), title: `${titleBlock().name}${isFinite(video?.duration) ? ` · ${leftText(video.duration - video.currentTime)}` : ''}`, find: findFaces,
    onClose: () => { $p()?.classList.remove('casting'); if (play) video?.play().catch(() => {}); },
    openUrl: (u) => { window.location.href = u; }, onPerson: personPage,
  });
}
const actsHtml = () => { const a = actList(); return a.length ? `<div class="pv-row">${a.join('')}</div>` : ''; };
const actsInline = () => actList().join('');
const askMeta = metaAsker(meta, (ids) => emitEvent({ type: 'need-meta', session: P.s, ids }));
function zapHtml() {
  if (P.mode !== 'live') return '';
  const n = P.ring.length, i = P.index;
  const around = [];
  for (let k = -1; k <= 6 && around.length < Math.min(n, 8); k++) around.push((i + k + n) % n);
  const ids = [...new Set(around)];
  askMeta(ids.map((x) => P.ring[x].id));
  const rows = ids.map((x) => {
    const c = P.ring[x], m = meta[c.id] || {};
    return `<button class="lv-ch${x === i ? ' cur' : ''}" data-tune="${x}"><span class="no">${c.num || ''}</span>${tileOf(c)}<span class="col"><span class="nm"><span class="n">${esc(cleanCh(c.name))}</span>${m.live ? '<span class="live sm">Live</span>' : ''}</span><span class="pg${m.now ? '' : ' dim'}">${esc(m.now || (m.start === undefined ? '' : 'No guide information'))}</span></span></button>`;
  }).join('');
  return `<div class="pv-zap"><div class="h">Channels<span>${esc(P.ringName)} · ${i + 1} of ${n}</span><button class="more" data-act="groups">Groups ${ic('chevR')}</button></div>${rows}</div>`;
}

// ---------- taps ----------
document.addEventListener('click', (e) => {
  const root = $p();
  if (!P || root.hidden || !root.contains(e.target)) return;
  const tz = e.target.closest('[data-tune]');
  if (tz) { tune(+tz.dataset.tune); return; }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  showOverlay();
  act(b.dataset.act);
});
function act(a) {
  const v = video;
  if (a === 'close') return end({});
  if (a === 'pause') { if (P.dropped) load(); else if (v.paused) v.play().catch(() => {}); else v.pause(); draw(); return; }
  if (a === 'rew' || a === 'fwd') return seekBy(a === 'rew' ? -step() : step());
  if (a === 'pip') {
    try { if (v.webkitSupportsPresentationMode?.('picture-in-picture')) v.webkitSetPresentationMode(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture'); else if (document.pictureInPictureEnabled) (document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture()).catch(() => say('Picture in picture isn\'t available here')); else say('Picture in picture isn\'t available here'); } catch { say('Picture in picture isn\'t available here'); }
    return;
  }
  if (a === 'airplay') { if (v.webkitShowPlaybackTargetPicker) v.webkitShowPlaybackTargetPicker(); else say('AirPlay isn\'t available here'); return; }
  if (a === 'retry') { failedOnce = false; if (P.recon) { clearTimeout(P.recon.t); P.recon.pending = false; P.recon.n = 0; } return P.offline ? again(P.offline.at) : P.mode === 'vod' && !P.clip ? again(here()) : load(); }
  if (a === 'skip-seg') return doSkip('press');
  if (a === 'skipback') { const b = P.skipped; P.skipped = null; if (b) v.currentTime = b.from; drawFloat(); return; }
  if (a === 'upstay') { P.upnext = { cancelled: true }; drawFloat(); return; }
  if (a === 'vlc') return handOff(vlcUrl(P.src?.vlc || P.src?.url), 'VLC');
  if (a === 'infuse') return handOff(infuseUrl(P.src?.url), 'Infuse');
  if (a === 'options') return options();
  if (a === 'cast') return cast();
  if (a === 'credits') { P.cast.open = !P.cast.open; draw(); return; }
  if (/^by-\d+$/.test(a)) { window.location.href = photoPage(credited()[+a.slice(3)]?.photos[0]); return; }
  if (/^part-\d+$/.test(a)) { const p = P.cast?.list[+a.slice(5)]; if (p) { showPart(p); draw(); } return; }
  if (/^cast-\d+$/.test(a)) { const p = P.cast?.list[+a.slice(5)]; if (p) personPage(p); return; }
  if (a === 'nextcopy') { const nx = nextCopy(); if (nx) nx.go(); return; }
  if (a === 'subs') return subsSheet();
  if (a === 'groups') return emitEvent({ type: 'need', session: P.s, what: 'groups' });
  if (a === 'next') return goNext();
  if (a === 'skip') { const n = replayView().nextCh; if (n) { video.currentTime = Math.max(0, n.at / 1000 - 10); draw(); } return; }
  if (a === 'tolive') return toLive();
  if (a === 'tipoff') return emitEvent({ type: 'tipoff', session: P.s });
  if (a === 'game') return gameSheet();
}
function seekBy(sec) {
  const v = video;
  if (!v || P.mode !== 'vod') return;
  let to = v.currentTime + sec;
  if (P.R) { const rv = replayView(); if (rv.live) to = Math.min(to, rv.livePt / 1000 - 5); }   // never past what has aired
  if (isFinite(v.duration)) to = Math.min(to, v.duration - 1);
  v.currentTime = Math.max(0, to);
  flash(`${sec < 0 ? '−' : '+'}${Math.abs(sec) >= 60 ? `${Math.abs(sec) / 60} min` : `${Math.abs(sec)} s`}`, sec < 0 ? 'l' : 'r');
  drawTrack();
}
function flash(text, side) {
  const box = $p()?.querySelector('.pv-video');
  if (!box) return;
  const f = document.createElement('div');
  f.className = 'pv-seek';
  f.style[side === 'l' ? 'left' : 'right'] = '18%';
  f.textContent = text;
  box.appendChild(f);
  setTimeout(() => f.remove(), 700);
}
function toLive() {
  const R = P.R, ch = R?.live && (catalog.live?.byId.get(String(R.live.id)) || catalog.live?.byId.get(+R.live.id));
  if (!ch) { say('No live channel for this game'); return; }
  const go = () => { const ring = catalog.live?.items || [ch]; end({ quiet: true }); playLive(ch, ring, 'All channels'); };
  const g = gameOfR();
  if (g && shielded(g) && !isSeen(g)) confirm({ title: 'Going live may show the score', text: `${cleanCh(ch.name)} is live now. Your replay stays where you left it.`, no: 'Stay in the replay', yes: 'Go live', onYes: go });
  else go();
}
function say(text) {
  const box = $p()?.querySelector('.pv-video');
  if (!box || !text) return;
  box.querySelector('.pv-tag')?.remove();
  const t = document.createElement('div');
  t.className = 'pv-tag'; t.textContent = text;
  box.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
function options() {
  const rows = [
    { label: fill ? 'Picture: fill the screen' : 'Picture: fit', sub: 'Pinch the video to switch', icon: 'tv', run: () => { fill = !fill; draw(); } },
  ];
  if (!P.R) rows.push(P.mode === 'live' ? { label: 'Feeds', sub: 'This channel at another quality', icon: 'tv', run: copiesSheet } : { label: 'Copies', sub: copiesSub(), icon: 'film', run: copiesSheet });
  if (P.mode === 'vod' && !P.R) rows.push({ label: `Speed: ${video.playbackRate}×`, icon: 'fwd', run: () => radio('Speed', [0.75, 1, 1.25, 1.5, 2].map((x) => ({ v: x, l: `${x}×` })), video.playbackRate, (x) => { video.playbackRate = +x; }) });
  if (CAST_HERE && P.mode === 'vod' && !P.R) rows.push({ label: 'See the cast', sub: 'Who is in it, with their photos', icon: 'user', run: () => cast() });
  if (isGame() && (!P.R || P.R.sources?.[P.R.source]?.kind === 'channel')) rows.push({ label: 'Sync', sub: 'Match the score to the clock on the picture', icon: 'tipoff', run: () => { say('Getting the game clocks…'); emitEvent({ type: 'need', session: P.s, what: 'clocks', seenAt: Date.now(), played: (video?.currentTime || 0) * 1000 }); } });
  if (P.R?.gameId && P.R.sources?.[P.R.source]?.kind === 'channel') rows.push({ label: 'Not the game?', sub: 'Move this channel\'s replays by an hour', icon: 'hist', run: () => radio('The replay starts', [{ v: 1, l: 'Too early', sub: 'Start 1 hour later' }, { v: -1, l: 'Too late', sub: 'Start 1 hour earlier' }], null, (h) => { say('Moving the replay 1 hour…'); emitEvent({ type: 'not-the-game', session: P.s, source: P.R.source, hours: +h }); }) });
  if (segNow()?.show) rows.push({ label: 'Intros in this show', sub: { auto: 'Skipped by themselves', button: 'The Skip intro button', off: 'Off' }[segNow().mode] || 'Same as Account', icon: 'fwd', run: () => { const s = segNow(); radio('Intros in this show', [{ v: 'auto', l: 'Skip by themselves' }, { v: 'button', l: 'Show the Skip intro button' }, { v: '', l: 'Same as Account' }], s.show.choice || '', (v) => emitEvent({ type: 'setting', session: P.s, key: 'skipShow', show: s.show.key, value: v || null, index: P.index })); } });
  const u = P.src?.url || '';
  rows.push({ label: 'Connection', sub: `${/\.m3u8/i.test(u) ? 'HLS' : u.split('?')[0].split('.').pop().toUpperCase()} · ${resTag() || 'quality not known yet'} · ${(() => { try { return new URL(u).host; } catch { return ''; } })()}`, icon: 'globe', info: true });   // (information only: it doesn't look tappable or close the sheet)
  rows.push({ label: 'Open in VLC', sub: 'Plays it in VLC, if this iPhone has it', icon: 'ext', run: () => handOff(vlcUrl(P.src?.vlc || u), 'VLC') });
  if (P.mode === 'vod') rows.push({ label: 'Open in Infuse', icon: 'ext', run: () => handOff(infuseUrl(u), 'Infuse') });
  menu('Options', rows);
}
// Sync: the game clock that was on the picture when he asked, from ESPN's plays (the TV's Match the clock)
function clocksSheet(d, all = false) {
  if (!P || !d?.list?.length) return;
  radio('Which clock was on the picture just now?', clockRows(d, all), all ? null : String(d.list[Math.max(0, d.current || 0)]?.at), (v) => {
    if (v === 'newer') return clocksSheet(d, true);
    emitEvent({ session: P.s, ...syncEvent(d, v) });
  }, { sub: d.note || '' });
}
function subsSheet() {
  if (P.mode === 'vod' && !P.R && !P.subs) emitEvent({ type: 'need', session: P.s, what: 'subs' });
  const v = video, tt = textTracks(), at = [...(v.audioTracks || [])], cur = chosenTrack(tt);
  const rows = [];
  rows.push({ label: 'Subtitles off', icon: cur ? '' : 'tick', run: () => { subWant = { off: true }; keepPick({ source: 'off' }); syncSubs(); } });
  tt.forEach((t) => {
    const f = online.get(t);
    rows.push(f ? { label: f.lang, sub: ['Found online', f.verdict === 'unchecked' ? 'timing not checked' : ''].filter(Boolean).join(' · '), icon: t === cur ? 'tick' : '', run: () => { subWant = { file: f.id }; keepPick({ source: 'opensubtitles', id: f.id, lang: f.lang, ...(fileSub(P.subPrefs, ownRows(), f.lang) ? { over: true } : {}) }); syncSubs(); } }
      : { label: t.label || langName(t.language) || t.language || 'Subtitles', sub: t.label ? langName(t.language) || t.language || '' : '', icon: t === cur ? 'tick' : '', run: () => { subWant = { lang: t.language, label: t.label }; keepPick({ source: 'file', id: `track:${t.language}`, lang: trackLang(t.language) }); syncSubs(); } });
  });
  if (online.get(cur)) rows.push({ label: 'Early', sub: 'Subtitles 0.5 s sooner', icon: 'rew', run: () => nudge(-0.5) }, { label: 'Late', sub: 'Subtitles 0.5 s later', icon: 'fwd', run: () => nudge(0.5) });
  if (tt.length) rows.push({ label: `Subtitle size: ${SUBSIZE[subSize()].l}`, icon: 'cc', run: () => radio('Subtitle size', Object.entries(SUBSIZE).map(([k, x]) => ({ v: k, l: x.l })), subSize(), (k) => { try { localStorage.setItem(SIZEKEY, k); } catch { /* none */ } placeSubs(true); }) });
  at.forEach((t, i) => rows.push({ label: `Sound: ${t.label || langName(t.language) || t.language || `Track ${i + 1}`}`, icon: t.enabled ? 'tick' : '', run: () => at.forEach((x) => { x.enabled = x === t; }) }));
  menu('Subs & audio', rows, { sub: P.subs?.status === 'looking' ? 'Looking online for your languages…' : tt.length || at.length > 1 ? '' : 'This stream has no other tracks' });
}
const keepPick = (v) => { if (P?.subs) P.subs.pick = v; if (P?.subs?.title) emitEvent({ type: 'setting', session: P.s, key: 'subpick', title: P.subs.title, value: v }); };
// Files from OpenSubtitles (player.js `subs`: { files: [{ id, lang, text, speed, autoOffset, mine }], pick }): each becomes
// a text track of the video, so they are drawn, and shown in picture in picture, like the stream's own.
const online = new Map();   // TextTrack -> its file
const gone = new WeakSet();   // (a track can't be taken away again: the last episode's are left out)
function dropOnline() { for (const t of online.keys()) { gone.add(t); t.mode = 'disabled'; } online.clear(); if (subWant?.auto || subWant?.file) subWant = null; }
function fillCues(t, f) {
  t.mode = 'hidden';
  for (const c of [...(t.cues || [])]) t.removeCue(c);
  const at = (x) => Math.max(0, x * (f.speed || 1) + (f.autoOffset || 0) + (f.mine || 0));
  for (const c of f._cues ||= parse(f.text).cues) t.addCue(new VTTCue(at(c.s), at(c.e), c.text));
}
function onlineSubs() {
  if (!video || !P?.subs || P.R) return;
  const have = new Set([...online.values()].map((f) => f.id));
  for (const f of P.subs.files || []) {
    if (!f.text || have.has(f.id)) continue;
    const t = video.addTextTrack('subtitles', `${f.lang} · found online`, NAME_ISO1[f.lang] || '');
    online.set(t, f); fillCues(t, f);
  }
}
function nudge(d) {
  const t = chosenTrack(textTracks()), f = online.get(t);
  if (!f) return;
  f.mine = Math.max(-60, Math.min(60, (f.mine || 0) + d));
  fillCues(t, f); syncSubs();
  emitEvent({ type: 'setting', session: P.s, key: 'subtime', title: P.subs?.title, copy: P.subs?.copy, sub: f.id, value: f.mine, release: f.release });
  say(`Subtitles ${f.mine > 0 ? `${f.mine} s later` : f.mine < 0 ? `${-f.mine} s sooner` : 'on time'}`);
}
// the stream's own tracks, as hostkit.js reads them
const ownRows = () => textTracks().filter((t) => !online.has(t)).map((t) => ({ lang: t.language, title: t.label, t }));
// what is on when he hasn't picked: the app's answer for this title, else the file's own (English first), as on the TV
function autoSubs() {
  if (P?.mode !== 'vod' || P.R || !P.subPrefs || (subWant && !subWant.auto)) return;
  const own = ownRows(), wantOf = ({ t }) => ({ lang: t.language, label: t.label, auto: true }), p = P.subs?.pick;
  if (p?.source === 'off') { subWant = { off: true, auto: true }; return; }
  // the stream's own subtitles before one found online (the owner's rule: hostkit.js insteadOf)
  const mine = p?.source === 'file' ? pickedOwn(p, P.subPrefs, own) : insteadOf(p, P.subPrefs, own);
  if (mine) { subWant = wantOf(mine); return; }
  if (p?.source === 'opensubtitles' && [...online.values()].some((f) => f.id === p.id)) { subWant = { file: p.id, auto: true }; return; }
  if (!own.length) { subWant = null; return; }
  const au = [...(video.audioTracks || [])].find((t) => t.enabled), hit = ownSubtitle(P.subPrefs, own, au?.language || '');
  subWant = hit ? wantOf(hit) : { off: true, auto: true };
}

// ---------- subtitles: the app draws them over the picture ----------
// The owner's iPhone drew the stream's own subtitle track (WebKit's rendering) off the picture, down at the bottom
// right. So inline the chosen track is 'hidden' (its cues still come) and the app draws the cues itself, in the
// picture's own box (the video's content rect: object-fit contain, the black bars left out), centred, above the
// controls while they're up and inside the safe areas. Picture in picture, AirPlay and WebKit's full screen draw
// outside the page: there the track is 'showing' and iOS draws it.
let subWant = null;   // null: what the stream / WebKit shows by default; { off: true }; { lang, label } (his pick)
const SIZEKEY = 'tuner.phSubSize';
const SUBSIZE = { small: { l: 'Small', f: 0.82 }, standard: { l: 'Standard', f: 1 }, large: { l: 'Large', f: 1.22 }, larger: { l: 'Larger', f: 1.45 } };
const subSize = () => { try { const k = localStorage.getItem(SIZEKEY); return SUBSIZE[k] ? k : 'standard'; } catch { return 'standard'; } };
const textTracks = () => [...(video?.textTracks || [])].filter((t) => (t.kind === 'subtitles' || t.kind === 'captions') && !gone.has(t));
function chosenTrack(tt) {
  if (!subWant || subWant.off) return null;
  if (subWant.file) return tt.find((t) => online.get(t)?.id === subWant.file) || null;
  return tt.find((t) => t.language === subWant.lang && t.label === subWant.label) || tt.find((t) => t.language === subWant.lang) || null;
}
// where iOS draws (not the page): picture in picture, AirPlay, WebKit's own full screen
const nativeView = () => !!video && (video.webkitPresentationMode === 'picture-in-picture' || video.webkitPresentationMode === 'fullscreen' || document.pictureInPictureElement === video || !!video.webkitDisplayingFullscreen || !!video.webkitCurrentPlaybackTargetIsWireless);
let pickT = 0;   // (the pick waits, off, until the track that took its place has let go)
const pickAgain = () => { clearTimeout(pickT); pickT = setTimeout(() => { pickT = 0; syncSubs(); }, 250); };
// Now and then WebKit still sends the pick nothing (1 play in 100): with no cue 3 s in, it goes off and on again, then
// after 6, 12, 24 and 48 s more. A film whose first line comes later loses nothing by it.
function subsCame() {
  if (P.mode !== 'vod' || P.R || !P.playing || video.paused || pickT) return;
  const pick = chosenTrack(textTracks());
  if (!pick || online.has(pick) || pick.cues?.length) { P.subAsk = null; return; }
  const a = P.subAsk ||= { n: 0, at: Date.now() + 3000 };
  if (Date.now() < a.at || a.n >= 5) return;
  a.at = Date.now() + 6000 * 2 ** a.n++;
  pickAgain(); syncSubs();
}
function syncSubs() {
  if (!video) return;
  const tt = textTracks();
  autoSubs();
  // a track WebKit turned on by itself (the stream's default, the iPhone's caption setting) is adopted as the pick
  if (!subWant) { const sh = tt.find((t) => t.mode === 'showing'); if (sh) subWant = subSettings().mode === 'off' ? { off: true } : { lang: sh.language, label: sh.label, auto: true }; }
  const pick = chosenTrack(tt), nat = nativeView();
  // A film's subtitle track also comes as a second one of kind 'forced', which WebKit now and then turns on by itself.
  // Only one of a stream's tracks can be read at a time, so the pick's cues never came: that one off, and the pick on
  // again a moment later (in the same go WebKit can miss it).
  const taken = pick && !online.has(pick) ? [...(video.textTracks || [])].filter((t) => t.kind === 'forced' && t.mode !== 'disabled') : [];
  if (taken.length) { for (const t of taken) t.mode = 'disabled'; pickAgain(); }
  for (const t of tt) {
    const want = t === pick && !pickT ? (nat ? 'showing' : 'hidden') : 'disabled';
    if (t.mode !== want) t.mode = want;
    t.oncuechange = drawSubs;
  }
  drawSubs();
}
const cueText = (c) => {
  const raw = c.text != null ? String(c.text) : c.getCueAsHTML ? c.getCueAsHTML().textContent || '' : '';
  return raw.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\{\\[^}]*\}/g, '').trim();
};
function drawSubs() {
  const el = $p()?.querySelector('.pv-subs');
  if (!el) return;
  const pick = video && !nativeView() && P?.src ? chosenTrack(textTracks()) : null;
  const lines = pick ? [...(pick.activeCues || [])].map(cueText).filter(Boolean) : [];
  const html = lines.map((x) => esc(x).replace(/\n/g, '<br>')).join('<br>');
  if (!html) { if (!el.hidden) { el.hidden = true; el.innerHTML = ''; el.dataset.h = ''; } return; }
  if (el.dataset.h !== html) { el.innerHTML = `<span>${html}</span>`; el.dataset.h = html; }
  if (el.hidden) { el.hidden = false; placeSubs(true); } else placeSubs();
}
// the picture's own rect inside the video element (object-fit contain: the bars left out; fill: the whole box)
function pictureRect() {
  const W = video.clientWidth, H = video.clientHeight, vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh || !W || !H) return { x: 0, y: 0, w: W, h: H };
  const s = (fill ? Math.max : Math.min)(W / vw, H / vh), w = vw * s, h = vh * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}
function safeInsets() {
  const g = document.getElementById('ph-safe');
  if (!g) return { t: 0, r: 0, b: 0, l: 0 };
  const cs = getComputedStyle(g);
  return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
}
let placed = '';
function placeSubs(force) {
  const box = $p()?.querySelector('.pv-video'), el = box?.querySelector('.pv-subs');
  if (!el || !video || el.hidden) return;
  const br = box.getBoundingClientRect(), r = pictureRect(), s = safeInsets();
  const vr = video.getBoundingClientRect(), ox = vr.left - br.left, oy = vr.top - br.top;
  // the part of the picture that is on screen: inside the box, the window and its safe areas (notch, home indicator)
  const l = Math.max(ox + r.x, 0, s.l - br.left), t = Math.max(oy + r.y, 0, s.t - br.top);
  const rr = Math.min(ox + r.x + r.w, br.width, innerWidth - s.r - br.left), b = Math.min(oy + r.y + r.h, br.height, innerHeight - s.b - br.top);
  const w = Math.max(0, rr - l), h = Math.max(0, b - t);
  // the controls while they're up: the subtitles sit just above them
  let lift = 0;
  const ov = box.querySelector('.ov');
  if (ov && !ov.classList.contains('away')) {
    for (const c of ov.querySelectorAll('.lbar, .pv-corner, .pv-chip')) {
      const cr = c.getBoundingClientRect();
      if (cr.height && c.textContent.trim()) lift = Math.max(lift, b - (cr.top - br.top));
    }
  }
  const fs = Math.round(Math.max(14, Math.min(30, h * 0.052)) * SUBSIZE[subSize()].f);
  const pad = Math.round(Math.max(h * 0.06, lift + 6, 6));
  const key = [l, t, w, h, fs, pad].map(Math.round).join();
  if (key === placed && !force) return;
  placed = key;
  Object.assign(el.style, { left: `${l}px`, top: `${t}px`, width: `${w}px`, height: `${h}px`, fontSize: `${fs}px`, paddingBottom: `${Math.min(pad, Math.max(0, h - fs * 2.6))}px` });
}

// ---------- other copies while watching (the TV's Copies / Options > Quality; addons/PORT-NATIVE.md 2 to 4) ----------
// A film or an episode: the copies the play started with (entry.copies, identities in rank order; the link is asked for
// with need: copy) or the provider's versions (the versions command; picking one is a version event). Live: the
// channel's other feeds (the same name at another quality). Picking one switches here, from the same place.
let pending = null;   // { id, t, say, at }: a copy the TV plays as a new play (a version, a feed): its time and its note
const copyName = (c) => (c.label && c.label !== 'Copy' ? c.label : c.provider || !c.source || c.source === 'provider' ? 'Your provider' : c.source);
const srcName = (c) => (c.provider || !c.source || c.source === 'provider' ? 'Your provider' : c.source);
const hereC = (c) => playsHere({ url: c.url || '', mime: c.mime || '', filename: c.filename || '' });
function chainOf(e) {
  if (!e) return [];
  if (!e._chain) {
    const first = { key: e.copyKey || e.id, source: e.source || 'provider', provider: !e.source || e.source === 'provider', label: e.label || '', mime: e.mime || '', url: e.url };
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
const vodTime = () => Math.max(0, here() - 5);   // (a few seconds back: the cuts differ)
function copiesSheet() {
  if (!P) return;
  if (P.mode === 'live') return feedsSheet();
  const e = P.entries[P.index], ch = chainOf(e);
  if (ch.length > 1) {
    const now = playingKey(e);
    return menu('Copies', ch.map((c, i) => ({
      label: copyName(c),
      sub: [srcName(c) !== copyName(c) ? srcName(c) : '', i === 0 ? 'Best' : '', c.key === now ? 'playing' : hereC(c) ? 'plays here' : 'MKV · Infuse or VLC', c.facts || '', c.clip ? 'still downloading' : c.failed ? 'didn\'t play' : ''].filter(Boolean).join(' · '),
      icon: c.key === now ? 'tick' : hereC(c) ? 'film' : 'ext', run: () => switchCopy(c),
    })), { sub: 'Switching keeps your place' });
  }
  const v = P.versions;
  if (!v) { askVersions(); return; }
  const list = v.list || [];
  if (list.length < 2) return menu('Copies', [{ label: 'This is the only copy', sub: 'Your provider has one copy of this', icon: 'film' }]);
  menu('Copies', list.map((x) => ({
    label: x.line1 || x.name, sub: [x.line1 && x.name !== x.line1 ? x.name : x.label, x.line2 || (x.id === v.id ? 'playing' : '')].filter(Boolean).join(' · '),
    icon: x.id === v.id ? 'tick' : 'film', run: () => { if (x.id !== v.id) pickVersion(x); },
  })), { sub: 'Switching keeps your place' });
}
function askVersions() {
  P.openCopies = true;
  emitEvent({ type: 'need', session: P.s, what: 'versions' });
  const me = P;
  setTimeout(() => { if (P === me && P.openCopies) { P.openCopies = false; say('No other copies came'); } }, 6000);
}
function feedsSheet() {
  const v = P.versions, c = chNow();
  if (!v || v.id !== String(c.id)) { askVersions(); return; }
  const list = v.list || [];
  if (list.length < 2) return menu('Feeds', [{ label: 'This channel has one feed', sub: 'No other channel in your list has its name', icon: 'tv' }]);
  menu('Feeds', list.map((x) => ({
    label: x.name, sub: [x.label, x.id === v.id ? 'playing' : ''].filter(Boolean).join(' · '), icon: x.id === v.id ? 'tick' : 'tv',
    run: () => {
      if (x.id === v.id) return;
      const i = P.ring.findIndex((r) => r.id === x.id);
      if (i >= 0) { tune(i); say(`Switching to ${cleanCh(x.name)}`); return; }
      pending = { t: 0, say: `Switching to ${cleanCh(x.name)}`, at: Date.now() };
      emitEvent({ type: 'pick', session: P.s, id: x.id, from: 'version' });
    },
  })), { sub: 'The same channel at another quality' });
}
function pickVersion(x, next) {
  const t = vodTime(), d = video?.duration || 0;
  pending = { id: x.id, t, say: `Switching to ${x.line1 || x.name}`, at: Date.now() };
  say(`${pending.say}…`);
  emitEvent({ type: 'version', session: P.s, id: x.id, index: P.index, t, d: isFinite(d) ? d : 0, ...(next ? { next: true } : {}) });
}
function switchCopy(c, t = P.clip ? +P.entries[P.index].startAt || 0 : vodTime(), auto = false) {
  const e = P.entries[P.index];
  if (c.key === playingKey(e) && !P.clip) { say('This copy is playing'); return; }
  const w = { key: c.key, t, label: copyName(c), index: P.index, auto };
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
// the link for a copy asked for (need: copy): it plays here, from where he was; an MKV goes to Infuse or VLC
function gotCopy(x) {
  const w = P.switching;
  if (!w || !x || x.key !== w.key) return;
  P.switching = null;
  const e = P.entries[w.index], ch = chainOf(e), c = ch.find((y) => y.key === x.key);
  if (x.error || !x.entry?.url) { if (c) c.failed = true; copyGone(w, 'That copy has gone · try another'); return; }
  const u = x.entry.url;
  if (!playsHere({ url: u, mime: x.entry.mime, filename: x.entry.filename })) {
    if (w.auto) { if (c) c.failed = true; return copyGone(w, 'That copy is an MKV · try another'); }
    menu(`${w.label}: an MKV copy`, [
      { label: 'Open in Infuse', icon: 'ext', run: () => handOff(infuseUrl(u), 'Infuse') },
      { label: 'Open in VLC', icon: 'ext', run: () => handOff(vlcUrl(u), 'VLC') },
    ], { sub: 'This iPhone can\'t play MKV. Subtitles don\'t go with it.' });
    return;
  }
  if (c) c.clip = false;
  P.entries[w.index] = { ...x.entry, title: x.entry.title || e.title, sub: x.entry.sub || e.sub, copies: e.copies, startAt: w.t, _chain: ch, _playing: x.key };
  if (w.index !== P.index) return;
  failedOnce = false;
  load();
  say(`Switching to ${w.label}`);
}
// the copy playing failed: the TV marks it (band e) and the next one is offered
function copyFailed() {
  if (P.mode !== 'vod' || P.R) return;
  const e = P.entries[P.index], ch = chainOf(e);
  if (ch.length > 1) {
    const k = playingKey(e), c = ch.find((y) => y.key === k);
    if (c && !c.failed) { c.failed = true; emitEvent({ type: 'copy-failed', session: P.s, key: k }); }
  } else emitEvent({ type: 'failed', session: P.s, index: P.index });   // (player.js answers with the versions and the next one)
}
function nextCopy() {
  if (!P || P.mode !== 'vod' || P.R) return null;
  const e = P.entries[P.index], ch = chainOf(e);
  if (ch.length > 1) {
    const k = playingKey(e), c = readyCopy(e) || ch.find((y) => y.key !== k && !y.failed && !y.clip && hereC(y));
    return c ? { line: [c.notReady ? 'Download' : '', copyName(c), srcName(c) !== copyName(c) ? srcName(c) : ''].filter(Boolean).join(' · '), go: () => switchCopy(c) } : null;
  }
  const nx = P.versions?.next;
  return nx ? { line: nx.line || 'Another copy', go: () => pickVersion({ id: nx.id, name: nx.line }, true) } : null;
}
// the game panel as a sheet (quarters, plays, the box) from the game data the TV sends (shield applied there)
function gameSheet() {
  const g = P.game || null;
  const R = P.R, gg = R?.gameId ? gameById(R.gameId) : null;
  if (R && gg) {
    const v = replayView();
    const hid = v.hiddenNow;
    const ch = chaptersOf(gg.id).list.filter((c) => c.key !== 'tip');
    return menu(`${gg.away.name} at ${gg.home.name}`, [
      ...((R.chapters || []).filter((c) => c.at <= v.livePt).map((c) => ({ label: c.key === 'tip' ? 'Tip-off' : c.label, sub: v.cur === c ? 'You are here' : '', icon: 'chevR', run: () => { video.currentTime = Math.max(0, c.at / 1000 - (c.key === 'tip' ? 0 : 10)); } }))),
      hid ? { label: 'The score stays hidden', sub: 'It shows once the replay reaches the end, or you reveal it on the game page', icon: 'eyeOff' } : null,
    ], { sub: ch.length ? 'Jump to a chapter' : 'The chapters come as ESPN sends the plays' });
  }
  if (!g) return say('No game data yet');
  const rows = (g.plays || []).slice(0, 25).map((p) => ({ label: `${p.clock} · ${p.text}`, sub: p.score || '' }));
  menu(g.title, rows.length ? rows : [{ label: g.hidden ? 'Plays are hidden by the spoiler shield' : 'No plays yet', icon: 'eyeOff' }], { sub: g.hidden ? 'Score hidden' : `${g.score ? `${g.score[0]}–${g.score[1]} · ` : ''}${g.clock || ''}` });
}

// ---------- gestures (one job each, SPEC 3.7) ----------
function gestures(box) {
  let t0 = null, pinch = null;
  box.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) { pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); t0 = null; return; }
    if (e.target.closest('[data-act], .pv-track')) { t0 = null; return; }
    t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (pinch && e.touches.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (Math.abs(d - pinch) > 40) { fill = d > pinch; pinch = null; draw(); }
    }
  }, { passive: true });
  box.addEventListener('touchend', (e) => {
    pinch = null;
    if (!t0) return;
    const c = e.changedTouches[0], dx = c.clientX - t0.x, dy = c.clientY - t0.y, dt = Date.now() - t0.t;
    const start = t0; t0 = null;
    const w = box.clientWidth, h = box.clientHeight;
    if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx) * 1.5 && dt < 700) {
      if (!isLand() && dy > 0) { end({}); return; }   // portrait: swipe down dismisses
      if (isLand() && P?.mode === 'live' && start.x > w / 3 && start.x < (2 * w) / 3) { tune(P.index + (dy < 0 ? 1 : -1)); return; }   // landscape, the middle third: zap
      return;
    }
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) return;
    e.preventDefault();
    const now = Date.now();
    const third = start.x < w / 3 ? 'l' : start.x > (2 * w) / 3 ? 'r' : 'm';
    if (now - lastTap < 300 && third !== 'm' && P?.mode === 'vod') { clearTimeout(tapT); lastTap = 0; seekBy(third === 'l' ? -step() : step()); if (isLand()) hintSeen(); return; }
    lastTap = now;
    clearTimeout(tapT);
    tapT = setTimeout(() => {
      const ov = $p()?.querySelector('.ov');
      if (ov?.classList.contains('away')) showOverlay();
      else if (video) { if (P?.dropped) load(); else if (video.paused) video.play().catch(() => {}); else video.pause(); draw(); showOverlay(); }
    }, 260);
    void h;
  });
  // dragging the track scrubs (the bubble shows the time)
  const root = $p();
  root.addEventListener('touchstart', (e) => {
    const tr = e.target.closest('.pv-track[data-seek="1"]');
    if (!tr || !P) return;
    dragging = { tr }; tr.classList.add('drag'); scrub(e.touches[0].clientX); clearTimeout(hideT);
  }, { passive: true });
  root.addEventListener('touchmove', (e) => { if (dragging) { scrub(e.touches[0].clientX); e.preventDefault(); } }, { passive: false });
  root.addEventListener('touchend', () => {
    if (!dragging) return;
    const to = dragging.to; dragging.tr.classList.remove('drag'); dragging.tr.querySelector('.bub')?.remove(); dragging = null;
    if (to != null && video) video.currentTime = to;
    showOverlay();
  });
  // a desktop browser (tests): mouse down on the track
  root.addEventListener('mousedown', (e) => { const tr = e.target.closest('.pv-track[data-seek="1"]'); if (!tr || !P || !video) return; const r = tr.getBoundingClientRect(); const f = (e.clientX - r.left) / r.width; seekFrac(f); });
}
function seekFrac(f) {
  f = Math.max(0, Math.min(1, f));
  if (P.R) { const v = replayView(); let ms = f * v.win; if (v.live) ms = Math.min(ms, v.livePt - 5000); video.currentTime = ms / 1000; }
  else if (isFinite(video.duration)) video.currentTime = f * video.duration;
  drawTrack();
}
function scrub(x) {
  const tr = dragging.tr, r = tr.getBoundingClientRect();
  let f = Math.max(0, Math.min(1, (x - r.left) / r.width));
  let sec;
  if (P.R) { const v = replayView(); let ms = f * v.win; if (v.live) ms = Math.min(ms, v.livePt - 5000); f = ms / v.win; sec = ms / 1000; }
  else sec = isFinite(video.duration) ? f * video.duration : 0;
  dragging.to = sec;
  tr.style.setProperty('--p', pct(f));
  let b = tr.querySelector('.bub');
  if (!b) { b = document.createElement('div'); b.className = 'bub'; tr.appendChild(b); }
  b.style.left = pct(f);
  b.textContent = fmtTime(sec);
}
// only the video's own overlay hides (portrait): after 4 s without a touch, never while paused; landscape: everything
function showOverlay() {
  const ov = $p()?.querySelector('.ov');
  if (!ov) return;
  ov.classList.remove('away');
  placeSubs();
  clearTimeout(hideT);
  hideT = setTimeout(() => { if (video && !video.paused && !dragging && P && !P.err) { ov.classList.add('away'); placeSubs(); } }, 4000);
}

// ---------- the lock screen (Now Playing): the masked name only (SPEC 0.9) ----------
function mediaSession() {
  if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
  const tb = titleBlock();
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: tb.name || 'Rapt', artist: P.mode === 'live' ? chNow().name : 'Rapt', artwork: [{ src: 'tv/brand/assets/mark-artwork-512.png', sizes: '512x512', type: 'image/png' }] });
    navigator.mediaSession.setActionHandler?.('seekbackward', P.mode === 'vod' ? () => seekBy(-step()) : null);
    navigator.mediaSession.setActionHandler?.('seekforward', P.mode === 'vod' ? () => seekBy(step()) : null);
  } catch { /* older WebKit */ }
}
on('nba', () => { if (P?.R) { drawCorner(); } });
if (window.TUNER_TEST) window.__phonePlayer = { state: () => (P ? { mode: P.mode, replay: !!P.R, url: P.src?.url ? P.src.url.replace(/\/\/[^/]+/, '//host') : '', playing: !!P.playing, err: P.err ? String(P.err.text || P.err) : '', t: video?.currentTime || 0, h: video?.videoHeight || 0, copy: P.mode === 'vod' ? playingKey(P.entries[P.index]) : '', copies: P.mode === 'vod' ? chainOf(P.entries[P.index]).length : 0, versions: P.versions?.list?.length || 0, subs: $p()?.querySelector('.pv-subs')?.hidden === false ? $p().querySelector('.pv-subs').textContent : '' } : null), close: () => end({}), act, copies: () => copiesSheet(), subs: () => subsSheet(), sync: () => syncSubs() };
void keyOf; void gameHidden; void replayState; void S;
