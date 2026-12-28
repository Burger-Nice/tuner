// Search: a 6 x 6 keyboard on the left, results on the right, updated after every letter (▶ from the keyboard's right
// edge goes into them, ◀ from them comes back). After two letters a row of
// completed titles sits between the field and the keyboard (▲ from the top key row), so most searches end there.
// Matching is word-prefix only and ignores accents and punctuation ("spiderman" finds Spider-Man).
import { cardArt } from '../startart.js';
import { esc, ic, dot, logo, setHtml, hm, sized, initials } from '../util.js';
import { chName } from '../names.js';
import { S, on, emit, store, progressOf, inProgress } from '../state.js';
import { catalog, ensure, searchAll, defaultVersion, browse } from '../catalog.js';
import { guideNow, onNow } from '../guide.js';
import { poster } from '../cards.js';
import { playLive, playVod, watching } from '../player.js';
import { push, go, current } from '../router.js';
import { focus } from '../focus.js';
import { openDetail, playMasked } from '../actions.js';
import { videoMask, programmeView } from '../catchup.js';
import { ringFor, ringName } from '../ring.js';
import * as AD from '../addons.js';
import { providerByImdb, anyStreamAddon } from '../imdb.js';
import { noProvider, WORDS } from '../noprov.js';
import { addWays, tmdbKeyScreen } from './addons.js';
import { openPerson } from './person.js';
import { initials as twoLetters } from '../people.js';
import * as F from '../findpeople.js';
import { SPIN } from '../ui.js';

const KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
let el, q = '', keptAt = 0, res = null;
// scope: 'all' | 'movie' | 'series' | 'who' (actors and directors) | 'live' (the chips over the results; Movies and Series open it scoped); from: the
// tab that opened it scoped (Back from the keyboard returns there)
let scope = 'all', from = null;
const SCOPES = [['all', 'All'], ['movie', 'Movies'], ['series', 'Series'], ['who', 'People'], ['live', 'Channels']];
const PH = { get all() { return !noProvider() ? 'Movies, series, actors, channels' : anyStreamAddon() ? 'Search teams, films, actors' : WORDS.searchNone[1]; }, movie: 'Search movies', series: 'Search series', who: 'Search actors, directors', live: 'Search channels' };
// From add-ons (design/ui-v1/addons/SPEC.md 6): every enabled catalog with a search extra, after 3 letters and a 600 ms
// pause, one request each. { q, asks: [{ a, c, state: 'asking' | 'done' | 'failed', metas }], items }
let ads = null, adT = 0;
// Actors and directors (design/ui-v1/people/SPEC.md "In Search")
let late = 0, stand = { q: '', at: '', done: false };   // (where the people stand is settled once a search: when the add-ons have answered too, or haven't for a second)
const people = F.finder(() => { late = Date.now() + 1000; setTimeout(() => { if (!stand.done && current() === 'search') draw(); }, 1050); draw(); });
const faceOf = (p, big) => `<div class="s-ph${big ? ' big' : ''}"><i>${esc(twoLetters(p.name))}</i>${p.photo ? `<img src="${esc(p.photo)}" alt="" onerror="this.remove()">` : ''}</div>`;
const known = (p, room = 46) => [p.job, F.titles(p, room)].filter(Boolean).map(esc).join(dot);
const pid = (p) => `h:${p.tmdb || p.name}`;
const personRow = (p) => `<div class="rrow fx s-pp" tabindex="-1" data-res="${esc(pid(p))}">${faceOf(p)}<div class="grow" style="min-width:0"><div class="t-sub ellipsis">${esc(p.name)}</div><div class="t-cap ellipsis">${known(p)}</div></div></div>`;
function askAddons() {
  clearTimeout(adT);
  const qq = q.trim();
  if (qq.length < 3 || !AD.searchCatalogs().length) { ads = null; return; }
  if (ads?.q === qq) return;
  adT = setTimeout(async () => {
    const st = { q: qq, asks: AD.searchCatalogs().map((x) => ({ ...x, state: 'asking', metas: [] })), items: [] };
    ads = st; draw();
    const provM = await providerByImdb('movie'), provS = await providerByImdb('series');
    await Promise.all(st.asks.map(async (x) => {
      try { x.metas = await AD.catalogPage(x.a, x.c, { search: qq }); x.state = 'done'; } catch { x.state = 'failed'; }
      if (ads !== st) return;
      // left out: titles not out yet, titles the provider has (they stay in the provider's block)
      const now = Date.now(), yr = new Date().getFullYear(), seen = new Set(st.items.map((i) => i.id));
      for (const m of x.metas) {
        if (seen.has(m.id) || (m.year && m.year > yr) || (m.released && Date.parse(m.released) > now)) continue;
        if ((m.type === 'series' ? provS : provM).has(m.id)) continue;
        if (videoMask({ kind: 'movie', id: m.id, name: m.name })) continue;   // (the shield: SPEC 10)
        seen.add(m.id); st.items.push({ ...m, from: AD.label(x.a) });
      }
      draw();
    }));
  }, 600);
}
const adTitle = (m) => ({ kind: m.type === 'series' ? 'series' : 'movie', key: m.id, id: m.id, name: m.name, poster: m.poster, year: m.year ? String(m.year) : '', versions: [], _qs: new Set(), _langs: new Set(), _genres: m.genres || [], _ir: parseFloat(m.imdbRating) || 0, addon: { type: m.type } });
function addonBlock(skip = '') {
  if (!ads) return '';
  const asking = ads.asks.filter((x) => x.state === 'asking'), failed = ads.asks.filter((x) => x.state === 'failed');
  const who = [...new Set(ads.asks.map((x) => AD.label(x.a)))].join(', ');
  if (!asking.length && !ads.items.length && !failed.length) return '';   // no results: no heading
  const mini = (m) => `<div class="mini2" style="height:40px;width:28px"><div class="art">${m.poster ? `<img src="${esc(sized(m.poster, 92))}" alt="">` : ''}</div></div>`;
  const shown = F.byName(q, ads.items).filter((m) => m.id !== skip && (scope === 'all' || (scope === 'series') === (m.type === 'series'))).slice(0, scope === 'all' ? 12 : 40);
  if ((scope !== 'all' || (skip && !failed.length)) && !shown.length && !asking.length) return '';
  const cap = asking.length && !ads.items.length ? `${SPIN}${esc(who)}…` : failed.length && !ads.items.length ? `${esc([...new Set(failed.map((x) => AD.label(x.a)))].join(', '))} didn't answer` : `${esc(who)}${shown.length > 2 ? `${dot}${shown.length - 2} more below` : ''}`;
  return `<div class="ad-rh t-label">From add-ons<small style="display:inline-flex;align-items:center;gap:6px">${cap}</small></div>${shown.map((m) => `<div class="rrow fx" tabindex="-1" data-res="a:${esc(m.type === 'series' ? 'series' : 'movie')}:${esc(m.id)}">${mini(m)}<div class="grow" style="min-width:0"><div class="t-sub ellipsis">${esc(m.name)}</div><div class="t-cap ellipsis">${m.type === 'series' ? 'Series' : 'Movie'}${m.year ? dot + esc(m.releaseInfo && m.type === 'series' ? m.releaseInfo : m.year) : ''}${m.director?.[0] ? dot + esc(m.director[0]) : m.genres?.[0] ? dot + esc(m.genres[0]) : ''}</div></div></div>`).join('')}`;
}
const recentKey = 'searchRecent';

