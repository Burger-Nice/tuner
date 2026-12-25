// One title's copies from every source (design/ui-v1/addons/SPEC.md 5; design/ui-v1/copies/RANKING.md): the IMDb match,
// asking the stream add-ons (progressive), the provider's versions and the add-on copies in one ranked list, the
// Version pill's words, the pill-row slot's "Still asking …", the Copies menu, the one wait before Play, playing an
// add-on copy (its entry for the native player: design/ui-v1/addons/PORT-NATIVE.md), series episodes from both sources.
// detail.js owns the page; this owns the copies. The provider's copies are always ranked here, with what their quality
// checks found (subtitles SPEC 4.3, 5.4); with no stream add-on enabled (addons false) nothing is asked and no add-on
// episode joins a series.
import { S, store, scoped, emit, on, settings, progressOf, inProgress } from './state.js';
import { esc, ic, dot } from './util.js';
import { prefLangs, ensure } from './catalog.js';
import * as AD from './addons.js';
import * as DL from './downloads.js';
import { matchTitle, pickMatch, anyStreamAddon } from './imdb.js';
import { rank, waitPlan, providerCopy, copyLine, copyFacts, sizeText, originalLang, pinNote, episodeNotReady, cutLabel } from './copies.js';
import { checkFor, checkedFor } from './subs.js';
import { soundOfCopy, uncheckedWords, lenWords } from './quality.js';
import { native } from './native.js';
import { playerArt } from './art.js';
import { episodeAfter, providerRun, sameEp } from './nextep.js';
import { ctx as playing, playVod, playerCommand, takeOver } from './player.js';
import { openOverlay, toast, scrollList } from './ui.js';
import { SPIN, PUZZLE, fieldKeys } from './ui.js';
import { focus } from './focus.js';

// The pill-row slot's third text (RANKING.md / subtitles SPEC 4.2): the subtitles work sets slotHooks.subtitles =
// (title, info) => html | ''. 1 the time left and 2 "Still asking …" come first.
export const slotHooks = { subtitles: null };
// A copy that failed this session (band e), by copy key; the ones that only download are downloads.js's
const failed = new Map();   // key -> 'failed'
const VKEY = () => scoped('ver');
const pins = () => store.get(VKEY(), {});
const pinOf = (t) => pins()[t.key];
function setPin(t, id) { const m = pins(); if (id) m[t.key] = id; else delete m[t.key]; store.set(VKEY(), m); }

const TICK = '<span class="ad-tk"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
const KIND_SHORT = { bluray: 'Blu-ray', web: 'web', tv: 'TV', dvd: 'DVD', cinema: 'cinema' };

