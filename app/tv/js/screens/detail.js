// A title's page: full-bleed backdrop under a flat scrim, a column that flows, Play or Resume (focused), Save, the version
// pill (language and quality, remembered per title) and More like this; series add season chips and the episode row.
import { $, esc, ic, dot, tag, setHtml, fmtTime, leftText, sized } from '../util.js';
import { S, on, settings, saveSettings, isFav, toggleFav, progressOf, inProgress, justOpened } from '../state.js';
import { catalog, defaultVersion, pickVersion, versionLabel, prettyCat } from '../catalog.js';
import { wideCard } from '../cards.js';
import { playVod, watching } from '../player.js';
import { push } from '../router.js';
import { focus } from '../focus.js';
import { openDetail } from '../actions.js';
import { radioMenu, readSheet, toast } from '../ui.js';
import { titleCopies, copiesMenu, slotHooks } from '../titlecopies.js';
import { episodeAfter, episodesFrom } from '../nextep.js';
import { titleSubs } from '../titlesubs.js';
import { keyOf } from '../util.js';
import * as AD from '../addons.js';
import { SPIN } from '../ui.js';
import { savedMatch } from '../imdb.js';
import * as SH from '../shelves.js';
import { moreLike } from '../morelike.js';
import { titleTrailers, trailerLabel, openTrailer, cancelTrailer } from '../trailers.js';
import { castOf, castTitle, castLine, fitLine, facesHtml } from '../people.js';
import { openPerson, personCard, tooLong } from './person.js';

let el, t = null, ver = null, info = null, season = null, epFocus = null, my = 0;
// tc: this title's copies from every source (titlecopies.js; design/ui-v1/addons/SPEC.md 5). Inert with no stream add-on.
let tc = null, epT = 0;
// ts: this title's subtitles and quality checks (titlesubs.js; design/ui-v1/subtitles/SPEC.md 4)
let ts = null;
slotHooks.subtitles = () => ts?.slot() || '';
const img = (url, w = 342) => (url ? `<img src="${esc(sized(url, w))}" alt="" decoding="async">` : '');

const infoCache = new Map();   // kind:id:version -> details, the last 30
// Seasons as shown: the provider's, or with add-ons the union with Cinemeta's (SPEC 5.8): provider episodes stay the
// provider's objects; an add-on-only episode is a stand-in carrying its row (e._row); season 0 is Specials, last.
const rowOf = new WeakMap();
let merged = null;
function seasonsList() {
  const base = info?.seasons || [];
  if (!tc?.active || !tc.eps?.length) return base;
  if (merged?.info === info && merged.eps === tc.eps && merged.match === tc.match) return merged.list;
  const rows = tc.episodes(base), by = new Map();
  for (const r of rows) {
    const e = r.prov || { kind: 'episode', id: r.vid.id, season: r.season, ep: r.ep, name: r.name, plot: AD.englishOnly(r.vid.overview), duration: '', still: r.vid.thumbnail || '', seriesId: t.id, seriesName: t.name, poster: t.poster, _row: r };
    rowOf.set(e, r);
    if (!by.has(r.season)) by.set(r.season, []);
    by.get(r.season).push(e);
  }
  const list = [...by.entries()].map(([n, eps]) => ({ n, eps: eps.sort((a, b) => a.ep - b.ep) })).sort((a, b) => (+a.n === 0) - (+b.n === 0) || +a.n - +b.n);
  merged = { info, eps: tc.eps, match: tc.match, list };
  return list;
}
const seasonName = (n) => (+n === 0 ? 'Specials' : `Season ${n}`);
const notOut = (e) => !!e._row?.soon;
function episodes() { return seasonsList().flatMap((s) => s.eps); }
// Providers name episodes "Episode 1: Arrival", "Show - S01E01 - Arrival" or just "Episode 1": the title part only ('' if none).
const epName = (e) => { const n = String(e.name || '').replace(/^.*?\bS\d+\s*E\d+\b\s*[-:–.]?\s*/i, '').replace(/^(episode|ep\.?)\s*\d+\s*[-:–.]?\s*/i, '').trim(); return /^(episode|ep\.?)?\s*\d*$/i.test(n) ? '' : n; };
const epLine = (e) => `E${e.ep}${epName(e) ? ` · ${esc(epName(e))}` : ''}`;
// "00:52:10" or "3130" seconds as "52 min" / "1 h 5 min".
function epLen(d) {
  const m = String(d || '').match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  const min = m ? (m[3] != null ? +m[1] * 60 + +m[2] : +m[1]) + (m[3] != null && +m[3] >= 30 ? 1 : 0) : /^\d+$/.test(String(d)) ? Math.round(+d / 60) : 0;
  if (!min) return String(d || '');
  return min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;
}
// An episode's progress under either name: the provider's episode, or an add-on copy's (played under its Cinemeta id,
// tt…:season:episode), whichever was watched last; so a copy from an add-on counts on the provider's episode too.
function epProgress(e) {
  let best = progressOf(e);
  const imdb = tc?.match?.id || savedMatch(t)?.id || '';
  const ids = [rowOf.get(e)?.vid?.id, imdb && e.season != null && e.ep != null ? `${imdb}:${+e.season}:${+e.ep}` : ''];
  for (const id of new Set(ids)) {
    if (!id || id === e.id) continue;
    const p = progressOf({ kind: 'episode', id });
    if (p && (!best || p.at > best.at)) best = p;
  }
  return best;
}
function seriesResume() {
  const eps = episodes();
  if (!eps.length) return null;
  let latest = null;
  for (const e of eps) { const p = epProgress(e); if (p && (!latest || p.at > latest.p.at)) latest = { e, p }; }
  const first = eps.find((e) => +e.season > 0 && !notOut(e)) || eps[0];
  if (!latest) return { ep: first, label: `Play S${first.season} · E${first.ep}` };
  if (inProgress(latest.p)) return { ep: latest.e, label: `Resume S${latest.e.season} · E${latest.e.ep}`, p: latest.p };
  const next = justOpened(latest.p) ? latest.e : episodeAfter(eps, latest.e);
  return next ? { ep: next, label: `Play S${next.season} · E${next.ep}` } : { ep: first, label: `Watch again from S${first.season} · E${first.ep}` };
}