const trending = () => (catalog.movie?._sorted?.popular || (catalog.movie?.titles ? browse('movie', { sort: 'popular', f: {}, langFirst: false }) : [])).slice(0, 4);
// films and series still on their way (the big lists load after you stay or type): not "no results" yet
const bigLoad = { failed: {} };
// Nothing to look through yet (no provider, no add-on that plays): what brings it, never "check the spelling"
function missing() {
  const live = !noProvider(), films = anyStreamAddon();
  if (live) return '';
  return `<div class="state" style="margin-top:0;width:340px"><div class="st-strip">${films ? cardArt.hubtv() : cardArt.hubfilms()}</div><b>${films ? 'Teams, films and series' : WORDS.searchNone[0]}</b><p>${films ? WORDS.search : WORDS.searchText}</p><div data-row class="s-none" style="display:flex;justify-content:center;gap:12px">${films ? '' : `<span class="btn2 sm fx" tabindex="-1" data-act="addons">${WORDS.setShort}</span>`}<span class="btn2 sm fx" tabindex="-1" data-act="addprov">${WORDS.addTv}</span></div></div>`;
}
function results() {
  if (!q.trim()) {
    const recent = store.get(recentKey, []);
    const trend = trending();
    return `${recent.length ? `<div class="t-label" style="margin-bottom:10px">Recent</div><div class="chips" data-row>${recent.map((r) => (r.name ? `<span class="chip lg fx" tabindex="-1" data-rwho="${esc(r.tmdb || r.name)}">${faceOf(r)}${esc(r.name)}</span>` : `<span class="chip lg fx" tabindex="-1" data-recent="${esc(r)}">${ic('clock')}${esc(r)}</span>`)).join('')}<span class="chip lg fx s-clr" tabindex="-1" data-act="clearrec">Clear</span></div>` : ''}
      ${trend.length ? `<div class="t-label" style="margin:${recent.length ? 24 : 0}px 0 10px">Trending</div><div class="rail" style="padding:0;gap:16px;margin:0"><div class="track" data-row style="gap:16px">${trend.map((t, i) => poster(t, 'tr' + i, { sm: true })).join('')}</div></div>` : missing() || '<div class="t-body">Type a movie, series, actor, director, team, channel or programme.</div>'}`;
  }
  res = searchAll(q, 100);
  // under the spoiler shield, a hidden game's videos read airglow's name (catch-up 5.8): no poster, no year or rating
  res.movie = res.movie.map((t) => { const mk = videoMask(t); return mk ? { ...t, name: mk.title, poster: '', year: mk.kind === 'game' ? mk.meta : 'Name hidden', _genres: [], _q: '', versions: [t.versions?.[0] || t] } : t; });
  const onTv = [];
  const words = window.Titles.norm(q).split(' ').filter(Boolean);
  const matches = (s) => { const n = ' ' + window.Titles.norm(s); return words.every((w) => n.includes(' ' + w)); };
  for (const ch of catalog.live?.items || []) {
    if (onTv.length >= (scope === 'live' ? 12 : 3)) break;
    const p = onNow(guideNow(ch));
    if (p && !ch._sep && matches(p.title)) onTv.push({ ch, p });
  }
  let adb = addonBlock();
  // (the counts take in the add-ons' titles too: Series 1 when Dune Prophecy comes from Cinemeta)
  const adN = (k) => (ads?.items || []).filter((m) => (k === 'series') === (m.type === 'series')).length;
  const ppl = people.now(q, ads?.items);
  const n = { who: ppl.list.length, movie: res.movie.length + adN('movie'), series: res.series.length + adN('series'), live: res.live.length + onTv.length };
  const many = (k) => (n[k] >= 100 ? '99+' : String(n[k]));
  // the chips: what the results show (◀ ▶ on them; Down goes into the list)
  const askedAll = !ppl.asking && !F.trouble(ppl);   // (a count only of people that were looked up)
  const chips = `<div class="chips s-scope" data-row data-exit>${SCOPES.map(([k, l]) => `<span class="chip fx${k === scope ? ' sel' : n[k] === 0 && (k !== 'who' || askedAll) ? ' nil' : ''}" tabindex="-1" data-scope="${k}">${l}${k === 'who' && ppl.asking && !n.who ? SPIN : k === 'all' || (k === 'who' && !n.who && !askedAll) ? '' : `<small>${many(k)}</small>`}</span>`).join('')}</div>`;
  // (no poster: the title's initials on a lighter tile, never an empty gap)
  const noArt = (t, px) => `<div class="art" style="background:var(--a-surface-3);display:grid;place-items:center;color:var(--a-text-2);font:700 ${px}px/1 var(--a-font-display)">${esc(initials(t.name || ''))}</div>`;
  const mini = (t) => `<div class="mini2" style="height:40px;width:28px">${t.poster ? `<div class="art"><img src="${esc(sized(t.poster, 92))}" alt=""></div>` : noArt(t, 11)}</div>`;
  const titleRow = (t) => `<div class="rrow fx" tabindex="-1" data-res="t:${t.kind}:${t.id}">${mini(t)}<div class="grow" style="min-width:0"><div class="t-sub ellipsis">${esc(t.name)}</div><div class="t-cap">${t.kind === 'movie' ? 'Movie' : 'Series'}${t.year ? dot + esc(t.year) : ''}${t._genres?.[0] ? dot + esc(t._genres[0]) : ''}</div></div></div>`;
  const progRow = ({ ch, p }) => `<div class="rrow fx" tabindex="-1" data-res="c:${ch.id}">${logo(ch.logo, chName(ch), 'sm')}<div class="grow" style="min-width:0"><div class="t-sub ellipsis">${esc(programmeView(ch, p).title)}</div><div class="t-cap ellipsis">${esc(chName(ch))}${dot}${hm(p.start)} to ${hm(p.end)}</div></div></div>`;
  const chRow = (ch) => `<div class="rrow fx" tabindex="-1" data-res="c:${ch.id}">${logo(ch.logo, chName(ch), 'sm')}<div class="grow" style="min-width:0"><div class="t-sub ellipsis">${esc(chName(ch))}</div><div class="t-cap">Channel ${ch.num}</div></div></div>`;
  const moreRow = (k, label, seen) => `<div class="rrow fx s-more" tabindex="-1" data-scope="${k}"${seen ? ` data-seen="${seen}"` : ''}><span class="grow t-sub">${label}</span>${ic('chevR')}</div>`;
  const head = (t, top = 14) => `<div class="t-label" style="margin:${top}px 0 8px">${t}</div>`;
  const waiting = (scope === 'live' ? [] : scope === 'all' ? ['movie', 'series'] : [scope]).filter((k) => !catalog[k]);
  const none = (what) => waiting.length ? `<div class="state" style="margin-top:34px;width:340px"><div class="ico">${waiting.some((k) => bigLoad.failed[k]) ? ic('wifiOff') : SPIN}</div><b>${waiting.some((k) => bigLoad.failed[k]) ? `${waiting.length > 1 ? 'Movies and series' : waiting[0] === 'movie' ? 'Movies' : 'Series'} didn’t load` : `Looking through ${waiting.length > 1 ? 'movies and series' : waiting[0] === 'movie' ? 'movies' : 'series'}…`}</b><p>${waiting.some((k) => bigLoad.failed[k]) ? 'The provider didn’t answer. Search again in a moment.' : 'Results show as soon as the list is here.'}</p></div>`
    : missing() ? missing()
    : `<div class="state" style="margin-top:34px"><div class="ico">${ic('search')}</div><b style="overflow-wrap:anywhere">No ${what} for “${esc(q.length > 24 ? q.slice(0, 23) + '…' : q)}”</b><p>Check the spelling, or try fewer letters.</p><div data-row class="s-none" style="display:flex;flex-wrap:wrap;justify-content:center;gap:12px">${scope !== 'all' ? '<span class="btn2 sm fx" tabindex="-1" data-scope="all">Search everything</span>' : ''}<span class="btn2 sm fx" tabindex="-1" data-act="clear">Clear</span></div></div>`;
  // people that couldn't be looked up: why, and what helps
  const noPeople = () => {
    const [b, t, btn] = F.why(q.trim(), ppl, scope === 'all'), tr = btn && F.trouble(ppl);
    return `<div class="state s-why" style="margin-top:34px;width:340px"><div class="ico">${ppl.asking ? SPIN : ic(tr ? 'user' : 'search')}</div><b style="overflow-wrap:anywhere">${esc(b)}</b><p>${esc(t)}</p><div data-row class="s-none" style="display:flex;justify-content:center;gap:12px">${btn ? `<span class="btn sm fx" tabindex="-1" data-act="${tr === 'failed' ? 'askppl' : 'addkey'}">${btn}</span>` : ''}${scope === 'who' && n.movie + n.series + n.live ? '<span class="btn2 sm fx" tabindex="-1" data-scope="all">Search everything</span>' : '<span class="btn2 sm fx" tabindex="-1" data-act="clear">Clear</span>'}</div></div>`;
  };
  const start = chips + '<div data-col class="s-list">';
  let html = start;
  if (scope === 'movie' || scope === 'series') {
    const list = res[scope];
    if (!list.length && !adb) return `${chips}${none(scope === 'movie' ? 'movies' : 'series')}`;
    if (list.length) html += head(`${scope === 'movie' ? 'Movies' : 'Series'} · ${many(scope)}`, 4) + list.map(titleRow).join('');
    return html + adb + '</div>';
  }
  if (scope === 'who') {
    if (ppl.list.length) return html + head(F.title(ppl.list), 4) + ppl.list.map(personRow).join('') + '</div>';
    if (ppl.asking && !ppl.failed) return `${chips}<div class="state" style="margin-top:34px;width:340px"><div class="ico">${SPIN}</div><b>Looking for people…</b></div>`;
    return `${chips}${noPeople()}`;
  }
  if (scope === 'live') {
    if (!onTv.length && !res.live.length) return `${chips}${none('channels or programmes')}`;
    if (onTv.length) html += head('On now', 4) + onTv.map(progRow).join('');
    const chans = res.live.filter((c) => !onTv.some((o) => o.ch === c)).slice(0, 60);
    if (chans.length) html += head('Channels', onTv.length ? 14 : 4) + chans.map(chRow).join('');
    return html + '</div>';
  }
  const names = [...res.movie, ...res.series, ...(ads?.items || [])].map((t) => t.name).concat(res.live.map(chName), onTv.map((o) => o.p.title));
  if (stand.q !== q) stand = { q, at: '', done: false };
  const adsOut = q.trim().length >= 3 && AD.searchCatalogs().length && (ads?.q !== q.trim() || ads.asks.some((x) => x.state === 'asking'));
  // (he is already down in the results: nothing is put over them, the chip has the number)
  if (!stand.done && ppl.list.length && !ppl.asking && !ppl.again && document.activeElement?.closest?.('.s-list')) stand = { q, at: '', done: true };
  if (!stand.done && ppl.list.length && !ppl.asking && (!adsOut || Date.now() > late)) stand = { q, at: F.place(q, ppl.list, names), done: !waiting.length };
  const at = stand.at, lone = ppl.list.length === 1 && ppl.list[0].near && !names.length, star = at === 'first' || (at && lone) ? ppl.list[0] : null;   // (it is them he means: they are the top result)
  const top = star ? null : res.movie[0] || res.series[0] || null;
  const chans = res.live.slice(0, 3);
  // (called exactly what he typed, and nothing from the provider: an add-on's title is the top result)
  const adTop = !star && !top ? (ads?.items || []).find((m) => F.fold(m.name) === F.fold(q)) : null;
  const note = F.note(q, ppl, names), act = F.trouble(ppl) === 'failed' ? 'askppl' : 'addkey';
  const rest = at ? ppl.list.filter((p) => p !== star) : [], few = rest.length <= 3 ? 3 : 2, who = () => (rest.length ? head(F.title(ppl.list, star), at === 'last' && adb ? 22 : html === start ? 4 : 14) + rest.slice(0, few).map(personRow).join('') + (rest.length > few ? moreRow('who', `All ${ppl.list.length} people`, few + (star ? 1 : 0)) : '')
    : note ? `<div class="rrow fx s-more s-note" tabindex="-1" data-act="${act}" style="margin-top:14px"><span class="grow t-cap ellipsis">${note[0]}</span><span class="btn2 sm">${note[1]}</span></div>` : '');
  if (!top && !ppl.list.length && !onTv.length && !chans.length && !adb && ((ppl.asking && !ppl.failed) || (q.trim().length >= 3 && ads?.q !== q.trim() && AD.searchCatalogs().length))) return `${chips}<div class="state" style="margin-top:34px;width:340px"><div class="ico">${SPIN}</div><b>Looking…</b></div>`;
  if (star) html += `${head(lone ? F.title(ppl.list) : 'Top result', 4)}<div class="rrow fx" tabindex="-1" data-res="${esc(pid(star))}" style="height:84px">${faceOf(star, true)}<div class="grow" style="min-width:0"><div class="t-sub ellipsis" style="font-size:18px;line-height:24px">${esc(star.name)}</div><div class="t-cap ellipsis">${known(star, 34)}</div></div><span class="btn sm">Open</span></div>`;
  if (!top && !ppl.list.length && !onTv.length && !chans.length && !adb && F.trouble(ppl) && F.fold(q).length >= F.MIN && !waiting.length && (ppl.failed || !missing())) return `${chips}${noPeople()}`;
  if (!top && !ppl.list.length && !onTv.length && !chans.length && !adb) return `${chips}${F.fold(q).length < F.MIN && !waiting.length && !missing() ? noPeople() : none('results')}`;
  if (top) html += `${head('Top result', 4)}<div class="rrow fx" tabindex="-1" data-res="${top.kind === 'movie' ? 'p' : 't'}:${top.kind}:${top.id}" style="height:84px"><div class="mini2">${top.poster ? `<div class="art"><img src="${esc(sized(top.poster, 154))}" alt=""></div>` : noArt(top, 18)}</div><div class="grow" style="min-width:0"><div class="t-sub ellipsis" style="font-size:18px;line-height:24px">${esc(top.name)}</div><div class="t-cap">${top.kind === 'movie' ? 'Movie' : 'Series'}${top.year ? dot + esc(top.year) : ''}${top._q === '4K' ? `${dot}4K` : ''}${top.versions.length > 1 ? ` +${top.versions.length - 1} versions` : ''}</div></div><span class="btn sm">${ic('play')}${top.kind === 'movie' ? 'Play' : 'Open'}</span></div>`;
  if (adTop) {
    html += `${head('Top result', 4)}<div class="rrow fx" tabindex="-1" data-res="a:${adTop.type === 'series' ? 'series' : 'movie'}:${esc(adTop.id)}" style="height:84px"><div class="mini2">${adTop.poster ? `<div class="art"><img src="${esc(sized(adTop.poster, 154))}" alt=""></div>` : noArt(adTop, 18)}</div><div class="grow" style="min-width:0"><div class="t-sub ellipsis" style="font-size:18px;line-height:24px">${esc(adTop.name)}</div><div class="t-cap ellipsis">${adTop.type === 'series' ? 'Series' : 'Movie'}${adTop.year ? dot + esc(adTop.year) : ''}${adTop.director?.[0] ? dot + esc(adTop.director[0]) : adTop.genres?.[0] ? dot + esc(adTop.genres[0]) : ''}</div></div><span class="btn sm">Open</span></div>`;
    adb = addonBlock(adTop.id);
  }
  if (onTv.length || chans.length) {
    html += head('On TV', html === start ? 4 : 14);
    html += onTv.slice(0, 2).map(progRow).join('');
    html += chans.filter((c) => !onTv.some((o) => o.ch === c)).slice(0, 2).map(chRow).join('');
  }
  if (!top && !onTv.length && !chans.length && !adb && ppl.list.length && !at) return `${chips}<div class="state" style="margin-top:34px;width:340px"><div class="ico">${SPIN}</div><b>Looking…</b></div>`;
  if (at !== 'last' || note) html += who();
  const mv = res.movie.filter((t) => t !== top), sr = res.series.filter((t) => t !== top);
  if (mv.length) html += head('Movies') + mv.slice(0, 5).map(titleRow).join('') + (res.movie.length > 6 ? moreRow('movie', `All ${many('movie')} movies`) : '');
  if (sr.length) html += head('Series') + sr.slice(0, 3).map(titleRow).join('') + (res.series.length > 4 ? moreRow('series', `All ${many('series')} series`) : '');
  return html + adb + (at === 'last' && !note ? who() : '') + '</div>';
}
function suggestions() {
  if (q.length < 2 || !res) return '<div style="height:48px"></div>';   // (the chip row's own height: the keyboard never jumps)
  // (someone's name when that is who he means, or when no title fits)
  const ppl = people.now(q, ads?.items).list, titles = [...res.movie, ...res.series].slice(0, 6).map((t) => t.name), star = ['first', 'mid'].includes(stand.at) && ppl[0] ? ppl[0].name : '';
  const names = [...new Set([star, ...titles, ...(ads?.q === q.trim() ? ads.items : []).slice(0, 2).map((m) => m.name).filter((n) => F.matches(q, n)), ...ppl.filter((p) => !p.alias && p.known.length).slice(0, 2).map((p) => p.name)].filter(Boolean))].slice(0, 2);   // (two fit the row whole)
  const them = (n) => (titles.includes(n) || ads?.items.some((m) => m.name === n) ? null : ppl.find((p) => p.name === n));   // (a person's opens their page: there is nothing more to search)
  if (!names.length) return '<div style="height:48px"></div>';
  return `<div class="sugg" data-row data-exit>${names.map((n) => `<span class="chip fx" tabindex="-1" ${them(n) ? `data-res="${esc(pid(them(n)))}">${faceOf(them(n))}` : `data-sugg="${esc(n)}">${ic('search')}`}<span class="ellipsis" style="max-width:116px">${esc(n)}</span></span>`).join('')}</div>`;
}
let behind = false, fromNote = false;   // (fromNote: he went to add a key from the line in the results)
on('player-closed', () => { if (behind) { behind = false; draw(); } });
// The field alone: what a typed letter changes at once.
function drawField() {
  // (the field: a query too long for it shows its end and the caret, its start cut at the left; rtl only for that)
  setHtml(el.querySelector('[data-q]'), `<div class="sfield"><span class="grow" style="white-space:nowrap;overflow:hidden;padding-left:8px;direction:rtl;text-align:left"><span style="direction:ltr;unicode-bidi:isolate">${q ? `<b>${esc((q.length > 22 ? '…' + q.slice(-21) : q).toUpperCase())}</b><i class="caret"></i>` : `<span class="ph">${PH[scope]}</span>`}</span></span></div>`);
}
// A typed letter: the field now, the results after that frame (searching every title and drawing the list made each letter
// wait for them). Letters typed quickly share one search.
let restT = 0;
function drawTyped() {
  if (watching() || !el || el.hidden) return draw();
  drawField();
  if (restT) return;
  restT = requestAnimationFrame(() => { restT = setTimeout(() => { restT = 0; if (current() === 'search') draw(); }, 0); });
}
function draw() {
  if (watching()) { behind = true; return; }   // nothing to see under the TV player; drawn once it closes
  if (!el || el.hidden) return;
  const right = results(), noted = document.activeElement?.matches?.('.s-note, .s-why [data-act="askppl"], .s-why [data-act="addkey"]') || fromNote;
  drawField();
  setHtml(el.querySelector('[data-sg]'), suggestions());
  setHtml(el.querySelector('[data-right] .s-in'), right);
  // ▼ past the last result stays on it (it never jumps back to the keyboard)
  // (every box in the results: the last one may be a section's "All N movies" row or a chip row, not the list)
  const lastFx = () => [...el.querySelectorAll('[data-right] .s-in .fx')].pop();
  for (const b of el.querySelectorAll('[data-right] .s-in [data-row], [data-right] .s-in [data-col], [data-right] .s-in [data-grid]')) {
    if (!b.navHook) b.navHook = (dir, cur) => {
      if (dir !== 'down' || lastFx()?.closest('[data-row], [data-col], [data-grid]') !== b) return undefined;
      const fx = [...b.querySelectorAll('.fx')].filter((x) => x.closest('[data-row], [data-col], [data-grid]') === b), i = fx.indexOf(cur), cols = +b.dataset.cols || 1;
      const leaving = b.hasAttribute('data-row') || (b.hasAttribute('data-grid') ? i >= fx.length - cols : i === fx.length - 1);
      return leaving ? false : undefined;   // (moving inside it is the engine's)
    };
  }
  // (Try again or the key worked: on to what it found; not under a screen that is still open)
  const on1 = document.activeElement;
  if (noted && current() === 'search' && !el.querySelector('.s-note, .s-why [data-act="askppl"], .s-why [data-act="addkey"]') && (!on1 || on1 === document.body || el.contains(on1))) { const x = el.querySelector('.s-list .fx, .s-none .fx'); fromNote = false; if (x) focus(x); }
  const nr = el.querySelector('[data-right] .s-none');   // (nor from the No results card's buttons)
  if (nr) nr.navHook = (dir) => (dir === 'down' ? false : undefined);
}
// the list scrolls inside its box (y 90 to 513): the focused row is kept whole inside it
function place(a = document.activeElement) {
  const box = el.querySelector('[data-right]'), inner = box.querySelector('.s-in');
  if (!box.contains(a) || a.closest('.s-scope')) { inner.style.transform = ''; return; }
  const cur = -(parseFloat((inner.style.transform.match(/-?[\d.]+/) || [0])[0]) || 0);
  const top = a.offsetTop, bottom = top + a.offsetHeight, H = box.clientHeight;
  let y = cur;
  if (bottom - y > H - 12) y = bottom - H + 12;
  else if (top - y < 52) y = Math.max(0, top - 52);   // (the chips stay in view above it while it can)
  inner.style.transform = y > 0 ? `translateY(${-y}px)` : '';
}
function type(k) {
  if (k === 'del') q = q.slice(0, -1);
  else if (k === 'clr') q = '';
  else q = (q + k.toLowerCase()).slice(0, 40);
  if (!q && !from) scope = 'all';   // (the chips go with the text: no filter that can't be seen)
  keptAt = Date.now(); fromNote = false;
  askAddons(); people.ask(q);
  drawTyped();
}
// (what he typed; or the person he opened, whose page the chip goes straight to)
function remember(who) {
  const t = who || q.trim(), id = (x) => (x.name ? `h:${x.tmdb || x.name}` : x); if (!who && t.length < 2) return;
  store.set(recentKey, [t, ...store.get(recentKey, []).filter((x) => id(x) !== id(t))].slice(0, 6));
}
function openRes(v) {
  if (!v.startsWith('h:')) remember();
  const [kind, a, ...r] = v.split(':'), b = r.join(':');   // (an add-on's ids can hold a colon: kitsu:…, tmdb:…)
  if (kind === 'c') { const ch = catalog.live?.byId.get(a); if (ch) playLive(ch, ringFor(ch), ringName(ch)); return; }
  if (kind === 'h') { const id = v.slice(2), p = people.now(q, ads?.items).list.find((x) => String(x.tmdb || x.name) === id); if (p) { remember(F.toPerson(p)); openPerson(F.toPerson(p)); } return; }
  if (kind === 'a') { const m = ads?.items.find((x) => x.id === b); if (m) openDetail(adTitle(m)); return; }
  const t = catalog[a]?.titleById?.get(b) || catalog[a]?.titles?.find((x) => x.id === b);
  if (!t) return;
  // the top result's Play plays (your language and best quality, from where you stopped); everything else opens its page
  if (kind === 'p') { if (!playMasked(t)) playVod(t.versions.filter((v) => inProgress(progressOf(v))).sort((a, b) => progressOf(b).at - progressOf(a).at)[0] || defaultVersion(t)); }
  else openDetail(t);
}