// ---------- one title ----------
// t: a provider title (versions) or an add-on title (t.addon); info: the provider's details (tmdb, imdb)
export function titleCopies(t, onChange) {
  const tc = {
    t, active: t.kind !== 'live', addons: (anyStreamAddon() || !!t.addon) && t.kind !== 'live', match: null, meta: null, q: null, eps: null,
    vids: [], wait: null, dead: false, epQ: new Map(), pm: new Map(),
  };
  const changed = () => { if (!tc.dead) onChange?.(tc); };
  const unq = [];
  tc.destroy = () => { tc.dead = true; unq.forEach((f) => f()); clearInterval(tc.wait?.timer); tc.wait = null; };
  // ---- the match, then asking ----
  tc.start = async (info = {}) => {
    if (!tc.active) return;
    tc.match = await matchTitle(t, info).catch(() => ({ level: 'unsure', id: '' }));
    if (tc.dead) return;
    tc.meta = tc.match.meta || (tc.match.id ? await AD.meta(t.kind === 'series' ? 'series' : 'movie', tc.match.id) : null);
    if (tc.dead) return;
    tc.vids = tc.match.id && tc.match.level !== 'unsure' ? tc.meta?.videos || [] : [];
    if (tc.addons && t.kind === 'movie' && tc.match.id && tc.match.level !== 'unsure') ask();
    if (tc.addons && t.kind === 'series' && tc.match.id && tc.match.level !== 'unsure') tc.eps = tc.vids;
    changed();
  };
  // the match changed under the page (a check's length made a Likely one Sure or dropped it, his pick): the same id
  // keeps what was asked; another id starts again
  tc.rematch = async (info = {}) => {
    if (!tc.active) return;
    const m = await matchTitle(t, info).catch(() => null);
    if (tc.dead || !m) return;
    if (m.id === tc.match?.id) { tc.match = { ...tc.match, ...m, meta: m.meta || tc.match.meta }; if (tc.q) tc.q.match = m.level; changed(); return; }
    tc.q = null; tc.eps = null;
    await tc.start(info);
  };
  const ask = () => {
    AD.forgetDownloads('movie', tc.match.id);
    tc.q = AD.askStreams('movie', tc.match.id, { match: tc.match.level, origin: originalLang(tc.meta?.country) });
    unq.push(tc.q.on(changed));
  };
  tc.lookAgain = () => { if (!tc.match?.id) return; AD.forgetStreams('movie', tc.match.id); ask(); changed(); };
  // ---- the copies, ranked ----
  const provCopies = (vs) => vs.map((v) => { const c = providerCopy(v, { pinned: pinOf(t) === v.id, checked: checkedFor(v) }); c.failed = failed.get(c.key) === 'failed'; return c; });
  const addonCopies = (q) => AD.copiesOf(q).map((c) => Object.assign(c, { pinned: pinOf(t) === c.key, failed: failed.get(c.key) === 'failed', notReady: DL.downloads(c), match: tc.match?.level || 'likely' }));
  // (pm: "plays on this TV" for the checked provider copies, subs.js playable(), filled by the page)
  const playsNow = (c) => { const x = c.source === 'provider' ? tc.pm.get(c.id) : null; return x ? x.video && x.audio : undefined; };
  tc.rankCtx = () => ({ langs: prefLangs(), runtime: (tc.meta?.runtime || 0) * 60, playsNow });
  tc.copies = () => rank([...provCopies(t.versions || []), ...addonCopies(tc.q)], tc.rankCtx());
  tc.best = () => tc.copies()[0] || null;
  // Nothing plays yet, every add-on has answered, and the best there is only starts a download: that copy, else null.
  // row: an episode's
  tc.onlyDownload = (row) => { const c = (row ? tc.episodeCopies(row) : tc.copies())[0]; return c?.notReady && !(row ? tc.episodeAsking(row) : tc.asking()).length ? c : null; };
  // it was started before (the Downloading list): the button checks on it
  tc.downloading = (row) => DL.isWaiting(row ? row.vid?.id : tc.match?.id);
  tc.asking = () => AD.stillAsking(tc.q);
  tc.answered = () => !!tc.q && !tc.asking().length;
  // ---- words ----
  // (an Unsure match shows it too: its Copies menu asks "Which film is this?")
  tc.unsure = () => tc.match?.level === 'unsure' && !tc.match.none && (tc.match.cands || []).length > 0;
  // (a lone copy's pill, shown while the add-ons were asked, stays once shown: the row doesn't shift under the remote and
  // focus isn't thrown back to Play when the asking ends)
  tc.pillShows = (n = tc.copies().length) => {
    const on = !!tc.active && (n >= 2 || (n === 1 && (tc.pillKept || (tc.addons && (tc.asking().length > 0 || tc.unsure())))));
    if (on) tc.pillKept = true;
    return on;
  };
  // "[tick] 4K HDR10 · best of 4" (checked) or the name's claim; the source follows the quality only when add-on copies
  // are in the list (subtitles SPEC 15)
  tc.pillHtml = (best = tc.best(), n = tc.copies().length, suffix = '', list = null) => {
    if (!best) return '';
    if (n > 1 && !best.notReady) n -= (list || tc.copies()).filter((c) => c.notReady).length;   // ("best of" counts what plays)
    const k = best.checked, res = (k && k.res) || best.claim.res || '';
    const range = k ? (k.dv ? 'Dolby Vision' : k.hdr === 'HDR10' ? 'HDR10' : k.hdr ? 'HDR' : '') : '';
    const word = [res, range, KIND_SHORT[best.claim.kind] && best.source !== 'provider' ? KIND_SHORT[best.claim.kind] : ''].filter(Boolean).join(' ');
    const mixed = best.source !== 'provider' || (list || tc.copies()).some((c) => c.source !== 'provider') || (tc.addons && !!tc.q);
    const tail = best.notReady ? ' · download' : best.pinned ? ' · your pick' : n > 1 ? ` · best of ${n}` : tc.unsure() && !suffix ? ' · which film is it?' : '';
    const head = mixed ? `${word ? `${esc(word)} · ` : ''}${esc(srcName(best))}` : esc(word || 'Copies');
    return `${ic('film')}${k ? TICK : ''}<span>${head}</span><span class="ad-of">${esc(tail)}</span>${suffix ? `<span class="ad-of ad-ep">${esc(suffix)}</span>` : ''}${ic('chevD')}`;
  };
  tc.slot = () => { const a = tc.asking(); return a.length ? `${SPIN}Still asking ${esc(listNames(a))}` : ''; };
  tc.matchNote = () => (tc.match?.level === 'unsure' && !tc.match.none && tc.match.cands?.length > 1 ? `${tc.match.cands.length} films are called ${esc(t.name)} · which one? (in Copies)` : '');
  // the meta line's tags: the default copy's, each with a tick once checked (4K / HDR10 / 5.1), dashed while only its
  // name says so (subtitles SPEC 4.1; add-ons M4). The language tag stays as it was.
  tc.tags = (best = tc.best()) => tagsHtml(best);
  // 5.9: nothing to play, in one line naming each add-on and why
  tc.nothing = () => {
    if (!tc.q || tc.asking().length || tc.copies().length) return '';
    const order = (r) => (r.dropped.torrent ? 0 : r.state === 'timeout' || r.state === 'failed' || r.state === 'down' ? 1 : 2);
    const bits = [...tc.q.results.values()].sort((a, b) => order(a) - order(b)).map((r) => r.dropped.torrent ? `${AD.label(r.a)} has it only as a torrent, which Rapt doesn't play.` : r.state === 'timeout' || r.state === 'failed' || r.state === 'down' ? `${AD.label(r.a)} isn't answering.` : r.ext.length || r.info.length ? '' : `${AD.label(r.a)} found nothing.`).filter(Boolean);
    if (!tc.q.results.size) return 'No copy to play. None of your add-ons gives copies of films: add one in Account > Add-ons.';
    return `No copy to play. ${bits.join(' ')}`.trim();
  };
  tc.others = () => (tc.q ? [...tc.q.results.values()].flatMap((r) => r.ext) : []);
  tc.trailers = () => [...(tc.meta?.trailers || []), ...(tc.q ? [...tc.q.results.values()].flatMap((r) => r.trailers) : [])].filter((x, i, l) => l.findIndex((y) => y.ytId === x.ytId) === i);
  tc.infoLines = () => (tc.q ? [...tc.q.results.values()].flatMap((r) => r.info.map((x) => `${x.from}: ${x.text}`)) : []);
  // stremio:///detail links: More like this (at most 10, the title itself and duplicates dropped; SPEC 5.6)
  tc.details = () => { const own = tc.match?.id; const seen = new Set(); return (tc.q ? [...tc.q.results.values()].flatMap((r) => r.details) : []).filter((d) => d.id !== own && !seen.has(d.id) && seen.add(d.id)).slice(0, 10); };
  // ---- picking (the Copies menu) ----
  tc.pick = (key) => {
    if (!key) { setPin(t, null); changed(); return; }
    const c = tc.copies().find((x) => x.key === key);
    if (!c) return;
    setPin(t, c.source === 'provider' ? c.id : c.key);
    // picking a Likely add-on copy makes the match Sure for this title (SPEC 5.2)
    if (c.source !== 'provider' && tc.match?.level === 'likely') { pickMatch(t, tc.match.id); tc.match = { ...tc.match, level: 'sure' }; if (tc.q) tc.q.match = 'sure'; }
    changed();
  };
  // ---- the one wait, then play (RANKING.md 3) ----
  tc.waiting = () => tc.wait;
  tc.play = (opts = {}) => {
    const best = tc.best();
    if (!best) return false;
    if (opts.now || !tc.active) return playCopy(t, best, tc, opts);
    const plan = waitPlan({ best, asking: tc.asking() });
    if (!plan.wait) return playCopy(t, best, tc, opts);
    const until = Date.now() + plan.budgetMs;
    tc.wait = { until, opts, left: () => Math.max(0, Math.ceil((until - Date.now()) / 1000)) };
    tc.wait.timer = setInterval(() => {
      if (tc.dead) return;
      const b = tc.best(), top4k = b && !b.notReady && ((b.checked && b.checked.res) || b.claim.res) === '4K' && (b.lang || '') === 'English';
      if (Date.now() >= until || !tc.asking().length || top4k) { tc.stopWait(); playCopy(t, tc.best(), tc, opts); }
      else if (!tc.dead) onChange?.(tc, 'tick');   // (only the button's countdown changes)
    }, 250);
    changed();
    return true;
  };
  // (one copy of the list, as Play would play it: with the others to hand over to)
  tc.playThis = (c, opts = {}) => playCopy(t, c, tc, opts);
  tc.stopWait = () => { if (!tc.wait) return false; clearInterval(tc.wait.timer); tc.wait = null; changed(); return true; };
  // ---- series: episodes from both sources (SPEC 5.8) ----
  // rows: [{ season, ep, name, prov (provider episode) | null, vid (Cinemeta video) | null, soon (date) }]
  tc.episodes = (seasons) => mergeEpisodes(seasons || [], tc.eps || [], tc.match);
  tc.askEpisode = (row) => {
    if (!tc.addons || !row?.vid) return null;
    const k = row.vid.id;
    if (!tc.epQ.has(k)) { AD.forgetDownloads('series', k); const q = AD.askStreams('series', k, { match: tc.match?.level || 'likely', origin: originalLang(tc.meta?.country) }); unq.push(q.on(changed)); tc.epQ.set(k, q); }
    return tc.epQ.get(k);
  };
  tc.episodeCopies = (row) => {
    const q = row?.vid ? tc.epQ.get(row.vid.id) : null;
    const prov = row?.prov ? [providerCopy(row.prov)] : [];
    const lenSec = row?.prov ? durSec(row.prov.duration) : 0;
    const ad = AD.copiesOf(q).map((c) => Object.assign(c, { match: tc.match?.level === 'sure' ? 'sure' : 'likely', failed: failed.get(c.key) === 'failed', notReady: DL.downloads(c), providerLenSec: lenSec }));
    return rank([...prov, ...ad], { langs: prefLangs() });
  };
  tc.episodeAsking = (row) => AD.stillAsking(row?.vid ? tc.epQ.get(row.vid.id) : null);
  // (an ask that found nothing is asked again: Up next's retries, SPEC 8.4)
  tc.forgetEpisode = (row) => { if (!row?.vid) return; tc.epQ.delete(row.vid.id); AD.forgetStreams('series', row.vid.id); };
  // rows: all the series' rows (what comes next is found in them, by season and number)
  tc.playEpisode = (row, rows, opts = {}) => {
    const c = tc.episodeCopies(row)[0];
    return c ? playCopy(t, c, tc, { ...opts, row, rows, episode: true }) !== false : false;
  };
  return tc;
}
// (also for a series' episode: the copy Play plays)
export function tagsHtml(best) {
  if (!best) return '';
  const k = best.checked, cls = k ? 'ad-ok' : 'ad-name', tk = k ? TICK : '';
  const res = (k && k.res) || best.claim.res, range = k ? (k.dv ? 'Dolby Vision' : k.hdr === 'HDR10' || k.hdr === 'HDR10+' ? 'HDR10' : k.hdr ? 'HDR' : '') : best.claim.dv && !(best.claim.kind === 'bluray' || best.claim.remux) ? 'Dolby Vision' : best.claim.dv || best.claim.hdr ? 'HDR10' : '';
  const snd = k ? (k.ch >= 8 ? '7.1' : k.ch >= 6 ? '5.1' : '') : '';
  const lang = (k && k.lang) || best.lang;
  const one = (x) => (x ? `<span class="tag ${cls}">${tk}${esc(x)}</span>` : '');
  return [one(res), one(range), one(snd), lang ? `<span class="tag">${esc(LANG2[lang] || lang.slice(0, 2).toUpperCase())}</span>` : ''].join('');
}
const LANG2 = { English: 'EN', French: 'FR', German: 'DE', Spanish: 'ES', Italian: 'IT', Icelandic: 'IS', Multi: 'MULTI', Portuguese: 'PT', Dutch: 'NL', Swedish: 'SV', Norwegian: 'NO', Danish: 'DA', Polish: 'PL' };
const srcName = (c) => (c.source === 'provider' ? 'Your provider' : c.source);
const listNames = (a) => (a.length <= 2 ? a.join(' and ') : `${a.slice(0, 2).join(', ')} and ${a.length - 2} more`);
export const durSec = (d) => { const m = String(d || '').match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/); return m ? (m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2]) : /^\d+$/.test(String(d)) ? +d : 0; };

