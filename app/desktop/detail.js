// The title page (SPEC 3.5, 05): the backdrop, the eyebrow, the logo (else the name), the facts, the plot (two lines,
// tap expands), the pill (Play / Resume / Resume S1 · E3) beside Save, the copy line, seasons and episodes.
// Copies are titlecopies.js's (the provider's and the add-ons', one ranking) with the plays-here term first (SPEC
// 0.11a). On Windows mpv plays every copy (MKV, HEVC, DTS), so the plays-here term is gone (desktop SPEC 5.5).
import { sized } from '../tv/js/util.js';
import { S, on, progressOf, inProgress, justOpened, isFav, toggleFav, markWatched as markW } from '../tv/js/state.js';
import { prefLangs, defaultVersion } from '../tv/js/catalog.js';
import { titleCopies } from '../tv/js/titlecopies.js';
import { episodeAfter, episodesFrom } from '../tv/js/nextep.js';
import { rank, copyLine, copyFacts } from '../tv/js/copies.js';
import { playVod } from '../tv/js/player.js';
import { videoMask } from '../tv/js/catchup.js';
import { openVideoGame } from '../tv/js/replay.js';
import * as AD from '../tv/js/addons.js';
import * as SH from '../tv/js/shelves.js';
import { toast } from '../tv/js/ui.js';
import { ic, esc, push, back, current, isShown, menu, longPress, facts } from './ui.js';
import { playsHere, handOff, infuseUrl, vlcUrl } from './streams.js';
import { posterCard } from './cards.js';
import { moreLike } from '../tv/js/morelike.js';
import { titleTrailers, trailerLabel, openTrailer, cancelTrailer } from '../tv/js/trailers.js';
import { castOf, castTitle, castLine, fitLine, facesHtml } from '../tv/js/people.js';
import { openPerson, personCard } from './person.js';

// The version line in words (the design's: `4K · Dolby Vision · 5.1`): the best copy's quality, never its add-on or count
function friendly(c) {
  const k = c.checked, res = (k && k.res) || c.claim.res || '';
  const range = k ? (k.dv ? 'Dolby Vision' : k.hdr ? 'HDR' : '') : c.claim.dv && !(c.claim.kind === 'bluray' || c.claim.remux) ? 'Dolby Vision' : c.claim.dv || c.claim.hdr ? 'HDR' : '';
  const snd = k ? (k.ch >= 8 ? '7.1' : k.ch >= 6 ? '5.1' : '') : '';
  const lang = (k && k.lang) || c.lang || '';
  const out = [res, range, snd, lang && !['English', 'Multi'].includes(lang) ? lang : ''].filter(Boolean);
  return out.length ? out : [c.source === 'provider' ? 'Your provider' : 'Ready to play'];
}
function creditsHtml() {
  const d = info || {}, mine = my;
  who = castOf(t.kind, { imdb: tc?.match?.id || (/^tt\d+$/.test(String(t.id)) ? String(t.id) : ''), tmdb: +info?.tmdb || 0 }, d.error ? null : info, () => { if (mine === my) soon(); });
  if (who.length) return `<div class="row dt-who"><div class="sec-h">${castTitle(who)}</div><div class="cards pp-row">${who.map(personCard).join('')}</div></div>`;
  const rows = [d.director ? `<div><b>Directed by</b> ${esc(d.director)}</div>` : '', d.cast ? `<div><b>Cast</b> ${esc(String(d.cast).split(/,\s*/).slice(0, 6).join(', '))}</div>` : ''].filter(Boolean);
  return rows.length ? `<div class="credits">${rows.join('')}</div>` : '';
}
function moreHtml() {
  if (!more?.length) return '';
  return `<div class="row dt-more-h"><div class="sec-h">More like this</div><div class="cards">${more.map((x, i) => posterCard(x, i).replace('class="poster"', `class="poster" data-more="${i}"`)).join('')}</div></div>`;
}
// More like this (the TV's row): morelike.js
async function loadMore(tt, mine) {
  const list = await moreLike(tt, { imdb: tc?.match?.id || (String(tt.id).startsWith('tt') ? tt.id : ''), tmdb: info?.tmdb || tt.tmdb, genres: tt._genres?.length ? tt._genres : String(info?.genre || '').split(/,\s*/) }).catch(() => []);
  if (mine !== my) return;
  more = list;
  if (more.length) draw();
}