// a chip (or "All 64 movies"): the list for it, focus on its chip; from "All 11 people", on the first of those he hasn't seen
function setScope(k, seen = 0) {
  if (!SCOPES.some(([x]) => x === k)) return;
  scope = k;
  fromNote = false;
  draw();
  el.querySelector('[data-right] .s-in').style.transform = '';
  focus((seen && el.querySelectorAll('.s-list .rrow')[seen]) || el.querySelector(`[data-right] [data-scope="${k}"].chip`));
}
const KB = `<div class="kb" data-grid data-cols="6" data-exit>${KEYS.map((k) => `<span class="key fx" tabindex="-1" data-key="${k}">${k}</span>`).join('')}</div>
    <div class="kbrow" data-row data-exit><span class="key wide fx" tabindex="-1" data-key=" ">Space</span><span class="key wide fx" tabindex="-1" data-key="del">Delete</span><span class="key wide fx" tabindex="-1" data-key="clr">Clear</span></div>`;
let bigT = 0;
export default {
  name: 'search',
  mount(root) {
    el = root;
    // (the keyboard is drawn once: it was built again, and focus put back on its key, for every letter)
    root.innerHTML = `<div class="abs" data-left style="left:48px;top:90px;width:352px"><div data-q style="display:contents"></div><div data-sg style="display:contents"></div>${KB}</div><div class="abs s-box" data-right style="left:424px;top:82px;width:496px;height:431px"><div class="s-in"></div></div>`;
    root.addEventListener('tvfocus', (e) => place(e.target));
    root.addEventListener('click', (e) => {
      const k = e.target.closest('.key[data-key]'); if (k) return type(k.dataset.key);   // (a poster's data-key is its identity, not a letter)
      const s = e.target.closest('[data-sugg]'); if (s) { q = s.dataset.sugg.toLowerCase(); askAddons(); people.ask(q); draw(); focus(el.querySelector('[data-right] .rrow')); return; }
      const r = e.target.closest('[data-recent]'); if (r) { q = r.dataset.recent; askAddons(); people.ask(q); draw(); return; }
      const w = e.target.closest('[data-rwho]'); if (w) { const p = store.get(recentKey, []).find((x) => x.name && String(x.tmdb || x.name) === w.dataset.rwho); if (p) { openPerson(p); remember(p); } return; }
      const sc = e.target.closest('[data-scope]');
      if (sc) { setScope(sc.dataset.scope, +sc.dataset.seen || 0); return; }
      const x = e.target.closest('[data-res]'); if (x) return openRes(x.dataset.res);
      const p = e.target.closest('.pc'); if (p) { const t = trending()[+String(p.dataset.i).replace('tr', '')]; if (t) openDetail(t); return; }
      if (e.target.closest('[data-act="addons"]')) return addWays(() => { if (current() === 'search') draw(); });
      if (e.target.closest('[data-act="addprov"]')) return emit('add-provider');
      if (e.target.closest('[data-act="askppl"]')) { people.ask(q, true); return draw(); }   // (the button stays under the remote and says what happens)
      if (e.target.closest('[data-act="addkey"]')) return fromNote = true, tmdbKeyScreen(() => { if (current() === 'search') draw(); });
      if (e.target.closest('[data-act="clearrec"]')) { store.set(recentKey, []); draw(); focus(el.querySelector('[data-right] .fx') || el.querySelector('[data-key="A"]')); return; }
      if (e.target.closest('[data-act="clear"]')) { q = ''; if (!from) scope = 'all'; draw(); focus(el.querySelector('[data-key="A"]')); }
    });
    on('catalog', () => { if (current() === 'search') draw(); });
  },
  enter(root, params = {}, { fresh = true } = {}) {
    if (Date.now() - keptAt > 10 * 60e3 && q) { q = ''; root._last = null; root.querySelectorAll('.kb, .kbrow').forEach((b) => (b._mem = null)); }   // the query is kept for 10 minutes
    // opened from Movies or Series: only those (the chips widen it); from anywhere else: everything
    if (params.scope) { scope = params.scope; from = params.from || null; } else if (fresh) { scope = 'all'; from = null; }   // (back from a result: as it was)
    // Channels at once; films and series (the big lists) once you stay (0.8 s) or press a key here, not when the
    // top bar passes over Search on its way to Home.
    ensure('live').catch(() => {});
    clearTimeout(bigT);
    const big = () => { clearTimeout(bigT); document.removeEventListener('keydown', inside, true); if (current() === 'search') ['movie', 'series'].forEach((k) => { delete bigLoad.failed[k]; ensure(k).catch(() => { bigLoad.failed[k] = true; if (current() === 'search') draw(); }); }); };
    const inside = () => { if (!document.getElementById('topbar').contains(document.activeElement)) big(); };
    bigT = setTimeout(big, 800);
    document.addEventListener('keydown', inside, true);
    draw();
  },
  entry: (root) => root.querySelector('[data-key="A"]'),
  key(k, e) {
    // A real keyboard (or the remote's number keys) types straight in.
    if (k === 'digit') { type(e.key); return true; }
    return false;
  },
  back(root) {
    // Back from the results goes to the keyboard first, then leaves.
    if (root.querySelector('[data-right]').contains(document.activeElement)) { focus(root.querySelector('[data-key="A"]')); return true; }
    if (from) { const f = from; from = null; scope = 'all'; go(f); return true; }   // (back to the tab that opened it)
    return false;
  },
};
document.addEventListener('keydown', (e) => {
  if (current() !== 'search' || e.ctrlKey || e.metaKey) return;
  if (/^\p{L}$/u.test(e.key)) { type(e.key.toUpperCase()); e.preventDefault(); }   // (any letter: Þ, Ó, é too)
  else if (e.key === 'Backspace') { type('del'); e.preventDefault(); }
}, true);