// ---------- series: one row per episode, from the provider and Cinemeta (SPEC 5.8, S5) ----------
const norm = (s) => window.Titles.norm(String(s || '').replace(/^.*?\bS\d+\s*E\d+\b\s*[-:–.]?\s*/i, '').replace(/^(episode|ep\.?)\s*\d+\s*[-:–.]?\s*/i, ''));
function mergeEpisodes(seasons, vids, match) {
  const rows = [];
  const byKey = new Map();
  for (const s of seasons) for (const e of s.eps) { const r = { season: String(s.n), ep: +e.ep, name: e.name, prov: e, vid: null }; rows.push(r); byKey.set(`${+s.n}:${+e.ep}`, r); }
  if (!match?.id || match.level === 'unsure') return rows;
  for (const v of vids) {
    const r = byKey.get(`${v.season}:${v.episode}`);
    // one row only when the season and number agree and the names match (Cinemeta has no episode lengths); else apart
    if (r && !r.vid && (norm(r.prov.name) === norm(v.name) || !norm(r.prov.name) || !norm(v.name))) { r.vid = v; continue; }
    const soon = v.released && Date.parse(v.released) > Date.now() ? v.released : '';
    rows.push({ season: String(v.season), ep: v.episode, name: v.name, prov: null, vid: v, soon, addonOnly: true });
  }
  return rows;
}

// An add-on episode's series (its IMDb id): saved with it, else the episode's own id says it ("tt0472954:1:2")
function seriesImdb(it) { const own = String(it?.imdbSeries || ''); if (/^tt\d+$/.test(own)) return own; const m = /^(tt\d+):\d+:\d+$/.exec(String(it?.id || '')); return m ? m[1] : own; }
// A series' episodes from its Cinemeta entry alone, in order (Specials last): for a play that didn't start on its page.
async function seriesRows(imdb) {
  const m = await AD.meta('series', imdb);
  const rows = mergeEpisodes([], m?.videos || [], { id: imdb, level: 'sure' });
  return rows.sort((a, b) => (+a.season === 0) - (+b.season === 0) || +a.season - +b.season || +a.ep - +b.ep);
}