let el, t = null, info = null, tc = null, season = null, my = 0, open = false, more = null, who = [];
const linkOf = (c) => (c ? (c.source === 'provider' ? c.v?.url : c.url) : '');
const here = (c) => playsHere({ url: linkOf(c), filename: c?.filename, mime: '' });
// the ranking: the TV's order (every copy plays here)
function phoneRanking(x) {
  const base = x.rankCtx;
  x.rankCtx = () => { const c = base(); const was = c.playsNow; return { ...c, playsNow: (cp) => (here(cp) ? was?.(cp) : false) }; };
  const be = x.episodeCopies;
  x.episodeCopies = (row) => rank(be(row), { langs: prefLangs(), playsNow: (cp) => (here(cp) ? undefined : false) });
  return x;
}

// Open a title from a row, the library, search: an add-on item (its IMDb id first) or a provider title.
// Shift Enter / double-click / the ▶ disc on a poster: the title page opens and plays its best copy at once
// ep: { season, episode }, the episode a card on Home named
let autoplay = null;
export const playNow = (it, ep = null) => openTitle(it, { ep });
let opening = 0;
export async function openTitle(it, auto = null) {
  if (!it) return;
  const mine = ++opening, from = current();
  if (it.versions) return showTitle(it, auto);
  const slow = setTimeout(() => toast(`Opening ${it.name}…`, 1500), 600);
  const tt = await SH.titleOf(it).catch(() => null);
  clearTimeout(slow);
  if (mine !== opening) return;
  if (current() !== from) return;   // (another title was pressed, or he went elsewhere: this one doesn't pop up late)
  if (!tt) { toast(`Rapt couldn't find ${it.name}'s details right now`, 3500); return; }
  showTitle(tt, auto);
}
function showTitle(tt, auto) {
  const mk = videoMask(tt);
  if (mk?.kind === 'game') return openVideoGame(mk.g, tt.versions?.[0] || tt);   // a hidden game's full game: its game page
  autoplay = auto;
  push('detail', { title: tt });
  autoplay = null;   // (it is for this opening alone)
}
async function addonInfo(x) {
  const m = await AD.meta(x.addon.type || x.kind, x.id);
  if (!m) return { error: 'No details for this title', seasons: [] };
  if (m.genres?.length && !x._genres?.length) x._genres = m.genres;
  if (m.imdbRating && !x._ir) x._ir = parseFloat(m.imdbRating) || 0;
  const mins = m.runtime;
  return { plot: m.description, genre: (m.genres || []).join(', '), cast: (m.cast || []).slice(0, 6).join(', '), director: (m.director || []).join(', '), tmdb: m.moviedb ? String(m.moviedb) : '', year: m.year ? String(m.year) : '', duration: mins ? (mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} min`) : '', rating: m.imdbRating, backdrop: m.background || m.poster, logo: m.logo, seasons: [] };
}
// seasons as shown: the provider's, or the union with Cinemeta's when add-ons are on (titlecopies mergeEpisodes)
const rowOf = new WeakMap();
function seasonsList() {
  const base = info?.seasons || [];
  if (!tc?.active || !tc.eps?.length) { for (const s of base) for (const e of s.eps) rowOf.set(e, { prov: e, season: e.season, ep: e.ep, name: e.name, vid: null }); return base; }
  const rows = tc.episodes(base), by = new Map();
  for (const r of rows) {
    const e = r.prov || { kind: 'episode', id: r.vid.id, season: r.season, ep: r.ep, name: r.name, plot: AD.englishOnly(r.vid.overview), duration: '', still: r.vid.thumbnail || '', seriesId: t.id, seriesName: t.name, poster: t.poster, _row: r };
    rowOf.set(e, r);
    if (!by.has(r.season)) by.set(r.season, []);
    by.get(r.season).push(e);
  }
  return [...by.entries()].map(([n, eps]) => ({ n, eps: eps.sort((a, b) => a.ep - b.ep) })).sort((a, b) => (+a.n === 0) - (+b.n === 0) || +a.n - +b.n);
}
// An episode's progress under either name (the TV's epProgress): the provider's episode, or an add-on copy's (played under
// its Cinemeta id), whichever was watched last
function epProg(e) {
  let best = progressOf(e);
  const imdb = tc?.match?.id || '';
  for (const id of new Set([rowOf.get(e)?.vid?.id, imdb && e.season != null && e.ep != null ? `${imdb}:${+e.season}:${+e.ep}` : ''])) {
    const p = id && id !== e.id ? progressOf({ kind: 'episode', id }) : null;
    if (p && (!best || p.at > best.at)) best = p;
  }
  return best;
}
function seriesResume() {
  const eps = seasonsList().flatMap((s) => s.eps);
  if (!eps.length) return null;
  let best = null;
  for (const e of eps) { const p = epProg(e); if (p && (!best || p.at > best.p.at)) best = { e, p }; }
  const first = eps.find((e) => +e.season > 0) || eps[0];   // (not a special)
  if (!best) return { e: first, verb: 'Play', label: `S${first.season} · E${first.ep}` };
  if (inProgress(best.p)) return { e: best.e, verb: 'Resume', label: `S${best.e.season} · E${best.e.ep}` };
  const nx = justOpened(best.p) ? best.e : episodeAfter(eps, best.e);
  return nx ? { e: nx, verb: 'Play', label: `S${nx.season} · E${nx.ep}` } : { e: best.e, verb: 'Play', label: `S${best.e.season} · E${best.e.ep}` };
}
const epName = (e) => { const n = String(e.name || '').replace(/^.*?\bS\d+\s*E\d+\b\s*[-:–.]?\s*/i, '').replace(/^(episode|ep\.?)\s*\d+\s*[-:–.]?\s*/i, '').trim(); return /^(episode|ep\.?)?\s*\d*$/i.test(n) ? `Episode ${e.ep}` : n; };
function epLen(d) {
  const m = String(d || '').match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  const min = m ? (m[3] != null ? +m[1] * 60 + +m[2] : +m[1]) : /^\d+$/.test(String(d)) ? Math.round(+d / 60) : 0;
  return !min ? '' : min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min} min`;
}

function draw() {
  if (!el || !t) return;
  const movie = t.kind === 'movie';
  const best = tc?.active ? tc.best() : null;
  const all = tc?.active ? tc.copies() : [];
  const bg = info?.backdrop || tc?.meta?.background || t.poster;
  const logo = tc?.meta?.logo || info?.logo || '';
  const genres = (t._genres?.length ? t._genres : String(info?.genre || '').split(/,\s*/)).filter(Boolean).slice(0, 3);
  const rating = t._ir || parseFloat(info?.rating) || 0;
  const seasons = movie ? [] : seasonsList();
  const fs = [info?.year || t.year || '', movie ? info?.duration || '' : seasons.length ? `${seasons.filter((s) => +s.n).length || seasons.length} season${seasons.length === 1 ? '' : 's'}` : ''];
  if (rating) fs.push(`IMDb ${rating.toFixed(1)}`);
  let verb, sub = '', noHere = false, dl = false;
  if (movie) {
    const p = (t.versions || []).map((v) => progressOf(v)).find(inProgress) || (tc?.match?.id ? progressOf({ kind: 'movie', id: tc.match.id }) : null);
    verb = inProgress(p) ? 'Resume' : 'Play';
    noHere = !!all.length && !all.some(here) && !tc?.asking().length;
    if (tc?.active && tc.onlyDownload()) { dl = true; verb = tc.downloading() ? 'Check the download' : 'Download'; }
    if (tc?.waiting()) { dl = false; verb = `Playing in ${tc.waiting().left()} s`; }
  } else {
    const r = seriesResume(), row = r && tc?.active ? rowOf.get(r.e) : null;
    verb = r ? `${r.verb} ${r.label}` : 'Play';
    if (row && tc.onlyDownload(row)) { dl = true; verb = `${tc.downloading(row) ? 'Check' : 'Download'} ${r.label}`; }
  }
  const copy = (() => {
    if (dl) return `<div class="what">${movie && tc.downloading() ? 'Your debrid service is fetching it. It plays once it\'s there.' : 'Only a download link: it goes to your debrid service first, then plays from here.'}</div>`;
    if (!tc?.active) return t.versions?.length ? `<div class="what"><span class="tick">${ic('tick')}</span>Your provider${t.versions.length > 1 ? ` · ${t.versions.length} copies` : ''}</div>` : '';
    if (noHere) return '';
    if (!best) return tc.asking().length ? `<div class="what warn"><span class="spin" style="width:14px;height:14px;border-width:2px"></span>Asking ${esc(tc.asking().join(', '))}…</div>` : tc.nothing() ? `<div class="what warn">${esc(tc.nothing())}</div>` : '';
    const n = tc.copies().filter((c) => !c.notReady).length;
    const line = [...friendly(best), n > 1 ? `best of ${n} copies` : '', best.source && best.source !== 'provider' ? `from ${best.source}` : 'from your provider'].filter(Boolean);
    return `<div class="what">${here(best) ? `<span class="tick">${ic('tick')}</span>` : ''}${esc(line.join(' · '))}</div>`;
  })();
  if (!movie) season = season && seasons.some((s) => s.n === season) ? season : (seriesResume()?.e?.season ?? seasons[0]?.n ?? null);
  const cur = !movie ? seriesResume()?.e : null;
  const sea = seasons.find((s) => s.n === season);
  const eps = sea ? sea.eps.map((e, i) => {
    const p = epProg(e), done = p?.done || (p && !inProgress(p) && p.t >= p.d * 0.94);
    return `<button class="ep${e === cur ? ' cur' : ''}" data-ep="${i}"><span class="th">${e.still ? `<img src="${esc(sized(e.still, 300))}" alt="" loading="lazy">` : ''}<span class="n">${e.ep}</span>${done ? `<span class="seen">${ic('tick')}</span>` : ''}${p && inProgress(p) ? `<span class="pb"><i style="--p:${Math.min(100, (p.t / p.d) * 100)}%"></i></span>` : ''}</span><span class="col"><span class="t">${esc(epName(e))}</span><span class="m">${esc([epLen(e.duration), done ? 'Watched' : p && inProgress(p) ? `${Math.max(1, Math.round((p.d - p.t) / 60))} min left` : '', e._row?.soon ? `Out ${new Date(e._row.soon).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''].filter(Boolean).join(' · '))}</span>${e.plot ? `<span class="l">${esc(e.plot)}</span>` : ''}</span></button>`;
  }).join('') : '';
  const left = sea ? sea.eps.filter((e) => { const p = epProg(e); return !p?.done && !(p && !inProgress(p) && p.t >= p.d * 0.94); }).length : 0;
  // a series' people are under its episodes: a line up here says who, and goes there
  const people = creditsHtml(), line = seasons.length && who.length ? `<button class="dt-cl" data-act="people"><span class="fs">${facesHtml(who)}</span><span class="tx">${esc(castLine(who))}</span>${ic('chevD')}</button>` : '';
  const seasonsHtml = seasons.length ? `<div class="dt-seasons"><div class="chips">${seasons.map((s) => `<button class="chip${s.n === season ? ' sel' : ''}" data-season="${esc(s.n)}">${+s.n === 0 ? 'Specials' : `Season ${esc(s.n)}`}</button>`).join('')}</div><div class="note">${sea ? `${sea.eps.length} episode${sea.eps.length === 1 ? '' : 's'} · ${left} left` : ''}</div></div><div class="dt-eps">${eps}</div>` : '';
  const loadingSeries = !movie && !info ? '<div class="sk" style="height:200px;margin:16px"></div>' : '';
  const tr = trailers();
  if (trailerOf !== my) { trailerAt = 0; trailerOf = my; } else if (tr.length && !hadTrailer) trailerAt = Date.now();   // (it joins a page that is already there, where another button was: a click on its way to that one isn't for it)
  hadTrailer = !!tr.length;
  const trailer = tr.length ? `<button class="ghost" data-act="trailer" data-tip="Opens YouTube">${ic('trailer')}${trailerLabel(tr)}</button>` : '';
  const y = el.scrollTop;
  const sx = ['.dt-who', '.dt-more-h'].map((c) => [`${c} .cards`, el.querySelector(`${c} .cards`)?.scrollLeft || 0]);   // (a row he has moved stays there)
  const a = el.contains(document.activeElement) && [...document.activeElement.attributes].find((x) => /^data-(?!tip)/.test(x.name));   // (the keyboard's place, too)
  el.innerHTML = `<div class="dt-pic">${bg ? `<img src="${esc(sized(bg, 1280))}" alt="">` : ''}<div class="cap"></div><div class="st"></div><div class="sb"></div></div>
    <button class="disc l" data-act="back" aria-label="Back">${ic('back')}</button><button class="disc r" data-act="more" aria-label="More">${ic('more')}</button>
    <div class="dt-head"><div class="ey">${esc([movie ? 'Movie' : 'Series', ...genres].join(' · '))}</div>${logo ? `<img class="logo" src="${esc(logo)}" alt="${esc(t.name)}" onerror="this.outerHTML='<h1>${esc(t.name).replace(/'/g, '')}</h1>'">` : `<h1>${esc(t.name)}</h1>`}
    <div class="facts">${facts(fs)}</div>${info?.plot ? `<div class="plot${open ? ' open' : ''}" data-act="plot">${esc(info.plot)}</div>` : info?.error ? `<div class="note" style="margin:8px 0 0">${esc(info.error)}</div>` : ''}
    <div class="act">${noHere ? `<button class="pill noicon" data-act="infuse">Open in its own window</button>` : `<button class="pill" data-act="play">${ic(dl ? 'download' : 'play')}${esc(verb)}</button>`}<button class="ghost" data-act="save">${ic('heart')}${isFav(t) ? 'Saved' : 'Save'}</button>${trailer}${all.length > 1 ? `<button class="ghost" data-act="copies">${ic('film')}Copies · ${all.length}</button>` : ''}<button class="ghost sq" data-act="more" aria-label="More" data-tip="More">${ic('more')}</button></div>${copy}${line}</div>${seasonsHtml}${loadingSeries}${people}${moreHtml()}`;
  fitLine(el.querySelector('.dt-cl .tx'), who);
  el.scrollTop = y;
  for (const [q, x] of sx) if (x) { const c = el.querySelector(q); if (c) c.scrollTo({ left: x, behavior: 'instant' }); }
  if (a) [...el.querySelectorAll(`[${a.name}="${CSS.escape(a.value)}"]`)].find((x) => x.offsetParent)?.focus({ preventScroll: true });
}
// This title's trailers, the best first (trailers.js); drawn again when more is known
const trailers = () => { const mine = my; return titleTrailers(t, { tc, info }, () => { if (mine === my) soon(); }); };
let trailerAt = 0, trailerOf = 0, hadTrailer = false;
let soonT = 0;
const soon = () => { clearTimeout(soonT); soonT = setTimeout(() => { if (isShown('detail')) draw(); }, 120); };
const rowsNow = () => seasonsList().flatMap((s) => s.eps).map((x) => rowOf.get(x));
function playEpisode(e, restart = false) {
  cancelTrailer();
  if (e._row?.soon) return toast(`${epName(e)} isn't out yet`);
  const row = rowOf.get(e);
  const all = seasonsList().flatMap((s) => s.eps);
  const rows = rowsNow();
  if (tc?.active && row) {
    const q = tc.askEpisode(row);
    const mine = my, x = tc;
    const go = () => {
      if (mine !== my || !isShown('detail') || x !== tc) return;   // (he left while the add-ons were asked)
      const c = tc.episodeCopies(row)[0];
      if (!tc.playEpisode(row, rows, { restart })) { if (e._row) toast('No copy of this episode yet. Your add-ons are still looking'); else playVod(e, { queue: episodesFrom(all.filter((x) => !x._row), e), restart }); }
    };
    if (q && tc.episodeAsking(row).length) { toast('Asking your add-ons…', 1500); Promise.race([q.done, new Promise((r) => setTimeout(r, 6000))]).then(go); } else go();
    return;
  }
  playVod(e, { queue: episodesFrom(all.filter((x) => !x._row), e), restart });
}
function play(restart) {
  cancelTrailer();
  if (t.kind !== 'movie') { const r = seriesResume(); if (r) playEpisode(r.e, restart); return; }
  if (tc?.active) { if (tc.waiting()) { tc.stopWait(); return tc.play({ now: true, restart }); } return tc.play({ restart }); }
  const v = t.versions?.length ? defaultVersion(t) : null;
  if (v) playVod(v, { restart });
}
// (the episodes, and a film's copies, come a moment after the page: playing before them did nothing)
async function autoPlay(want, started, mine) {
  const here = () => mine === my && isShown('detail'), x = tc;
  await Promise.race([started, new Promise((r) => setTimeout(r, 10000))]);
  if (t.kind === 'movie') for (let i = 0; i < 60 && here() && !x.best() && x.asking().length; i++) await new Promise((r) => setTimeout(r, 200));
  if (!here()) return;
  const e = want && seasonsList().flatMap((s) => s.eps).find((y) => +y.season === +want.season && +y.ep === +want.episode);
  if (e) playEpisode(e); else play(false);
}
export default {
  name: 'detail',
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const s = e.target.closest('[data-season]');
      if (s) { season = s.dataset.season; draw(); return; }
      const pp = e.target.closest('[data-pi]');
      if (pp) { const x = who[+pp.dataset.pi]; if (x) openPerson(x); return; }
      const mo = e.target.closest('[data-more]');
      if (mo) { const x = more?.[+mo.dataset.more]; if (x) openTitle(x); return; }
      const ep = e.target.closest('[data-ep]');
      if (ep) { const sea = seasonsList().find((x) => x.n === season); const x = sea?.eps[+ep.dataset.ep]; if (x) playEpisode(x); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const a = b.dataset.act;
      if (a === 'back') return back();
      if (a === 'people') { if (!e.detail) root.querySelector('.dt-who .pp')?.focus({ preventScroll: true });   /* (by the keyboard: it goes along) */ root.querySelector('.dt-who')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); return; }
      if (a === 'plot') { open = !open; draw(); return; }
      if (a === 'play') return play(false);
      if (a === 'trailer') { if (Date.now() - trailerAt < 500) return; const mine = my; tc?.stopWait(); openTrailer({ name: t.name, year: t.year || info?.year, kind: t.kind, get: trailers, here: () => mine === my && isShown('detail') }); return; }
      if (a === 'save') { toggleFav(t); draw(); return; }
      if (a === 'infuse' || a === 'vlc') { const c = tc?.best(); return handOff(a === 'vlc' ? vlcUrl(linkOf(c)) : infuseUrl(linkOf(c)), a === 'vlc' ? 'VLC' : 'Infuse'); }
      if (a === 'more') return moreMenu();
      if (a === 'copies') return copiesMenu();
    });
    longPress(root, '[data-act="play"]', () => moreMenu());
    on('progress', soon); on('favs', soon); on('copies', soon); on('downloading', soon);
    longPress(root, '[data-ep]', (b) => { const e = seasonsList().find((x) => x.n === season)?.eps[+b.dataset.ep]; if (e) episodeCopiesMenu(e); });
  },
  async enter(root, params, { fresh }) {
    if (!params.title || (!fresh && params.title === t)) { draw(); return; }
    t = params.title; info = null; season = null; open = false; more = null;
    tc?.destroy();
    tc = phoneRanking(titleCopies(t, (x, why) => { if (x !== tc) return; if (why === 'tick') { const b = el.querySelector('[data-act="play"]'); const w = tc.waiting(); if (b && w) b.innerHTML = `${ic('play')}Playing in ${w.left()} s`; return; } soon(); }));
    const mine = ++my;
    draw();
    const auto = autoplay;
    autoplay = null;
    try {
      const ver = t.versions?.length ? defaultVersion(t) : null;
      const d = t.addon ? await addonInfo(t) : t.kind === 'movie' ? await S.src.movieInfo(ver) : await S.src.seriesInfo({ id: t.id, name: t.name, poster: t.poster });
      if (mine !== my) return;
      info = AD.englishInfo(d);   // (the owner's rule: descriptions in English, or none)
      if (!info.plot && !info.error) { const mi = info; AD.englishPlot(t.kind === 'movie' ? 'movie' : 'series', { name: t.name, year: +(d.year || t.year) || 0, imdb: String(t.id).startsWith('tt') ? String(t.id).split(':')[0] : '' }).then((p) => { if (p && mine === my && info === mi) { mi.plot = p; draw(); } }); }   // (none in English: Cinemeta's or TMDB's)
    } catch (e) { if (mine !== my) return; info = { error: e.message, seasons: [] }; }
    const started = tc.start(info);
    draw();
    if (auto) autoPlay(auto.ep, started, mine);
    loadMore(t, mine);
  },
  leave() { tc?.stopWait(); },
};
// The copies as menu rows: the ones that play, best first, then a section for the links that only start a download at the
// debrid service (RANKING.md 2.2): choosing one starts it, and is never remembered as his pick
function copyRows(list, play) {
  const best = list[0], from = (c) => (c.source === 'provider' ? 'Your provider' : c.source);
  const row = (c) => ({ label: copyLine(c) || from(c), sub: [from(c), ...copyFacts(c), c.notReady ? 'downloads first' : c === best ? 'Best' : '', c.failed ? 'didn\'t play' : ''].filter(Boolean).join(' · '), icon: c.notReady ? 'download' : c === best ? 'tick' : 'film', run: () => play(c) });
  const dls = list.filter((c) => c.notReady);
  return [...list.filter((c) => !c.notReady).slice(0, 12).map(row), dls.length ? { label: 'Downloads to your debrid service', sub: 'Starts there first, and plays here once it has arrived', icon: 'download', info: true } : null, ...dls.slice(0, 8).map(row)];
}
function copiesMenu() {
  const list = tc?.active ? tc.copies() : [];
  menu('Copies', copyRows(list, (c) => { if (c.notReady) return tc.playThis(c); tc.pick(c.key); tc.play({ now: true }); }), { sub: 'mpv plays every copy · the best first' });
}
// an episode's copies (right-click): asked for first when they aren't in yet
async function episodeCopiesMenu(e) {
  const row = rowOf.get(e), x = tc;
  if (!x?.active || !row?.vid) return;
  const q = x.askEpisode(row);
  if (q && x.episodeAsking(row).length) { toast('Asking your add-ons…', 1500); await Promise.race([q.done, new Promise((r) => setTimeout(r, 6000))]); }
  if (x !== tc || !isShown('detail')) return;
  const list = x.episodeCopies(row);
  if (!list.length) return toast('No copy of this episode yet');
  menu(`Copies · S${row.season} · E${row.ep}`, copyRows(list, (c) => { x.playThis(c, { row, rows: rowsNow() }); }));
}
function markWatched() {
  const p = { kind: t.kind === 'series' ? 'series' : 'movie', id: tc?.match?.id || t.id };
  markW(p);
  toast('Marked as watched');
  draw();
}
function moreMenu() {
  const best = tc?.active ? tc.best() : null;
  const list = tc?.active ? tc.copies() : [];
  menu(t.name, [
    { label: 'Start over', icon: 'rew', run: () => play(true) },
    list.length > 1 ? { label: 'Choose a copy', sub: `${list.length} copies`, icon: 'film', run: copiesMenu } : null,
    { label: 'Mark watched', icon: 'tick', run: markWatched },
    best ? { label: 'Open in its own window', icon: 'ext', run: () => handOff(linkOf(best)) } : null,
    { label: isFav(t) ? 'Remove from Saved' : 'Save', icon: 'heart', run: () => { toggleFav(t); draw(); } },
  ]);
}