// More like this: what Rapt found alike (morelike.js), asked for once per film. When that isn't known, or not here within
// 3 s, the provider's films that share the most genres. The row never changes while he is in it.
const near = new Map();   // IMDb id -> its cards, the last 30
let nearAt = 0;
function nearList() {
  const id = tc?.match?.id || savedMatch(t)?.id || (String(t.id).startsWith('tt') ? String(t.id) : ''), mine = t;
  if (!id) return null;
  if (!info) return [];
  if (!near.has(id)) {
    near.set(id, null); nearAt = Date.now();
    setTimeout(() => { if (t === mine && !el.hidden && !near.get(id)) draw(); }, 3000);
    if (near.size > 30) near.delete(near.keys().next().value);
    moreLike(t, { imdb: id, genres: t._genres || [], n: 12 }).catch(() => []).then((l) => {
      if (!l.length) { nearAt = 0; if (t === mine && !el.hidden) draw(); setTimeout(() => near.delete(id), 60e3); return; }   // (nothing answered: asked again when the page is drawn later)
      near.set(id, l.map((it) => ({ ...SH.asTitle(it), poster: it.background || it.poster, _it: it })));
      if (t === mine && !el.hidden) draw();
    });
  }
  return near.get(id) || (near.has(id) && Date.now() - nearAt < 2900 ? [] : null);
}
function moreRow() {
  const inRow = el._more?.length && el._moreOf === t && el.querySelector('.track[data-more]')?.contains(document.activeElement);
  if (inRow) return el._more;
  el._moreOf = t;
  return withDetailLinks(nearList() || moreLikeThis());
}
// The provider's: the titles that share the most genres with this one (all of them, not only the first), the same series
// of films first, then the same provider category, a near year and a good rating as tie-breakers. One entry per title:
// other copies of the same film (another year bucket, another provider name for it) and of this one are left out.
// Scored once per title (tens of thousands of entries), not on every redraw.
const franchise = (s) => String(s || '').replace(/\s+(?:\d{1,2}|[ivx]{1,4}|part \d+|chapter \d+)$/, '');
function moreLikeThis() {
  const c = catalog[t.kind];
  if (!c?.titles) return [];
  if (el._moreFor === t && el._moreList) return el._moreList;
  const gs = new Set(t._genres || []), me = franchise(t._s), yr = +t.year || 0;
  // the best 12 others and the best 4 of the same series of films (so the row always has something new in it)
  const top = { fam: [], other: [] }, CAP = { fam: 4, other: 12 };
  for (const x of c.titles) {
    if (x === t || x._sep || !x._s || x._s === t._s) continue;
    let shared = 0;
    for (const g of x._genres || []) if (gs.has(g)) shared++;
    const fam = me.length > 3 && franchise(x._s) === me;
    if (!shared && !fam && x.cat !== t.cat) continue;
    const union = gs.size + (x._genres?.length || 0) - shared || 1;
    let sc = (4 * shared) / union + (fam ? 3 : 0) + (x.cat === t.cat ? 0.8 : 0);
    if (yr && +x.year) sc += Math.max(0, 1 - Math.abs(yr - x.year) / 15) * 0.6;
    sc += ((x._ir || parseFloat(x.rating) || 0) / 10) * 0.8 + Math.min(1, Math.log10((x._iv || 0) + 1) / 6) * 0.6;
    const k = fam ? 'fam' : 'other', l = top[k];
    if (l.length === CAP[k] && sc <= l[l.length - 1][0]) continue;
    l.push([sc, x]);
    l.sort((p, q) => q[0] - p[0]);
    if (l.length > CAP[k]) l.pop();
  }
  const seen = new Set(), out = [];
  for (const [, x] of [...top.fam, ...top.other].sort((p, q) => q[0] - p[0])) if (!seen.has(x._s)) { seen.add(x._s); out.push(x); }
  el._moreFor = t; el._moreList = out.slice(0, 10);
  return el._moreList;
}

// This title's trailers, the best first (trailers.js); drawn again when more is known
const trailers = () => { const mine = t; return titleTrailers(t, { tc, info, imdb: savedMatch(t)?.id || '' }, () => { if (t === mine && !el.hidden) draw(); }); };
let trailerAt = 0, trailerOf = null, hadTrailer = false;
// The people of this title (people.js): who directed it and who is in it, a row under a film's facts and under a series'
// episodes. Rows lower than the screen slide the page up while the remote is on them (placeTracks).
const WHO_Y = 312;   // a film's row of people: its heading
const cue = (s, c = '') => `<div class="nb-cue d-cue${c}">${ic('chevD')}${s}</div>`;   // what stands under the screen's edge
let who = [], low = 0, whoAt = '';   // whoAt: the one he was on last, also after a redraw
const peopleNow = () => { const mine = t; return castOf(t.kind, { imdb: tc?.match?.id || savedMatch(t)?.id || (/^tt\d+$/.test(String(t.id)) ? String(t.id) : ''), tmdb: info?.tmdb }, info?.error ? null : info, () => { if (t === mine && !el.hidden) draw(); }); };
const whoRow = (top, shift) => (who.length ? `<div class="abs rowtitle" data-who-h style="left:48px;right:48px;top:${top}px;font-size:20px">${castTitle(who)}<span class="pn-now ellipsis"></span></div><div class="rail abs" data-low data-who-r style="top:${top + 38}px;left:0;right:0"><div class="track pp-tr" data-row data-who data-entry='${whoAt ? `[data-key="${CSS.escape(whoAt).replace(/'/g, '&#39;')}"]` : '.pp'}'${shift ? ` style="transform:${shift}"` : ''}>${who.map(personCard).join('')}</div></div>` : '');