// ---------- playing an add-on copy (design/ui-v1/addons/PORT-NATIVE.md) ----------
// The item the player and progress see: the title's IMDb key (progress by title, SPEC 8.3) and the copy's identity;
// its link and headers are non-enumerable, so saving it (Continue watching) never writes them.
export function addonItem(t, c, tc, row) {
  const ep = !!row;
  const id = ep ? row.vid.id : tc.match?.id || t.id;
  const it = {
    kind: ep ? 'episode' : 'movie', id, name: ep ? row.name || `Episode ${row.ep}` : t.name, _title: t.name, poster: t.poster || tc.meta?.poster || '', year: t.year || '',
    ...(ep ? { season: row.season, ep: row.ep, seriesId: t.id, seriesName: t.name, imdbSeries: tc.match?.id } : {}),
    copy: { source: c.source, addonKey: c.addonKey, key: c.key, binge: c.binge, filename: c.filename, size: c.size, title: t.name, kind: t.kind, tkey: t.key, tid: t.id, runtime: ep ? (c.providerLenSec || 0) : (tc.meta?.runtime || 0) * 60 },
  };
  const runtime = ep ? (c.providerLenSec || 0) : (tc.meta?.runtime || 0) * 60;
  const entry = { headers: c.headers || null, mime: mimeOf(c), source: c.source, sourceKind: 'addon', key: id, binge: c.binge || '', runtime, copyKey: c.key, label: copyLine(c), art: artOf(t, tc, row), ...(c.notReady ? { download: true } : {}) };
  Object.defineProperty(it, 'url', { value: c.url, enumerable: false });
  Object.defineProperty(it, '_entry', { value: entry, enumerable: false });
  return it;
}
// the player's title block: the title's logo (when it reads on the art) and one line of the story (player-v2 SPEC 3)
function artOf(t, tc, row) {
  const v = row?.vid || row || {};
  const story = row ? v.overview || v.description || row.overview || '' : t?.overview || tc?.meta?.description || '';
  return playerArt(t?.logo || tc?.meta?.logo || '', t?.background || tc?.meta?.background || '', story);
}
const mimeOf = (c) => { const m = String(c.filename || c.url || '').toLowerCase().split('?')[0].match(/\.(mkv|mp4|m4v|ts|m3u8|webm|avi|mov)$/); return m ? { mkv: 'video/x-matroska', mp4: 'video/mp4', m4v: 'video/mp4', ts: 'video/mp2t', m3u8: 'application/x-mpegURL', webm: 'video/webm', avi: 'video/x-msvideo', mov: 'video/quicktime' }[m[1]] : ''; };
// the next copies, as identities (never links): the player asks for one with need: copy (SPEC 8.1)
// (mime: the file's kind from its name, never its link: the iPhone's Copies says which ones play there)
const identities = (list) => list.slice(0, 5).map((c) => ({ key: c.key, source: c.source === 'provider' ? 'provider' : c.source, label: copyLine(c) || 'Copy', facts: [c.notReady ? 'downloads first' : '', ...copyFacts(c).slice(0, 4)].filter(Boolean).join(' · '), ...(c.notReady ? { notReady: true } : {}), provider: c.source === 'provider', mime: mimeOf(c) }));
// lastPlay: { tc, t, item (what was played first), playing (the copy's key now), rows (the series' episodes) or rowsP
// (their promise), eps: Map(item -> { row, list }) for each episode of this play (the first one and every one Up next
// added), list / row: the first item's }
let lastPlay = null;
const epInfo = (lp, it) => lp.eps?.get(it) || { row: lp.row, list: lp.list };
function playCopy(t, c, tc, opts = {}) {
  if (!c) return false;
  const list = opts.row ? tc.episodeCopies(opts.row) : tc.copies();
  const rest = list.filter((x) => x !== c && x.key !== c.key);
  if (c.source === 'provider') {
    const v = c.v;
    lastPlay = { tc, list, t, item: v, playing: c.key, ...(opts.row ? { row: opts.row, rows: opts.rows, imdb: tc.match?.id || '' } : {}) };
    return playVod(v, { restart: opts.restart, queue: opts.row && opts.rows ? providerRun(opts.rows, opts.row) : undefined, entry: opts.episode ? undefined : { source: 'provider', sourceKind: 'provider', copyKey: c.key, copies: identities(rest), art: artOf(t, tc, opts.row) } });
  }
  const it = addonItem(t, c, tc, opts.row);
  it._entry.copies = identities(rest);
  // (an episode: the page's rows, or the series' Cinemeta episodes when there are none)
  const rows = opts.row ? (opts.rows?.length ? opts.rows : null) : null, imdb = opts.row ? tc.match?.id || seriesImdb(it) : '';
  lastPlay = { tc, list, t, row: opts.row, rows, imdb, rowsP: opts.row && !rows && imdb ? seriesRows(imdb).catch(() => null) : null, item: it, playing: c.key, eps: new Map([[it, { row: opts.row, list }]]) };
  const p = progressOf(it);
  playVod(it, { restart: opts.restart || !inProgress(p) ? !!opts.restart : false });
  return true;
}
// Continue watching / Resume for an add-on copy: ask again, then the same identity, or the best (SPEC 8.3)
// (asked once per title at a time: a second press while the add-ons answer is the same press)
let asking = '';
export async function resumeAddonItem(it, opts = {}) {
  const id = `${it?.kind}:${it?.id}`;
  if (asking === id) return;
  asking = id;
  try { return await resumeAddonItem0(it, opts); } finally { if (asking === id) asking = ''; }
}
// An add-on item's copies from an ask, ranked (the ones that failed or weren't ready this session last)
// (a copy whose name now says it's being downloaded, the debrid cache gone, isn't the same copy any more: 8.2)
const addonList = (q, cp) => rank(AD.copiesOf(q).map((c) => Object.assign(c, { match: 'sure', notReady: DL.downloads(c), failed: failed.get(c.key) === 'failed', providerLenSec: cp?.runtime || 0 })), { langs: prefLangs() });
// Until the ask has the copy (key; with none, until it is done), at most ms (the player waits 12 s for a link)
const waitKey = (q, key, ms) => new Promise((res) => {
  const has = () => !!key && AD.copiesOf(q).some((c) => c.key === key);
  if (has()) { res(); return; }
  const off = q.on(() => { if (has()) { off(); res(); } });
  q.done.then(() => { off(); res(); });
  setTimeout(() => { off(); res(); }, ms);
});
// A row for an episode item (its Cinemeta id, season and number)
const rowOfItem = (it) => (it?.kind === 'episode' ? { vid: { id: it.id }, season: it.season, ep: it.ep, name: it.name } : null);
// An add-on item's title and copies context, from what the item itself carries (Continue watching; a page that came
// back behind the player): its title, a tc that answers for this title, its row, the series' IMDb id
function addonCtx(it, getAll) {
  const cp = it.copy || {};
  const t = { kind: cp.kind || 'movie', key: cp.tkey || it.id, id: cp.tid || it.id, name: cp.title || it._title || it.name, poster: it.poster, year: it.year, versions: [] };
  const imdb = it.kind === 'episode' ? seriesImdb(it) : '';
  const tc = { match: { id: it.kind === 'episode' ? imdb : it.id, level: 'sure' }, meta: cp.runtime ? { runtime: cp.runtime / 60 } : null, episodeCopies: () => getAll(), copies: () => getAll() };   // (its runtime: the placeholder rule)
  const row = rowOfItem(it);
  if (row) {
    // Up next from Continue watching, Home's cards and rows: the next episode's copies, asked the same way (SPEC 8.4)
    const epQ = new Map();
    tc.askEpisode = (r) => { if (!r?.vid) return null; if (!epQ.has(r.vid.id)) epQ.set(r.vid.id, AD.askStreams('series', r.vid.id, { match: 'sure' })); return epQ.get(r.vid.id); };
    tc.episodeCopies = (r) => { if (!r?.vid || r.vid.id === it.id) return getAll(); const q = epQ.get(r.vid.id); return q ? addonList(q, cp) : []; };
    tc.forgetEpisode = (r) => { if (!r?.vid) return; epQ.delete(r.vid.id); AD.forgetStreams('series', r.vid.id); };
  }
  return { t, tc, row, imdb };
}
async function resumeAddonItem0(it, { restart } = {}) {
  const cp = it.copy;
  AD.forgetDownloads(it.kind === 'episode' ? 'series' : 'movie', it.id);
  const q = AD.askStreams(it.kind === 'episode' ? 'series' : 'movie', it.id, { match: 'sure' });
  toast(cp.key ? 'Asking your add-ons for this copy…' : 'Asking your add-ons for the best copy…');
  // the copy he was watching, as soon as its add-on answers (not the slowest one); else every answer
  // (one that failed this session isn't waited for: the best of the others plays)
  await new Promise((res) => {
    const has = () => failed.has(cp.key) || DL.isClip(cp.key) || AD.copiesOf(q).some((c) => c.key === cp.key && !c.claim.notReady);
    const off = q.on(() => { if (has()) { off(); res(); } });
    if (has()) { off(); res(); }
    q.done.then(() => { off(); res(); });
  });
  const all = addonList(q, cp);
  const ready = all.filter((c) => !c.notReady && !c.failed);
  const same = ready.find((c) => c.key === cp.key) || ready.find((c) => cp.binge && c.binge === cp.binge) || ready[0] || all.find((c) => !c.notReady) || all[0];
  if (!same) { toast('None of your add-ons has a copy of this right now', 4000); return; }
  const { t, tc, row, imdb } = addonCtx(it, () => all);
  const item = addonItem(t, same, tc, row);
  item._entry.copies = identities(all.filter((c) => c !== same));
  if (cp.key && same.key !== cp.key) toast(`That copy has gone · playing ${copyLine(same)} · ${same.source}`, 4000);   // (no key: Home's Play now, the best copy)
  // the series' episodes (Cinemeta's, by the series' IMDb id), so Up next knows what comes after this one
  lastPlay = { tc, list: all, t, row, item, playing: same.key, imdb, rowsP: row && imdb ? seriesRows(imdb).catch(() => null) : null, eps: new Map([[item, { row, list: all }]]) };
  // another copy: 10 s earlier, so nothing is missed where the cuts differ (8.3)
  const p = progressOf(item);
  playVod(item, { restart, entry: cp.key && same.key !== cp.key && !restart && inProgress(p) ? { ...item._entry, startAt: Math.max(0, p.t - 10) } : undefined });
}