let behind = false;
on('downloading', () => { if (el && t && !el.hidden) draw(); });
on('player-closed', () => { if (behind) { behind = false; draw(); } });
function draw() {
  let epsShift = '', seasShift = '', moreShift = '', whoShift = '';
  if (watching()) { behind = true; return; }   // nothing to see under the TV player; drawn once it closes
  if (!t) return;
  const movie = t.kind === 'movie';
  const d = info || {};
  const genres = (t._genres?.length ? t._genres : d.genre ? String(d.genre).split(/[,/]/).map((x) => x.trim()) : []).slice(0, 3);
  const cat = catalog[t.kind]?.catName.get(t.cat);
  const eyebrow = [movie ? 'Movie' : 'Series', genres.join(' · ') || (cat ? prettyCat(cat).name : '')].filter(Boolean).join(dot);
  const rating = t._ir ? t._ir.toFixed(1) : d.rating || t.rating;
  const seasons = movie ? 0 : seasonsList().filter((x) => +x.n > 0).length || d.seasons?.length;
  const meta = [rating ? `<span class="star">${ic('star')}${esc(rating)}</span>` : '', d.year || t.year ? `<span>${esc(d.year || t.year)}</span>` : '', movie && d.duration ? `<span>${esc(d.duration)}</span>` : '', !movie && seasons ? `<span>${seasons} season${seasons > 1 ? 's' : ''}</span>` : '']
    .filter(Boolean).join(dot);
  const on = !!tc?.active, best = on && movie ? tc.best() : null;
  const tags = on && best ? tc.tags(best) : !movie && ts ? ts.epTags() : [ver?._q === '4K' ? tag('4K', 'q') : ver?._q === 'Full HD' ? tag('HD', 'q') : '', ver?._hdr ? tag('HDR', 'q') : '', ver?._lang ? tag(ver._lang.slice(0, 2).toUpperCase()) : ''].join('');
  const p = movie ? resumePoint() : null;
  const resume = movie && inProgress(p);
  let play = '';
  const wait = on && tc.waiting(), nothing = on && movie && !t.versions.length ? tc.nothing() : '';
  if (movie && wait) play = `<span class="btn fx ad-wbtn" tabindex="-1" data-act="play">${ringSvg(wait)}Playing in ${wait.left()} s</span>`;
  else if (movie && nothing) play = `<span class="btn fx" tabindex="-1" data-act="again">${ic('refresh')}Look again</span>`;
  else if (movie && on && !best) play = `<span class="btn fx" tabindex="-1" data-act="wait">${SPIN}${tc.asking().length || !tc.match ? 'Looking for copies…' : 'No copy yet'}</span>`;
  else if (movie && best?.notReady && tc.onlyDownload()) play = `<span class="btn fx" tabindex="-1" data-act="play">${ic('download')}${tc.downloading() ? 'Check the download' : 'Download'}</span>`;
  else if (movie) play = resume ? `<span class="btn fx" tabindex="-1" data-act="play">${ic('play')}Resume ${fmtTime(p.t)}</span><span class="btn2 fx" tabindex="-1" data-act="restart">${ic('restart')}Start over</span>` : `<span class="btn fx" tabindex="-1" data-act="play">${ic('play')}Play</span>`;
  else { const r = info && episodes().length && seriesResume(); const dl = r && on && tc.onlyDownload(rowOf.get(r.ep)); play = r ? `<span class="btn fx" tabindex="-1" data-act="play">${ic(dl ? 'download' : 'play')}${esc(dl ? `${tc.downloading(rowOf.get(r.ep)) ? 'Check' : 'Download'} S${r.ep.season} · E${r.ep.ep}` : r.label).replace(/^Watch again( from .*)/, '<span>Watch again<i class="d-from">$1</i></span>')}</span>` : `<span class="btn fx" tabindex="-1" data-act="wait">${ic('play')}${info ? 'No episodes' : 'Loading…'}</span>`; }
  const saved = isFav(t), tr = trailers();
  if (trailerOf !== t) { trailerAt = 0; trailerOf = t; } else if (tr.length && !hadTrailer) trailerAt = Date.now();   // (it joins a page he was already on: an OK on its way to the pill that stood there isn't for it)
  hadTrailer = !!tr.length;
  who = peopleNow();
  const same = drawnFor === `${t.kind}:${t.id}:${season}`;
  if (drawnTitle !== t) { drawnTitle = t; low = 0; whoAt = ''; } else whoShift = el.querySelector('.track[data-who]')?.style.transform || '';
  const credits = who.length ? '' : [d.director ? `Directed by <span class="t-2">${esc(d.director)}</span>` : '', d.cast ? `<span class="t-2">${esc(d.cast)}</span>` : ''].filter(Boolean).join(dot);
  // the pill-row slot, one text by priority (SPEC 5.1): 1 the time left, 2 who is still asking, 3 the subtitles' text
  const taken = resume ? leftText(p.d - p.t) : on ? tc.slot() : '';
  const slot = taken || slotHooks.subtitles?.(t, info) || (on ? tc.matchNote() : '');
  // the Version pill: dashed while this page's copies are checked ("Checking copies · 2 of 4") or while checks wait
  // ("4K · not checked"), then the best real copy (subtitles SPEC 4.2)
  const ck = movie ? ts?.checking() : null, b0 = on && movie ? best : null;
  const vtext = !b0 ? '' : ck?.state === 'checking' ? `${ic('film')}Checking copies · ${Math.min(ck.of, ck.done + 1)} of ${ck.of}` : ck?.state === 'paused' && !b0.checked && b0.source === 'provider' ? `${ic('film')}${esc(b0.claim.res || 'Quality')} · not checked${ic('chevD')}` : '';
  const vpill = on ? (tc.pillShows() ? (vtext ? `<span class="pillbtn fx st-wait" tabindex="-1" data-act="version">${vtext}</span>` : `<span class="pillbtn fx" tabindex="-1" data-act="version">${tc.pillHtml()}</span>`) : '') : t.versions.length > 1 ? `<span class="pillbtn fx" tabindex="-1" data-act="version">${ic('film')}${esc(versionLabel(ver))} ${ic('chevD')}</span>` : '';
  const subsPill = ts ? ts.pillHtml({ slotTaken: !!taken }) : `<span class="pillbtn fx st-wait" tabindex="-1" data-act="subs">${ic('cc')}Subtitles: looking…</span>`;
  const pills = `${vpill}${subsPill}${slot ? `<span class="st-side">${slot}</span>` : ''}`;
  const wcap = wait ? '<span class="ad-wcap"><span class="ad-wlead">Looking for a better copy · </span><b>OK</b> plays this one now · <b>Back</b> stops</span>' : movie && on && best?.notReady && tc.onlyDownload() ? `<span class="ad-wcap">${tc.downloading() ? 'Your debrid service is fetching it<span class="ad-wlead"> · it plays when it\'s there</span>' : 'It goes to your debrid service first<span class="ad-wlead">, then plays from here</span>'}</span>` : '';
  const backdrop = d.backdrop || t.poster;
  let below = '';
  if (movie) {
    const more = moreRow();
    moreShift = same ? el.querySelector('.track[data-more]')?.style.transform || '' : '';
    const at = who.length ? 544 : 366;   // (under the people: a line at the bottom of the screen says it is there)
    below = whoRow(WHO_Y, whoShift) + (more.length ? `${who.length ? cue('More like this') : ''}<div class="abs rowtitle" style="left:48px;top:${at}px;font-size:20px">More like this</div><div class="rail abs" data-low style="top:${at + 34}px;left:0;right:0"><div class="track" data-row data-more${moreShift ? ` style="transform:${moreShift}"` : ''}>${more.map((x, i) => wideCard(x, i)).join('')}</div></div>` : '');
    el._more = more;
  } else if (seasonsList().length) {
    const all = seasonsList();
    // a redraw (copies or progress arriving) draws the rows where they already are: drawn at the start and slid back,
    // the episode row shook left and right
    epsShift = same ? el.querySelector('.track[data-eps]')?.style.transform || '' : ''; seasShift = same ? el.querySelector('.seas-in')?.style.transform || '' : '';
    const r = seriesResume();
    if (!season || !all.some((s) => s.n === season)) season = r?.ep.season || all[0].n;
    const s = all.find((x) => x.n === season);
    const fe = epFocus && s.eps.includes(epFocus) ? epFocus : r?.ep && s.eps.includes(r.ep) ? r.ep : s.eps[0];
    const eps = s.eps.map((e, i) => {
      const ep = epProgress(e), done = ep && (ep.done || ep.t >= ep.d * 0.94), part = inProgress(ep);
      const len = notOut(e) ? `Out ${new Date(e._row.soon).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}` : part ? leftText(ep.d - ep.t) : epLen(e.duration);
      return `<div class="ep fx${done ? ' done' : ''}${notOut(e) ? ' soon' : ''}" tabindex="-1" data-ep="${i}" data-key="ep:${esc(e.season)}:${esc(e.ep)}:${esc(e.id)}"><div class="th"><div class="art">${img(e.still || t.poster)}</div><span class="num">${e.ep}</span>${done ? `<span class="chk">${ic('check')}</span>` : ''}${part ? `<div class="prog flush"><i style="width:${Math.min(100, (ep.t / ep.d) * 100)}%"></i></div>` : ''}</div><div class="eb"><b>${esc(epName(e) || `Episode ${e.ep}`)}</b><span>${esc(len)}</span></div></div>`;
    }).join('');
    // (many seasons: the chips slide so the focused one stays on screen, see placeTracks)
    below = `<div class="abs seas" data-row data-entry=".sel" style="left:48px;right:48px;top:264px;clip-path:inset(-12px -12px -12px -8px)"><div class="seas-in" style="display:flex;gap:8px;transition:transform 200ms var(--a-ease)${seasShift ? `;transform:${seasShift}` : ''}">${all.map((x) => `<span class="chip lg fx${x.n === season ? ' sel' : ''}" tabindex="-1" data-season="${esc(x.n)}">${esc(seasonName(x.n))}</span>`).join('')}<span class="t-cap" style="align-self:center;margin-left:8px;white-space:nowrap">${s.eps.length} episode${s.eps.length > 1 ? 's' : ''}</span></div></div>
      <div class="rail abs" style="top:308px;left:0;right:0"><div class="track" data-row data-eps data-entry='[data-ep="${s.eps.indexOf(fe)}"]' style="gap:24px${epsShift ? `;transform:${epsShift}` : ''}">${eps}</div></div>
      <div class="abs epsyn" data-syn style="left:48px;top:469px;width:864px">${synLine(fe)}</div>${who.length ? cue(`<span class="fs">${facesHtml(who)}</span><span class="tx">${esc(castLine(who))}</span>`, ' d-cast') : ''}${whoRow(544, whoShift)}`;
  } else if (info?.error) below = `<div class="abs t-body" style="left:48px;top:300px">${esc(info.error)}</div>`;
  else if (!movie) below = `<div class="abs t-cap" style="left:48px;top:300px">Loading episodes…</div>`;
  setHtml(el, `<div class="d-back"><div class="art">${img(backdrop, 1280)}</div><div class="d-scrim"></div></div><div class="d-scrim2"${movie ? '' : ' style="height:300px"'}></div><div class="pn-stick ellipsis">${esc(t.name)}</div><div class="d-page"${low ? ` style="transform:translateY(${-low}px)"` : ''}>
<div class="d-col"${movie ? '' : ' style="top:32px"'}>
  <div class="t-label t-2">${eyebrow}</div>
  <div class="t-display clamp2" data-ttl style="margin-top:6px">${esc(t.name)}</div>
  <div class="metaline" style="margin-top:10px">${meta}${meta && tags ? dot : ''}${tags}</div>
  ${d.plot ? `<div data-row style="margin-top:12px"><div class="t-body clamp2 plotfx" data-plot data-act="about" style="width:460px">${esc(d.plot)}</div></div>` : `<div class="t-body" style="margin-top:12px;color:var(--a-text-3)">${info ? (movie && info.error ? esc(info.error) : '') : 'Loading details…'}</div>`}
  ${movie && credits ? `<div class="t-cap ellipsis" style="margin-top:8px;width:500px">${credits}</div>` : ''}
  ${nothing ? `<div class="t-body" style="margin-top:8px;width:640px;color:var(--a-text-2)">${esc(nothing)}</div>` : ''}
  <div class="row-flex" data-row style="gap:20px;margin-top:${movie ? 20 : 16}px;height:44px;padding-left:2px">${play}<span class="btn2 fx" tabindex="-1" data-act="save">${ic(saved ? 'check' : 'saved')}${saved ? 'Saved' : 'Save'}</span>${tr.length ? `<span class="btn2 fx" tabindex="-1" data-act="trailer">${ic('trailer')}<span>${trailerLabel(tr).replace(/^(Final s|S)eason /, (m, f) => `<i class="d-sn">${m}</i><i class="d-s">${f === 'S' ? 'S' : 'Final '}</i>`)}</span></span>` : ''}${wcap}${movie ? '' : `${seriesPill()}${subsPill}`}</div>
  ${movie ? `<div class="row-flex" data-row style="gap:10px;margin-top:12px;height:36px;width:864px">${pills}</div>` : ''}
</div>${below}</div>`);
  fitCol(movie);
  placeTracks();
  drawnFor = `${t.kind}:${t.id}:${season}`;
}
let drawnFor = '', drawnTitle = null;
// stremio:///detail links from add-ons (Watch Next) are cards in More like this: at most 10, the title itself and
// duplicates dropped, each opening airglow's own page for that id (SPEC 5.6). Their details come once, then a redraw.
function withDetailLinks(more) {
  const ds = tc?.active ? tc.details() : [];
  if (!ds.length) return more;
  const key = ds.map((d) => d.id).join();
  if (el._dlKey !== key) {
    el._dlKey = key; el._dl = [];
    const mine = t;
    Promise.all(ds.map((d) => AD.meta(d.type, d.id))).then((ms) => {
      if (t !== mine) return;
      el._dl = ms.filter(Boolean).map((m) => ({ kind: m.type === 'series' ? 'series' : 'movie', key: m.id, id: m.id, name: m.name, poster: m.background || m.poster, year: m.year ? String(m.year) : '', versions: [], _qs: new Set(), _langs: new Set(), _genres: m.genres, addon: { type: m.type } }));
      if (el._dl.length) draw();
    });
  }
  const names = new Set(el._dl.map((x) => x.name.toLowerCase()));
  return [...el._dl, ...more.filter((x) => !names.has(String(x.name).toLowerCase()))].slice(0, 10);
}
// A title only add-ons have (SPEC 5.7): its details from the first add-on with meta for its id (4.3)
async function addonInfo(t) {
  const m = await AD.meta(t.addon.type || t.kind, t.id);
  if (!m) return { error: 'No details for this title', seasons: [] };
  const mins = m.runtime;
  if (m.genres?.length && !t._genres?.length) t._genres = m.genres;
  if (m.imdbRating && !t._ir) t._ir = parseFloat(m.imdbRating) || 0;
  return { plot: m.description, genre: m.genres.join(', '), cast: m.cast.join(', '), director: m.director.join(', '), year: m.year ? String(m.year) : '', duration: mins ? (mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`) : '', rating: m.imdbRating, tmdb: m.moviedb || 0, backdrop: m.background || m.poster, seasons: [], from: m.from };
}
// A copy's resume point: the provider version's, or (an add-on copy played before) the title's IMDb key (SPEC 8.3)
// (a film part-watched in one copy resumes that copy, even when the checks now rank another first: SPEC 5.4, a check
// changes the default for the next fresh Play)
const resumeVer = () => (t.versions || []).map((v) => [v, progressOf(v)]).filter(([, x]) => inProgress(x)).sort((a, b) => b[1].at - a[1].at)[0]?.[0] || null;
function resumePoint() {
  const rv = resumeVer() || ver;
  const a = rv ? progressOf(rv) : null;
  const id = tc?.match?.id || (t.addon ? t.id : '');
  const b = id ? progressOf({ kind: 'movie', id }) : null;
  return a && b ? (a.at >= b.at ? a : b) : a || b;
}
// the wait's countdown ring (RANKING.md 3.2): the remaining share of 4 s
function ringSvg(w) {
  const f = Math.max(0, Math.min(1, (w.until - Date.now()) / 4000)), c = 2 * Math.PI * 9;
  return `<svg class="ad-ring" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9" fill="none" stroke="rgba(20,16,31,.25)" stroke-width="3"/><circle cx="11" cy="11" r="9" fill="none" stroke="var(--a-ink)" stroke-width="3" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 11 11)" stroke-linecap="round"/></svg>`;
}
const playRow = () => { const r = info && episodes().length ? seriesResume() : null; return r ? rowOf.get(r.ep) || { prov: r.ep, season: r.ep.season, ep: r.ep.ep, name: r.ep.name, vid: null } : null; };
// a series: the pill names the copy for the episode Play would play (· S3 · E4)
function seriesPill() {
  if (!tc?.active || !tc.eps) return '';
  const row = playRow(); if (!row) return '';
  if (row.vid) tc.askEpisode(row);
  const list = tc.episodeCopies(row);
  if (!(list.length >= 2 || (list.length === 1 && tc.episodeAsking(row).length))) return '';
  return `<span class="pillbtn fx" tabindex="-1" data-act="version">${tc.pillHtml(list[0], list.length, ` · S${row.season} · E${row.ep}`)}</span>`;
}
// the focused episode's one line: its name and plot, its best copy at the right (SPEC 5.8)
function synLine(e) {
  const row = rowOf.get(e), best = row && tc?.active ? tc.episodeCopies(row)[0] : null;
  const right = best && best.source !== 'provider' ? `<span class="ad-r">${esc([best.notReady ? 'Download' : '', best.claim.res, best.claim.dv ? 'Dolby Vision' : best.claim.hdr ? 'HDR10' : ''].filter(Boolean).join(' ') || 'Copy')} · ${esc(best.source)}</span>` : row?.soon ? `<span class="ad-r">Not out yet</span>` : '';
  const subs = ts?.epText(e) || '';
  return `${right}<b>${epLine(e)}</b>${subs ? `${dot}${esc(subs)}` : ''}${e.plot ? `${dot}${esc(e.plot)}` : ''}`;
}
// The text column never runs into what's below it (More like this for a film, the seasons for a series): a long plot
// goes to one line, then a long title gets smaller, and the last few pixels move the row below down a little.
// The whole description, with the credits and facts the page has no room for. ▲▼ scroll it when it's long.
function aboutSheet() {
  const d = info || {}, movie = t.kind === 'movie';
  const genres = t._genres?.length ? t._genres : d.genre ? String(d.genre).split(/[,/]/).map((x) => x.trim()).filter(Boolean) : [];
  const facts = [d.year || t.year, movie ? d.duration : d.seasons?.length ? `${d.seasons.length} season${d.seasons.length > 1 ? 's' : ''}` : '', t._ir ? `IMDb ${t._ir.toFixed(1)}` : d.rating ? `Rated ${d.rating}` : ''].filter(Boolean).map(esc).join(dot);
  const part = (h, v) => (v ? `<div class="sec">${h}</div><div class="t-body" style="color:var(--a-text-2)">${esc(v)}</div>` : '');
  readSheet(esc(t.name), facts, `<div class="t-body" style="white-space:pre-line">${esc(d.plot || 'No description from your provider.')}</div>
      ${part('Genres', genres.join(' · '))}${part('Directed by', d.director)}${part('Cast', d.cast)}${tc?.infoLines().length ? part('From add-ons', tc.infoLines().join(' · ')) : ''}`);
}
// The button row, when it would pass the safe edge, gives up words one step at a time: the Version pill's tail ("best of 2",
// still in its Copies menu); the episode, which Play names, and the copy's source, which the line under the episodes names;
// "web" or "Blu-ray"; some room between the buttons; "Dolby Vision" and "Season 5" become DV and S5; what's after 4K; the word
// Subtitles; last where Watch again starts. (907: the focus ring needs the rest)
export function fitRow(row) {
  const steps = ['tight', 'short', 'kind', 'close', 'abbr', 'bare', 'tighter', 'least'];
  row.classList.remove(...steps);
  for (const s of steps) if (row.lastElementChild?.getBoundingClientRect().right > 907) row.classList.add(s);
}
function fitCol(movie) {
  const col = el.querySelector('.d-col');
  if (col?.querySelector('.row-flex')) fitRow(col.querySelector('.row-flex'));
  const below = movie && who.length ? [] : movie ? [...el.querySelectorAll('.rowtitle, .rail')] : [...el.querySelectorAll('.seas, .rail, .epsyn')];
  if (!col || (!below.length && !(movie && who.length))) return;
  const limit = (movie ? 366 : 264) - (movie ? 14 : 12), room = movie ? 16 : 44;
  const bottom = () => col.offsetTop + col.offsetHeight;
  if (bottom() > limit) col.querySelector('[data-plot]')?.classList.add('clamp1');
  if (bottom() > limit) col.querySelector('[data-ttl]')?.classList.add('shrink');
  // a description that doesn't fit is reachable (▲ from the buttons): OK reads all of it
  const pl = col.querySelector('[data-plot]');
  if (pl) { const cut = pl.scrollHeight > pl.clientHeight + 2 || !!(info?.cast || info?.director); pl.classList.toggle('fx', cut); if (cut) pl.tabIndex = -1; else pl.removeAttribute('tabindex'); }
  const push = Math.max(0, Math.min(room, bottom() - limit));
  for (const b of below) { b.style.top = `${(b._top ??= parseFloat(b.style.top)) + push}px`; }
  // (pushed far, the episode's one-line summary under the row would run off the screen: it steps aside)
  const syn = el.querySelector('.epsyn');
  if (syn) syn.hidden = push > 24;
  const c = el.querySelector('.d-cue');
  fitLine(c?.querySelector('.tx'), who);
  if (!movie) { if (c) c.hidden = push > 2; return; }
  // a film's people stand under a column of any height: a tall one takes the line about the next row, then the bigger faces
  const h = el.querySelector('[data-who-h]'), r = el.querySelector('[data-who-r]');
  if (!h || !r) return;
  const y = Math.max(WHO_Y, bottom() + 14), small = y > 341;
  h.style.top = `${Math.min(y, 367)}px`; r.style.top = `${Math.min(y, 367) + (small ? 34 : 38)}px`;
  r.classList.toggle('pp-s', small);
  if (c) c.hidden = y > WHO_Y + 2;
}
function placeTracks() {
  const a = document.activeElement;
  el.querySelectorAll('.track').forEach((tr) => {
    // (the episode row starts scrolled to its entry: the episode you're on)
    const f = tr.contains(a) ? a : tr._mem?.isConnected ? tr._mem : tr.dataset.entry ? tr.querySelector(tr.dataset.entry) : null;
    const n = tr.children.length, w = tr.hasAttribute('data-eps') ? 224 : tr.hasAttribute('data-who') ? 140 : 222;
    // the focused card stays third from the left, but the row never slides past its last card
    const i = Math.min(f ? [...tr.children].indexOf(f) : 0, Math.max(2, n - Math.floor((864 + 24) / w) + 2));
    tr.style.transform = i > 2 ? `translateX(${-(i - 2) * w}px)` : '';
  });
  // a row that starts lower than the screen: the page slides up until it stands inside the safe area
  const rail = a?.closest?.('.rail[data-low]'), page = el.querySelector('.d-page');
  low = rail && el.contains(rail) ? Math.max(0, rail.offsetTop + rail.offsetHeight - 516) : 0;
  const wh = t?.kind === 'movie' && low && el.querySelector('[data-who-h]');
  if (wh) low = Math.max(low, wh.offsetTop - 71);   // (a film's people right under its name, as on a person's page)
  if (page) page.style.transform = low ? `translateY(${-low}px)` : '';
  for (const x of el.querySelectorAll('.d-col > *')) x.classList.toggle('gone', low > 0 && (t.kind === 'movie' || x.offsetTop + x.parentElement.offsetTop - low < 60));   // (nothing half over the safe edge, or under the title's own line)
  // a name or part too long for its card is written out beside the row's heading
  const seas = el.querySelector('.seas'); seas?.classList.toggle('gone', low > 0 && seas.offsetTop - low < 60);
  const pp = a?.closest?.('.pp'), now = el.querySelector('[data-who-h] .pn-now');
  if (now) now.textContent = pp && el.contains(pp) && [...pp.querySelectorAll('b, small')].some(tooLong) ? [...pp.querySelectorAll('b, small')].map((x) => x.textContent).filter(Boolean).join(' · ') : '';
  el.classList.toggle('d-slid', low > 0);   // (the picture behind goes quiet under the text that slid over it)
  // the season chips slide sideways when there are more than fit
  const sin = el.querySelector('.seas-in');
  if (sin) {
    const c = sin.contains(a) ? a : sin.querySelector('.chip.sel');
    const shift = c ? Math.max(0, c.offsetLeft + c.offsetWidth - (864 - 120)) : 0;
    sin.style.transform = shift ? `translateX(${-shift}px)` : '';
  }
}

function play(restart) {
  cancelTrailer();
  ts?.beforePlay();
  if (t.kind === 'movie') {
    const rv = !restart && resumeVer();
    // (resuming a provider copy: with the other copies to hand over to when it fails, as Play has)
    if (rv && inProgress(resumePoint()) && progressOf(rv) === resumePoint() && !tc?.waiting()) { const c = tc?.active && tc.copies().find((x) => x.source === 'provider' && x.v === rv); return c ? tc.playThis(c) : playVod(rv); }
    if (tc?.active) { if (tc.waiting()) { tc.stopWait(); return tc.play({ now: true, restart }); } return tc.play({ restart }); }   // (OK during the wait plays the best so far)
    return playVod(ver, { restart });
  }
  const r = seriesResume();
  if (r) playEpisode(r.ep);
}
// An episode: the provider's, or the best copy of it from every source (SPEC 5.8). Not out yet: its date.
function playEpisode(e) {
  cancelTrailer();
  if (notOut(e)) return toast(`${epName(e) || `Episode ${e.ep}`} isn't out yet`);
  ts?.beforePlay(e);
  const row = rowOf.get(e);
  const rows = episodes().map((x) => rowOf.get(x) || { prov: x, season: x.season, ep: x.ep, name: x.name, vid: null });
  if (tc?.active && row) { tc.askEpisode(row); if (tc.playEpisode(row, rows)) return; }
  if (e._row) return toast('No copy of this episode yet. Your add-ons are still looking');
  playVod(e, { queue: episodesFrom(episodes().filter((x) => !x._row), e) });
}
function versionSheet() {
  if (tc?.active) {
    const row = t.kind === 'series' ? playRow() : null;
    return copiesMenu(tc, { title: `Copies of ${t.name}${row ? ` · S${row.season} · E${row.ep}` : ''}`, row, which: row ? 'series' : 'film', onDone: () => { ver = defaultVersion(t); draw(); focus(el.querySelector('[data-act="version"]') || el.querySelector('[data-act="play"]')); } });
  }
  const vs = [...t.versions];
  radioMenu({
    title: 'Version', value: ver.id, style: 'left:48px;top:150px;width:520px',
    rows: vs.map((v) => ({ v: v.id, l: versionLabel(v), sub: v._title !== t.name ? v.name.slice(0, 28) : '' })),
    extra: '<div class="t-cap" style="padding:8px 8px 2px">Default: your language at the best quality. Remembered per title.</div>',
    onPick: (id) => { ver = vs.find((v) => v.id === id) || ver; pickVersion(t, ver); draw(); focus(el.querySelector('[data-act="version"]')); },
  });
}
// The Subtitles sheet, or "Which film is this?" when the pill asks (subtitles SPEC 4.4, 4.5)
function subsMenu() {
  ts?.sheet(() => { draw(); focus(el.querySelector('[data-act="subs"]') || el.querySelector('[data-act="play"]')); });
}

export default {
  name: 'detail',
  bar: false,
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act],[data-season],[data-ep],[data-pi],.wc');
      if (!b || !t) return;
      if (b.dataset.pi) return openPerson(who[+b.dataset.pi]);
      if (b.dataset.season) { season = b.dataset.season; epFocus = null; draw(); focus(el.querySelector(`[data-season="${CSS.escape(season)}"]`)); return; }
      if (b.dataset.ep != null) { const s = seasonsList().find((x) => x.n === season); return playEpisode(s.eps[+b.dataset.ep]); }
      if (b.classList.contains('wc')) { const x = el._more?.[+b.dataset.i]; if (x?._it) SH.openItem(x._it); else if (x) openDetail(x); return; }
      const act = b.dataset.act;
      if (act === 'play') play(false);
      else if (act === 'again') { tc?.lookAgain(); draw(); focus(el.querySelector('[data-act="wait"]') || el.querySelector('.btn')); }
      else if (act === 'restart') play(true);
      else if (act === 'save') { const on = toggleFav(t); toast(on ? `Saved ${t.name}` : `Removed ${t.name} from Saved`); draw(); focus(el.querySelector('[data-act="save"]')); }
      else if (act === 'trailer') { if (Date.now() - trailerAt < 600) return; const mine = t; if (tc?.stopWait()) { draw(); focus(el.querySelector('[data-act="trailer"]')); } openTrailer({ name: t.name, year: t.year || info?.year, kind: t.kind, get: trailers, here: () => t === mine && !el.hidden }); }
      else if (act === 'version') versionSheet();
      else if (act === 'subs') subsMenu();
      else if (act === 'about') aboutSheet();
    });
    root.addEventListener('tvfocus', (e) => {
      placeTracks();
      const pp = e.target.closest('.pp');
      if (pp) whoAt = pp.dataset.key;
      const ep = e.target.closest('.ep');
      if (ep && info) {
        const s = seasonsList().find((x) => x.n === season);
        epFocus = s.eps[+ep.dataset.ep];
        const syn = el.querySelector('[data-syn]');
        if (syn) syn.innerHTML = synLine(epFocus);
        // an episode's copies are asked for once it has had focus for 1 s (SPEC 5.4)
        clearTimeout(epT);
        const row = rowOf.get(epFocus), was = epFocus;
        if (row?.vid && tc?.active) epT = setTimeout(() => { if (epFocus === was && !el.hidden) { tc.askEpisode(row); } }, 1000);
        ts?.focusEp(epFocus);   // (its subtitles, after the same 1 s)
      }
    });
    on('progress', () => { if (!el.hidden) draw(); });
    on('copies', () => { if (!el.hidden) draw(); });
    // the match changed (a check's length made it Sure or dropped it, his pick): the copies and subtitles follow
    on('imdb', (k) => { if (!el.hidden && t && k === `${t.kind}:${t.key || t.id}`) tc?.rematch(info || {}); });   // (imdb.js's own key)
  },
  // Back while Play waits stops the wait (RANKING.md 3.2)
  back() { if (tc?.waiting()) { tc.stopWait(); draw(); focus(el.querySelector('[data-act="play"]')); return true; } return false; },
  leave() { tc?.stopWait(); ts?.leave(); },
  async enter(root, params, { fresh }) {
    if (params.title && (fresh || params.title !== t)) {
      t = params.title; ver = t.versions?.length ? defaultVersion(t) : null; season = null; epFocus = null;
      tc?.destroy(); ts?.destroy();
      tc = titleCopies(t, (x, why) => {
        if (!tc || x !== tc) return;
        const w = tc.waiting(), b = el.querySelector('[data-act="play"]');
        if (why === 'tick' && w && b && !el.hidden) { b.innerHTML = `${ringSvg(w)}Playing in ${w.left()} s`; return; }
        if (t.kind === 'movie') { const bb = tc.best(); ver = bb?.source === 'provider' ? bb.v : t.versions.length ? defaultVersion(t) : null; }
        ts?.sync();
        if (!el.hidden) draw();
      });
      const myTc = tc;
      ts = titleSubs(t, tc, { playEp: () => (info && !info.error && episodes().length ? seriesResume()?.ep || null : null), onChange: () => { if (tc === myTc && !el.hidden) draw(); } });
      // Details seen this session are kept (Back through More like this doesn't load each page again, and the router
      // can put focus back on the card you opened).
      const ck = `${t.kind}:${t.id}:${ver?.id || ''}`;
      info = infoCache.get(ck) || null;
      const mine = ++my;
      draw();
      if (info) { tc.start(info); ts.open(info); return; }
      try {
        const d = t.addon ? await addonInfo(t) : t.kind === 'movie' ? await S.src.movieInfo(ver) : await S.src.seriesInfo({ id: t.id, name: t.name, poster: t.poster });
        if (mine !== my) return;
        info = AD.englishInfo(d);   // (the owner's rule: descriptions in English, or none)
        infoCache.set(ck, info);
        if (!info.plot && !info.error) { const mi = info; AD.englishPlot(t.kind === 'movie' ? 'movie' : 'series', { name: t.name, year: +(d.year || t.year) || 0, imdb: String(t.id).startsWith('tt') ? String(t.id).split(':')[0] : '' }).then((p) => { if (p && info === mi) { mi.plot = p; if (!el.hidden) draw(); } }); }   // (none in English: Cinemeta's or TMDB's)
        if (infoCache.size > 30) infoCache.delete(infoCache.keys().next().value);
      } catch (e) { if (mine !== my) return; info = { error: e.message, seasons: [] }; }
      tc.start(info);
      ts.open(info);
      const inside = root.contains(document.activeElement);
      draw();   // (keeps focus on the same control)
      if (!inside || !root.contains(document.activeElement)) focus(root.querySelector('[data-act="play"]') || root.querySelector('.btn'));
    } else { ts?.open(info || {}); draw(); }
  },
  entry: (root) => root.querySelector('[data-act="play"]') || root.querySelector('.btn'),
};