// What the player asks for (PORT-NATIVE.md): need: copy (the link for a hand-over), copy-failed (band e for this
// session), need: next (Up next keeps the source). The links go only to the player, never anywhere else.
native?.player.onEvent((e) => {
  if (e.type === 'copy-failed' || e.type === 'copy-notready') {   // (kept for the session whatever the page knows of the play)
    if (e.type === 'copy-notready') { DL.markClip(e.key); noteDownload(e.key); } else failed.set(e.key, 'failed');
    emit('copies');
    return;
  }
  if (e.type === 'progress') { providerNext(e); return; }
  if (e.type !== 'need' || (e.what !== 'copy' && e.what !== 'next')) return;
  // (a page that came back behind the player takes its play over first: player.js keeps it on the device)
  const c = takeOver(e.session);
  if (!c || c.kind !== 'vod') return;
  if (e.what === 'copy') answerCopy(e, c).catch((er) => { console.error(er); if (playing.cur === c) playerCommand('copy', { key: e.key, error: 'gone' }); });
  else askedNext(e, c);
});
const looked = new WeakSet();   // (the episodes whose next one has been asked for)
function askedNext(e, c) {
  const it = c.items[Number.isInteger(e.index) ? e.index : c.index];
  if (it) looked.add(it);
  nextPlay(c).then((lp) => (lp ? answerNext(e, c, lp) : playerCommand('queue-next', { none: 'unknown' }))).catch((er) => { console.error(er); playerCommand('queue-next', { none: 'unknown' }); });
}
// The TV's player asks only for an add-on episode's next one. A provider's episode with nothing lined up behind it (the
// provider's last one, or the next is missing there) is looked up here, once, soon after it starts.
function providerNext(e) {
  const c = playing.cur, it = c?.kind === 'vod' && c.session === e.session ? c.items[e.index] : null;
  if (!it || it.kind !== 'episode' || (it.copy && it.copy.source !== 'provider') || e.final || !(e.t > 5) || e.index !== c.items.length - 1 || looked.has(it)) return;
  askedNext({ index: e.index, binge: 'provider' }, c);
}

// The copy that played was the "downloading" clip: the title joins the Downloading list when that is all it has, or when he
// chose the download himself (with another copy to go on to, nobody is waiting for it)
function noteDownload(key) {
  const c = playing.cur, lp = c?.kind === 'vod' ? playOf(c) : null, it = c?.items[c.index];
  if (!lp || !it?.copy) return;
  const list = epInfo(lp, it).list || [], x = list.find((y) => y.key === key);
  if (!x || (!x.claim.notReady && list.some((y) => y !== x && !DL.downloads(y) && !failed.has(y.key)))) return;
  const ep = it.kind === 'episode', imdb = ep ? seriesImdb(it) : it.id;
  DL.add({ id: it.id, kind: ep ? 'series' : 'movie', imdb, name: lp.t.name, poster: it.poster || '', year: it.year || '', ep: ep ? { season: it.season, ep: it.ep, name: it.name } : null, key, named: !!x.claim.notReady, source: x.source });
}

// The play a player event belongs to: the one started here, or (another press made a new item of the same title while
// the player started; the page came back behind the player, lastPlay gone) one built again from what the kept item
// carries. Before, either case left every need: copy and need: next unanswered: the player waited 12 s per copy, walked
// its whole list and ended on the choose card, where no pick got an answer either.
function playOf(c) {
  const lp = lastPlay, first = c.items[0];
  if (!lp || !first || !lp.item) return null;
  if (lp.item === first) return lp;
  if (lp.item.kind !== first.kind || String(lp.item.id) !== String(first.id)) return null;   // (another title played since)
  if (lp.eps && !lp.eps.has(first)) lp.eps.set(first, epInfo(lp, lp.item));
  lp.item = first;
  return lp;
}
const rebuilt = new Map();   // session -> promise of its play (one ask, whichever need comes first)
function nextPlay(c, key) {
  const lp = playOf(c);
  if (lp) return Promise.resolve(lp);
  if (!rebuilt.has(c.session)) rebuilt.set(c.session, rebuildPlay(c, key).catch(() => null));
  return rebuilt.get(c.session);
}
async function rebuildPlay(c, key) {
  const first = c.items[0], cp = first?.copy;
  if (!cp || cp.source === 'provider') return first?.kind === 'episode' ? providerPlay(c, first) : null;   // (a provider film: nothing here to ask)
  const q = AD.askStreams(first.kind === 'episode' ? 'series' : 'movie', first.id, { match: 'sure' });
  await waitKey(q, key, 8000);
  const info = { row: rowOfItem(first), list: addonList(q, cp), q, cp };
  const { t, tc, row, imdb } = addonCtx(first, () => info.list);
  const lp = { tc, list: info.list, t, row, item: first, playing: cp.key, imdb, rowsP: row && imdb ? seriesRows(imdb).catch(() => null) : null, eps: new Map([[first, info]]), restored: true };
  // (the episodes Up next added before: their own copies, asked when the player needs one)
  for (const it of c.items.slice(1)) if (it?.copy && it.copy.source !== 'provider') lp.eps.set(it, { row: rowOfItem(it), list: null, cp: it.copy, playing: it.copy.key });
  if (playing.cur !== c) return null;
  lastPlay = lp;
  return lp;
}
// A provider's episode played without its title page (Continue watching, Search): its series, and what the add-ons have of it
async function providerPlay(c, first) {
  const title = (await ensure('series').catch(() => null))?.titles?.find((x) => String(x.id) === String(first.seriesId) || x.versions?.some((v) => String(v.id) === String(first.seriesId)));
  const t = title || { kind: 'series', key: first.seriesId, id: first.seriesId, name: first.seriesName, poster: first.poster, versions: [] };
  const info = await S.src.seriesInfo({ id: first.seriesId, name: first.seriesName, poster: first.poster });
  const tc = titleCopies(t);
  await tc.start(info || {});
  const rows = tc.episodes(info?.seasons || []), row = rows.find((r) => r.prov && String(r.prov.id) === String(first.id)) || rowOfItem(first);
  if (playing.cur !== c) return null;
  lastPlay = { tc, t, row, rows, imdb: tc.match?.level === 'unsure' ? '' : tc.match?.id || '', item: first, playing: `p:${first.id}`, list: null, restored: true };
  return lastPlay;
}
// need: copy → copy { key, entry } or { key, error: 'gone' }. The links go only to the player, never anywhere else.
async function answerCopy(e, c) {
  const lp = await nextPlay(c, e.key);
  if (playing.cur !== c) return;   // (he left the player meanwhile)
  if (!lp) { playerCommand('copy', { key: e.key, error: 'gone' }); return; }
  // (the episode playing now: the first one, or one Up next added, each with its own copies)
  const it = c.items[e.index] || c.items[c.index];
  const info = epInfo(lp, it);
  // (an item the page kept: its copies asked again; a list from a kept ask: what has arrived since)
  if (!info.list && !info.q && info.cp) { info.q = AD.askStreams('series', it.id, { match: 'sure' }); await waitKey(info.q, e.key, 8000); }
  if (info.q) { const was = info.list; info.list = addonList(info.q, info.cp); if (was === lp.list) lp.list = info.list; }
  const list = info.list || [];
  const now = info.playing || lp.playing;
  // key null with speedMbps: Diag just measured the Wi-Fi or internet; re-rank with it (band b) and take the best that fits
  let x = e.key ? list.find((y) => y.key === e.key)
    : rank(list.filter((y) => y.key !== now && !failed.has(y.key) && !DL.downloads(y)), { langs: prefLangs(), runtime: (lp.tc.meta?.runtime || 0) * 60, speedMbps: +e.speedMbps || 0 })[0];
  if (!x) { playerCommand('copy', { key: e.key, error: 'gone' }); return; }
  x = await fresher(x, lp, info, it);
  if (playing.cur !== c) return;
  info.playing = x.key;
  if (info.list === lp.list) lp.playing = x.key;
  if (x.source === 'provider') {
    const v = x.v, ep = v.kind === 'episode';   // (an episode hands over as an episode: its id, the series' name, its line)
    playerCommand('copy', { key: x.key, entry: { id: `${ep ? 'episode' : 'movie'}:${v.id}`, url: v.url, title: ep ? v.seriesName || lp.t.name : v._title || v.name, sub: ep ? `S${v.season} · E${v.ep} · ${v.name}` : '', source: 'provider', sourceKind: 'provider' } });
    return;
  }
  // (the item keeps the copy now playing: Continue watching resumes this one, not the one that failed)
  if (it?.copy && it.copy.source !== 'provider') Object.assign(it.copy, { source: x.source, addonKey: x.addonKey, key: x.key, binge: x.binge, filename: x.filename, size: x.size });
  const ai = addonItem(lp.t, x, lp.tc, info.row);
  playerCommand('copy', { key: x.key, entry: { id: `${ai.kind}:${ai.id}`, url: ai.url, title: lp.t.name, ...ai._entry } });
}
// A hand-over can come an hour or more after the list was asked for (debrid links expire: addons.js keeps an ask 30 min).
// The same ask while it's fresh, else the add-ons asked again for this copy's link (at most 7 s); the kept link otherwise.
async function fresher(x, lp, info, it) {
  if (x.source === 'provider') return x;
  const id = info.row?.vid?.id || (it?.kind === 'movie' && it.copy ? it.id : '') || (it?.kind === 'movie' ? lp.tc?.match?.id : '');
  if (!id) return x;
  const q = AD.askStreams(info.row?.vid ? 'series' : 'movie', id, { match: lp.tc?.match?.level === 'likely' ? 'likely' : 'sure' });
  const hit = () => AD.copiesOf(q).find((y) => y.key === x.key);
  if (!hit()) await waitKey(q, x.key, 7000);
  const y = hit();
  // (the same copy from a newer ask: what the ranking worked out for it stays with it)
  return y && y.url ? (y === x ? x : Object.assign(y, { match: x.match, notReady: x.notReady, failed: x.failed, providerLenSec: x.providerLenSec })) : x;
}

// ---------- Up next for an add-on episode (skip SPEC 5.1, SPEC 8.4) ----------
// The player asks soon after an episode starts, again while nothing is lined up (slow add-ons, no copy yet), and at
// once when he asks for the next one (the end card's OK, Next episode, CH+: now). The answer: next-info (what comes
// next, or that this is the last one) and queue-next with the next episode's best copy, the same binge group when one
// plays; or queue-next { none: 'last' | 'nocopy' | 'unknown' }.
const epLine = (r) => `S${r.season} · E${r.ep} · ${r.name || `Episode ${r.ep}`}`;
// the row after this episode: undefined when the list doesn't say (no list, not in it), null after the last one
// (one that isn't out yet ends the list; Specials only after a special)
const rowAfter = (rows, it) => episodeAfter(rows.filter((r) => r.vid || r.prov), { season: it.season, ep: it.ep, prov: !it.copy || it.copy.source === 'provider' });
// The list says nothing comes next: it can be a week old (addons.js keeps a meta that long), so the add-ons' list is read
// again when it's older than 6 h, and what is new in it joins. Once per play.
async function newerRows(lp, rows) {
  if (lp.renewed || !lp.imdb || lp.tc?.addons === false) return rows;   // (no add-ons: nothing could play what it adds)
  lp.renewed = true;
  const m = await AD.meta('series', lp.imdb, { maxAge: 6 * 3600e3 }).catch(() => null);
  const more = mergeEpisodes([], m?.videos || [], { id: lp.imdb, level: 'sure' }).filter((r) => !rows.some((x) => sameEp(x, r)));
  return (lp.rows = [...rows, ...more]);
}
async function answerNext(e, c, lp) {
  const at = Number.isInteger(e.index) ? e.index : c.index, it = c.items[at];
  if (!it || it.kind !== 'episode') { playerCommand('queue-next', { none: 'last' }); return; }
  if (at < c.items.length - 1) return;   // (the next one is lined up already)
  lp.asking ||= new Map();
  lp.eps ||= new Map();
  if (lp.asking.has(it)) return lp.asking.get(it);   // (one ask at a time: its answer comes)
  const p = (async () => {
    let rows = lp.rows || (lp.rowsP ? await lp.rowsP : null);
    if (!rows?.length && lp.imdb) { lp.rowsP = seriesRows(lp.imdb).catch(() => null); rows = await lp.rowsP; }   // (Cinemeta didn't answer before)
    if (rows?.length && !lp.rows) lp.rows = rows;
    const live = () => playing.cur === c && lastPlay === lp && c.items.length - 1 === at;
    if (!live()) return;
    let next = rows?.length ? rowAfter(rows, it) : undefined;
    if (!next) { next = rowAfter(await newerRows(lp, rows || []), it); if (!live()) return; }
    if (next === null) { playerCommand('next-info', { last: true }); playerCommand('queue-next', { none: 'last' }); return; }
    if (!next) { playerCommand('queue-next', { none: 'unknown', say: 'Rapt couldn\'t get the series\' episodes' }); return; }
    playerCommand('next-info', { title: lp.t.name, sub: epLine(next) });
    const tc = lp.tc;
    lp.nocopy ||= new Set();
    const nk = next.vid?.id || `p:${next.prov?.id}`;
    if (lp.nocopy.has(nk)) tc.forgetEpisode?.(next);   // (it found nothing before: asked again)
    const q = tc.askEpisode?.(next);
    if (q) await q.done;
    if (!live()) return;
    const list = tc.episodeCopies(next) || [];
    const usable = list.filter((x) => !x.failed && !x.notReady), pool = usable.length ? usable : list.filter((x) => !x.notReady);   // (Up next never starts a download by itself)
    const binge = e.binge || '';
    const same = binge ? pool.find((x) => x.binge === binge) || (binge === 'provider' ? pool.find((x) => x.source === 'provider') : null) : null;
    const pick = same || pool[0];
    if (!pick) { lp.nocopy.add(nk); playerCommand('queue-next', { none: 'nocopy', say: list.length ? 'The next episode has to be downloaded to your debrid service first: open it from its page' : 'None of your add-ons has a copy of it yet' }); return; }
    lp.nocopy.delete(nk);
    const prov = pick.source === 'provider';
    const item = prov ? next.prov : addonItem(lp.t, pick, tc, next);
    const rest = identities(list.filter((x) => x !== pick && x.key !== pick.key));
    const entry = prov ? { id: `episode:${next.prov.id}`, url: next.prov.url, title: lp.t.name, sub: epLine(next), source: 'provider', sourceKind: 'provider', binge: 'provider', copyKey: pick.key, copies: rest }
      : { id: `episode:${item.id}`, url: item.url, title: lp.t.name, sub: epLine(next), ...item._entry, copies: rest };
    const src = prov ? 'Your provider' : pick.source;
    playerCommand('queue-next', { entry, same: !!same, say: same ? `Same source: ${src} ${pick.claim.res || ''}`.trim() : `Best copy: ${copyLine(pick)} · ${src}` });
    c.items.push(item);   // (the player's next item: its progress is saved under it, PORT-NATIVE.md 3)
    lp.eps.set(item, { row: next, list, playing: pick.key });
  })();
  lp.asking.set(it, p);
  try { await p; } finally { lp.asking.delete(it); }
}

// ---------- the Copies menu (SPEC 5.2; subtitles 4.3) ----------
export function copiesMenu(tc, { title, onDone, row, which }) {
  const draw = () => {
    const list = row ? tc.episodeCopies(row) : tc.copies();
    const best = list[0];
    const likely = tc.match?.level !== 'sure';
    const pin = pinOf(tc.t);
    const asking = row ? tc.episodeAsking(row) : tc.asking();
    const two = (act, v, a, b, right = '', cls = '') => `<div class="lr ad-two fx${cls}" tabindex="-1" data-act="${act}" data-v="${esc(v)}"><span class="rd${(v === '' && !pin) || (v && (v === pin || list.find((c) => c.key === v)?.id === pin)) ? ' on' : ''}"></span><span class="grow"><span class="a">${a}</span><span class="b">${b}</span></span>${right}</div>`;
    const mixed = list.some((c) => c.source !== 'provider') || asking.length > 0;
    const ref = (tc.meta?.runtime || 0) * 60 || list.find((c) => c.source === 'provider' && c.checked?.len)?.checked.len || 0;
    // a provider row (subtitles SPEC 4.3, 15): the source first when add-on copies are listed, then the problem in chalk
    // (Named 4K, No sound on this TV, Longer cut · 3 h 20 min, a pin passed over), then sound and size, and the
    // provider's name in quotes last
    const provLine2 = (c) => {
      const k = c.checked, bits = mixed ? [`<em>${esc(srcName(c))}</em>`] : [];
      const em = (x) => bits.push(`<em>${esc(x)}</em>`);
      if (c.pinned && pinNote(list, tc.rankCtx())) bits.push(`<span class="ad-pin">${esc(pinNote(list, tc.rankCtx()))}</span>`);
      else if (c.failed) em('Didn\'t play on this TV');
      const x = tc.pm.get(c.id);
      if (x && !x.audio) em('No sound on this TV'); else if (x && !x.video) em('This TV can\'t play its picture');
      if (k && c.claim.res && k.res && c.claim.res !== k.res) em(`Named ${c.claim.res}`);
      const cut = k && ref ? cutLabel(k.len, ref, k.fps) : '';
      if (cut) em(`${cut} · ${lenWords(k.len)}`);
      if (!k) bits.push(esc(uncheckedWords(c.v)));
      const snd = k ? soundOfCopy(c.v) : '';
      if (snd) bits.push(esc(x && !x.audio ? `${snd.split(' ').slice(0, -1).join(' ') || snd} only` : snd));
      if (!k && c.lang) bits.push(esc(c.lang));
      const size = checkFor(c.v)?.size || c.size;
      if (size) bits.push(sizeText(size));
      bits.push(`“${esc(c.v?.name || '')}”`);
      return bits.join(' · ');
    };
    const line2 = (c) => {
      if (c.source === 'provider') return provLine2(c);
      const k = c.checked, bits = [`<em>${esc(srcName(c))}</em>`];
      if (c.notReady) bits.push(DL.isClip(c.key) ? 'was still downloading' : 'downloads first, then plays'); else if (c.failed) bits.push('didn\'t play on this TV');
      else if (likely && !c.pinned) bits.push(`for ${esc(tc.t.name)}${tc.meta?.year ? ` (${tc.meta.year})` : ''}`, 'the name says');
      else if (c.claim.dv && (c.claim.kind === 'bluray' || c.claim.remux)) bits.push('its name says Dolby Vision');
      if (c.pinned && pinNote(list)) bits.splice(1, 0, `<span class="ad-pin">${esc(pinNote(list))}</span>`);
      bits.push(...copyFacts(c).map(esc));   // sound, codec, size, language, release group
      return bits.join(' · ');
    };
    const rowOf = (c, i) => two(c.notReady ? 'dl' : 'copy', c.key, `${c.checked ? TICK : ''}${esc(copyLine(c) || 'Quality not known yet')}`, line2(c), c.notReady ? ic('download') : i === 0 ? '<span class="tag ad-best">Best</span>' : '', c.failed && !c.notReady ? ' dim' : '');
    const good = list.filter((c) => !(c.source !== 'provider' && c.match !== 'sure') || c.failed || c.notReady);
    const maybe = list.filter((c) => c.source !== 'provider' && c.match !== 'sure' && !c.failed && !c.notReady);
    const dls = good.filter((c) => c.notReady);   // (their own section: OK starts the download, it is never the pick)
    const ends = good.filter((c) => c.failed && !c.notReady);
    const main = good.filter((c) => !ends.includes(c) && !dls.includes(c));
    const nowLine = !best ? '' : mixed ? [copyLine(best).split(' · ').filter((x) => !/Mb\/s/.test(x)).join(' · '), srcName(best)].filter(Boolean).join(' · ') : copyLine(best) || 'quality not known yet';
    let html = two('copy', '', 'Always the best copy', best?.notReady ? 'Only downloads so far. Changes if a copy that plays shows up' : best ? `Now: ${esc(nowLine)}. Changes if a better copy shows up` : 'Changes if a better copy shows up');
    html += main.map((c) => rowOf(c, list.indexOf(c))).join('');
    if (maybe.length) html += `<div class="ad-grp2">From add-ons · might be another film</div>${maybe.map((c) => rowOf(c, list.indexOf(c))).join('')}`;
    html += asking.map((n) => `<div class="lr ad-two"><span class="ad-spin-wrap" style="width:20px;display:grid;place-items:center">${SPIN}</span><span class="grow"><span class="a">${esc(n)} is still looking</span><span class="b">Its copies join this list as they come</span></span></div>`).join('');
    html += ends.map((c) => rowOf(c, list.indexOf(c))).join('');
    if (dls.length) html += `<div class="ad-grp2">Downloads to your debrid service</div>${dls.map((c) => rowOf(c, list.indexOf(c))).join('')}`;
    const others = row ? [] : tc.others();
    if (others.length) html += `<div class="lr ad-two fx" tabindex="-1" data-act="apps"><span class="ico" style="width:20px">${ic('chevR')}</span><span class="grow"><span class="a">Watch in another app</span><span class="b">${esc(listNames(others.map((o) => o.name)))} · ${esc(others[0].from)}</span></span></div>`;
    const tr = row ? [] : tc.trailers();
    if (tr.length) html += `<div class="lr ad-two fx" tabindex="-1" data-act="trailer"><span class="ico" style="width:20px">${ic('play')}</span><span class="grow"><span class="a">Trailer</span><span class="b">Opens YouTube</span></span></div>`;
    if (!row && tc.match && tc.match.level !== 'sure') html += `<div class="lr ad-two fx" tabindex="-1" data-act="which"><span class="ico" style="width:20px">${ic('search')}</span><span class="grow"><span class="a">Which film is this?</span><span class="b">${tc.match.level === 'unsure' ? 'Pick it, and add-on copies join this list' : 'Pick it to be sure'}</span></span></div>`;
    const n = list.length;
    // (provider copies only: when they were checked, "Checked today 21:02"; with add-ons, how the film was matched)
    const at = Math.max(0, ...list.filter((c) => c.source === 'provider').map((c) => checkFor(c.v)?.at || 0));
    const when = (x) => { const d = new Date(x), today = new Date().toDateString() === d.toDateString(); return `Checked ${today ? 'today' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const right = !mixed ? (at ? when(at) : 'Not checked yet') : tc.match?.level === 'sure' ? `matched on IMDb · ${n} so far` : tc.match?.level === 'likely' ? 'matched by name and year' : 'not matched yet';
    return `<h3><span class="ellipsis">${esc(title)}</span><small>${esc(right)}</small></h3><div class="sheet-body" style="max-height:380px;padding:0"><div class="inner" data-col>${html}</div></div><div class="ad-foot">Mb/s is the picture's share. Picking a copy keeps it for this ${which || 'film'}${maybe.length ? ', and tells Rapt it\'s the same film' : ''}.</div>`;
  };
  const ov = openOverlay(`<div class="menu ad-copies">${draw()}</div>`, {
    focusSel: '[data-act="copy"][data-v=""]',
    onClick: (act, el) => {
      if (act === 'copy') { ov.close(); tc.pick(el.dataset.v); onDone?.(); }
      else if (act === 'dl') { const c = (row ? tc.episodeCopies(row) : tc.copies()).find((x) => x.key === el.dataset.v); ov.close(); if (c) tc.playThis(c, row ? { row } : {}); }
      else if (act === 'apps') otherApps(tc.others());
      else if (act === 'trailer') openUri(`vnd.youtube:${tc.trailers()[0].ytId}`, 'YouTube');
      else if (act === 'which') { ov.close(); whichFilm(tc, onDone); }   // (focus back on the opener first: the picker returns there)
    },
    onClose: () => off(),
  });
  scrollList(ov.el);
  // copies that arrive while it is open join the list in place (focus stays on the same row)
  const off = on('addon-streams', () => { if (!ov.el.isConnected) return off(); const ae = document.activeElement?.dataset || {}, at = ae.v, act = ae.act; ov.el.querySelector('.menu').innerHTML = draw(); scrollList(ov.el); const f = (act === 'copy' || act === 'dl' ? ov.el.querySelector(`[data-act="${act}"][data-v="${CSS.escape(at ?? '')}"]`) : act && ov.el.querySelector(`[data-act="${CSS.escape(act)}"]`)) || ov.el.querySelector('.fx'); f?.focus({ preventScroll: true }); });
  return ov;
}
function otherApps(list) {
  const ov = openOverlay(`<div class="menu" style="left:48px;top:120px;width:460px"><h3>Watch in another app</h3><div data-col>${list.map((o, i) => `<div class="lr ad-two fx" tabindex="-1" data-act="${i}"><span class="ico" style="width:20px">${ic('chevR')}</span><span class="grow"><span class="a">${esc(o.name)}</span><span class="b">${esc(o.how || 'Opens its app')}</span></span></div>`).join('')}</div><div class="ad-foot">From ${esc(list[0]?.from || '')}</div></div>`, {
    onClick: (act) => { const o = list[+act]; if (o) openUri(o.androidTvUrl || o.url, o.name); ov.close(); },
  });
}
// The safe intent launcher is native (SPEC 5.6, PORT-NATIVE.md: parseUri, clear component and selector, BROWSABLE)
function openUri(uri, name) {
  if (!AD.openAppReady()) { toast(`Opening ${name} comes with the next Rapt update`, 3500); return; }
  native.openApp({ uri }).then((r) => { if (!r?.ok) toast('That app isn\'t on this TV', 3500); }).catch(() => toast('That app isn\'t on this TV', 3500));
}

// ---------- Which film is this? (subtitles 4.5, shared; SPEC 5.0) ----------
// opts.query: another name to search by (Search by another name). The header says how long this copy runs (its check)
// and the row closest to that length has focus; with no length, the row of the provider's year, else the first.
export async function whichFilm(tc, onDone, { query = '' } = {}) {
  const t = tc.t, kind = t.kind === 'series' ? 'series' : 'movie', name = query || t.name;
  const copyLen = t.kind === 'movie' ? tc.copies().find((c) => c.source === 'provider' && c.checked?.len)?.checked.len || 0 : 0;
  const runs = t.kind !== 'movie' ? '' : copyLen ? ` · this copy runs ${lenWords(copyLen)}` : ' · this copy\'s length is unknown';
  const ov = openOverlay(`<div class="menu ad-match"><h3>Which ${kind === 'series' ? 'series' : 'film'} is this?</h3><div class="ad-qq">From the Cinemeta search for “${esc(name)}”${runs}</div><div data-col data-list><div class="lr"><span class="ad-spin-wrap">${SPIN}</span><span class="grow">Asking Cinemeta…</span></div></div><div class="ad-foot">Your pick is remembered for this title, for subtitles and copies alike.</div></div>`);
  const ids = [...new Set([...(query ? [] : tc.match?.cands || []).map((c) => c.id), ...((await AD.cinemetaSearch(kind, name)) || []).map((r) => r.id)])].slice(0, 6);
  const metas = (await Promise.all(ids.map((id) => AD.meta(kind, id)))).filter(Boolean);
  if (!ov.el.isConnected) return;
  const len = (m) => (m.runtime ? (m.runtime >= 60 ? `${Math.floor(m.runtime / 60)} h ${m.runtime % 60} min` : `${m.runtime} min`) : '');
  ov.el.querySelector('[data-list]').innerHTML = metas.map((m) => `<div class="lr ad-two fx" tabindex="-1" data-act="pick" data-v="${esc(m.id)}"><span class="rd${tc.match?.id === m.id ? ' on' : ''}"></span><span class="grow"><span class="a">${esc(m.name)}</span><span class="b">${esc([m.year, len(m), (m.director || []).slice(0, 2).join(', ')].filter(Boolean).join(' · '))}</span></span></div>`).join('')
    + (metas.length ? '' : `<div class="lr"><span class="grow t-2">Nothing on Cinemeta for “${esc(name)}”</span></div>`)
    + `<div class="lr ad-two fx" tabindex="-1" data-act="search"><span class="ico" style="width:20px">${ic('search')}</span><span class="grow"><span class="a">Search by another name</span><span class="b">On the keyboard</span></span></div>`
    + `<div class="lr ad-two fx" tabindex="-1" data-act="none"><span class="rd${tc.match?.none ? ' on' : ''}"></span><span class="grow"><span class="a">None of these</span><span class="b">Keep this copy only: no add-on copies, no downloaded subtitles</span></span></div>`;
  const byLen = copyLen ? [...metas].filter((m) => m.runtime).sort((a, b) => Math.abs(a.runtime * 60 - copyLen) - Math.abs(b.runtime * 60 - copyLen))[0] : null;
  const near = byLen || metas.find((m) => +m.year === +t.year) || metas[0];
  ov.el.querySelector(near ? `[data-v="${CSS.escape(near.id)}"]` : '[data-act="search"]')?.focus({ preventScroll: true });
  ov.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'search') { ov.close(false); searchName(tc, onDone, name); return; }
    ov.close();
    if (b.dataset.act === 'none') { pickMatch(t, ''); tc.match = { id: '', level: 'unsure', none: true }; tc.q = null; }
    else { pickMatch(t, b.dataset.v); tc.match = { id: b.dataset.v, level: 'sure', via: 'picked' }; tc.meta = await AD.meta(kind, b.dataset.v); tc.vids = tc.meta?.videos || []; if (t.kind === 'movie') { if (tc.addons) tc.lookAgain(); } else if (tc.addons) { tc.eps = tc.vids; } }
    onDone?.();
  });
}
// Search by another name: a field on the TV keyboard (OK opens it, Enter searches), then the same menu for that name
function searchName(tc, onDone, was) {
  let sent = false;
  // (Back returns to the picker it came from)
  const ov = openOverlay(`<div class="menu ad-match"><h3>Search by another name</h3><div class="ad-qq">The title as Cinemeta might know it, in English or in its own language</div><div data-col><div class="fld" data-row style="padding:0 8px 6px"><input class="field fx" tabindex="-1" id="wfName" type="text" placeholder="${esc(was)}" readonly spellcheck="false" autocomplete="off" style="width:100%"></div></div><div class="ad-foot">OK opens the keyboard · Enter searches · Back returns</div></div>`, { onClose: () => { if (!sent) setTimeout(() => whichFilm(tc, onDone, { query: was === tc.t.name ? '' : was }), 0); } });
  const f = ov.el.querySelector('#wfName');
  fieldKeys(ov.el, ['wfName'], () => {
    const v = f.value.trim();
    if (v) { sent = true; setTimeout(() => { ov.close(false); whichFilm(tc, onDone, { query: v }); }, 0); }
    return f;
  });
  focus(f);
}
export { PUZZLE };
