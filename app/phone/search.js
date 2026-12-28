// Search (SPEC 3.6): our own field at the top, autofocused, the phone's keyboard; results in sections as on the TV:
// channels (by number or name), games (by team), actors and directors, films and series from the add-ons' search catalogs.
import { hm } from '../tv/js/util.js';
import { on, emit, store, scoped } from '../tv/js/state.js';
import { noProvider, WORDS } from '../tv/js/noprov.js';
import { anyStreamAddon } from '../tv/js/imdb.js';
import { filmsSheet, teamGrid } from './starter.js';
import { ensure, searchAll } from '../tv/js/catalog.js';
import { guideNow, onNow } from '../tv/js/guide.js';
import { nba } from '../tv/js/games.js';
import { programmeView, videoMask } from '../tv/js/catchup.js';
import { playLive } from '../tv/js/player.js';
import * as AD from '../tv/js/addons.js';
import { ic, esc, go, push, isShown, tileOf, crestImg, cleanCh } from './ui.js';
import { gameCard, posterCard } from './cards.js';
import { cinemeta } from '../tv/js/shelves.js';
import { openTitle } from './detail.js';
import { openPerson, personCard } from './person.js';
import { initials } from '../tv/js/people.js';
import * as F from '../tv/js/findpeople.js';

let el, q = '', ads = null, adT = 0, chans = [], titles = [], gs = [], faces = [], stand = { q: '', at: '', done: false }, late = 0, all = '', enter = 0, seen = { q: '', at: 0 }, looked = '';   // (seen: since when the films stand there for this text)
const PC = !!window.tuner;
// What he opened from here, the latest first, so that he needn't type it again (on this device only)
const opened = () => store.get(scoped('searchOpened'), []);
const keep = (x) => store.set(scoped('searchOpened'), [x, ...opened().filter((o) => o.key !== x.key)].slice(0, 8));
export const openWho = (x) => { keep({ who: true, key: `h${x.tmdb || x.name}`, ...F.toPerson(x), job: x.job, known: x.known }); openPerson(F.toPerson(x)); };
export const openFilm = (m) => { keep({ key: m.id, id: m.id, type: m.type, name: m.name, poster: m.poster, year: m.year, releaseInfo: m.releaseInfo }); openTitle({ kind: m.type === 'series' ? 'series' : 'movie', id: m.id, imdb: /^tt/.test(m.id) ? m.id : '', name: m.name, poster: m.poster, year: +m.year || 0 }); };
const people = F.finder(() => { late = Date.now() + 1000; setTimeout(() => { if (!stand.done) drawRes(); }, 1050); drawRes(); });
function askAddons() {
  clearTimeout(adT);
  const qq = q.trim();
  if (qq.length < 3) { ads = null; return; }
  if (ads?.q === qq) return;
  adT = setTimeout(async () => {
    const st = { q: qq, asking: true, items: [] };
    ads = st; drawRes();
    const cats = AD.searchCatalogs();
    const lists = cats.length ? await Promise.all(cats.map((x) => AD.catalogPage(x.a, x.c, { search: qq }).catch(() => []))) : [await AD.cinemetaSearch('movie', qq).catch(() => []), await AD.cinemetaSearch('series', qq).catch(() => [])];
    if (ads !== st) return;
    const seen = new Set();
    for (const m of lists.flat()) { if (!m?.id || seen.has(m.id) || videoMask({ kind: 'movie', id: m.id, name: m.name })) continue; seen.add(m.id); st.items.push(m); }
    st.asking = false;
    drawRes();
  }, 450);
}
// Without a provider or an add-on: what brings them, never "check the spelling"
function missing() {
  if (!noProvider()) return '';
  const films = anyStreamAddon();
  return `<div class="state sr-miss"><b>${films ? 'Channels need an IPTV provider' : WORDS.searchNone[0]}</b><p>${films ? 'Teams, movies and series are here already.' : WORDS.searchText}</p><div class="st-btns">${films ? '' : `<button class="ghost" data-act="films">${WORDS.setFilms}</button>`}<button class="ghost" data-act="addprov">${WORDS.add}</button></div></div>${q.trim() ? '' : teamGrid()}`;
}
// Actors and directors: when it is them he means, the best known as the top result with the others under it; else a few as rows,
// more as a row of faces. Where they stand is settled once for each search, when the films have answered too (or haven't for a
// second), so they never move under his finger; while he types on they stay put. Those who come when he has been looking at films
// for a second don't push them down: the line kept over the films says who they are, and shows them.
const faceOf = (p) => `<span class="sr-ph"><i>${esc(initials(p.name))}</i>${p.photo ? `<img src="${esc(p.photo)}" alt="" onerror="this.remove()">` : ''}</span>`;
const sub = (m) => `${m.type === 'series' ? 'Series' : 'Movie'}${m.year || m.releaseInfo ? ` · ${esc(m.releaseInfo || m.year)}` : ''}`;
const filmOf = (m, at) => `<button class="sr-row" data-id="${esc(m.id)}" ${at}><span class="tile" style="width:40px;height:60px;border-radius:6px">${m.poster ? `<img src="${esc(m.poster)}" alt="" style="object-fit:cover;padding:0" loading="lazy">` : ''}</span><span class="col"><b>${esc(m.name)}</b><small>${sub(m)}</small></span></button>`;
// Nothing typed: what is popular, so that there is something to pick
let pop = null;
function popular() {
  if (noProvider() && !anyStreamAddon()) return '';
  if (!pop) { pop = []; cinemeta('movie', 'top').then((l) => { pop = l.filter((x) => x.poster).slice(0, 20); if (!q.trim() && pop.length) drawRes(); }).catch(() => { pop = null; }); }
  return pop?.length ? `<div class="row sr-pop"><div class="sec-h">Popular movies</div><div class="cards">${pop.map((x, i) => posterCard({ ...x, runtime: '' }, i).replace(/<span class="hv">.*<\/span><\/span>(?=<\/div>)/, '')).join('')}</div></div>` : '';
}
function recent() {
  const l = opened();
  return l.length ? `<div class="sr-sec sr-rec"><div class="sec-h">Recent<span class="sp"></span><button class="more" data-act="clearrec">Clear</button></div><div class="sr-g">${l.map((x, i) => (x.who ? `<button class="sr-row" data-o="${i}">${faceOf(x)}<span class="col"><b>${esc(x.name)}</b><small>${esc(F.line({ job: x.job, known: x.known || [] }, PC ? 40 : 34) || 'Actor or director')}</small></span></button>` : filmOf(x, `data-o="${i}"`))).join('')}</div></div>` : '';
}
const rowOf = (p, i, top) => `<button class="sr-row${top ? ' sr-top' : ''}" data-id="${esc(p.tmdb || p.name)}" data-pi="${i}">${faceOf(p)}<span class="col"><b>${esc(p.name)}</b><small>${esc(F.line(p, top ? 99 : PC ? 40 : 38))}</small></span>${top ? ic('chevR') : ''}</button>`;
function whoRow(ppl, names) {
  const s = q.trim(), on = stand.q && (s.startsWith(stand.q) || stand.q.startsWith(s));
  if (stand.q !== s) stand = { q: s, at: on && stand.at !== 'late' ? stand.at : '', done: false };
  faces = ppl.list;
  if (!faces.length) return '';
  if (!stand.done && !ppl.asking && ((ads?.q === s && !ads.asking) || Date.now() > late)) {
    stand.at = stand.to = F.place(q, faces, names); stand.done = true;
    if (!ppl.again && stand.at !== 'last' && seen.q === s && Date.now() - seen.at > 1000) stand.at = 'late';
  }
  if (stand.at === 'late') return '';
  const top = stand.at === 'first', one = !top && faces.length === 1 && faces[0].near && !names.length, from = top || one ? 1 : 0,   // (one: a misspelt name, one person it may be, nothing else found)
     rest = faces.slice(from), role = (p) => [p.job, p.known[0]].filter(Boolean).join('\n');
  // (more than a few: a row of faces on Windows, the first three on the phone; all of them as rows once he asks)
  const few = rest.length <= 3, open = !few && all === s, fits = PC && (innerWidth - 80) / 180 >= rest.length;
  const more = few || open || !PC ? `<div class="sr-g">${(few || open ? rest : rest.slice(0, 3)).map((p, i) => rowOf(p, i + from)).join('')}</div>${open && rest.length > (PC ? 18 : 8) ? '<div class="sr-less"><button class="ghost sm" data-act="all">Show fewer</button></div>' : ''}` : `<div class="cards pp-row">${rest.map((p, i) => personCard({ name: p.name, photo: p.photo, role: role(p) }, i + from)).join('')}</div>`;
  return `<div class="row dt-who sr-who">${top || one ? `<div class="sec-h">${one ? F.title(faces) : 'Top result'}</div>${rowOf(faces[0], 0, true)}` : ''}${rest.length ? `<div class="sec-h">${F.title(faces, top)}${few ? '' : `<small>${rest.length}</small><span class="sp"></span>${fits ? '' : `<button class="more" data-act="all">${open ? 'Show fewer' : 'See all'}</button>`}`}</div>${more}` : ''}</div>`;
}
// Nothing at all: what kept people from being looked up when that may be why, else the spelling
function nothing(ppl) {
  if (F.fold(q).length < F.MIN && /\D/.test(q.trim())) return `<div class="note">Type a few more letters.</div>${missing()}`;   // (films and people are looked up from three)
  const why = F.trouble(ppl), bare = noProvider() && !anyStreamAddon();
  if (F.fold(q).length >= F.MIN && (why === 'failed' || (why === 'key' && !bare))) { const [b, t, btn] = F.why(q.trim(), ppl, true); return `<div class="state"><b>${esc(b)}</b><p>${esc(t)}</p><div class="st-btns"><button class="pill noicon" data-act="${why === 'failed' ? 'askppl' : 'addkey'}">${btn}</button></div></div>${missing()}`; }
  return `<div class="state"><b>Nothing found for “${esc(F.short(q.trim()))}”</b><p>${bare ? 'Rapt only has NBA teams to look through so far.' : 'Try another spelling or part of the name.'}</p></div>${missing()}${popular()}`;
}
function drawRes() {
  const box = el?.querySelector('.sr-res');
  if (!box) return;
  const f = document.activeElement, had = box.contains(f) && idOf(f), x = box.querySelector('.sr-who .cards, .sr-pop .cards')?.scrollLeft || 0;   // (where the keyboard and the row were, kept over a redraw)
  const kept = () => {
    if (x) box.querySelector('.sr-who .cards, .sr-pop .cards')?.scrollTo({ left: x, behavior: 'instant' });
    if (had) ([...box.querySelectorAll('button')].find((b) => idOf(b) === had) || (had === 'askppl' ? box.querySelector('div.sr-slot') : had === 'slot' && box.querySelector('[data-act="askppl"]')) || (/^(askppl|addkey|late|slot)$/.test(had) && box.querySelector(HIT)) || el.querySelector('#sr-q')).focus({ preventScroll: true });
  };
  if (!q.trim()) { box.innerHTML = (recent() + popular() + missing()) || '<div class="note">A movie, a series, an actor or director, a team, or a channel by name or number.</div>'; return kept(); }
  const r = searchAll(q, 40);
  chans = r.live.slice(0, 12);
  const n = q.trim().toLowerCase();
  gs = nba.today.filter((g) => [g.home, g.away].some((t) => `${t.name} ${window.NBA.team(t.abbr)?.city || ''} ${t.abbr}`.toLowerCase().includes(n)));
  titles = F.byName(q, ads?.items || []).slice(0, 30);
  const names = [...titles.map((m) => m.name), ...chans.map((c) => cleanCh(c.name)), ...gs.flatMap((g) => [g.home.name, g.away.name])];
  const ppl = people.now(q, ads?.items), who = whoRow(ppl, names), note = ads?.asking || (noProvider() && !anyStreamAddon() && !ppl.failed) ? null : F.note(q, ppl, names), at = who && stand.at;
  const ch = chans.map((c, i) => { const p = onNow(guideNow(c)); return `<button class="sr-row" data-id="${esc(c.id)}" data-ch="${i}">${tileOf(c)}<span class="col"><b>${esc(cleanCh(c.name))}</b><small>${c.num ? `${c.num} · ` : ''}${p ? `${esc(programmeView(c, p).title)} · until ${hm(p.end)}` : 'Channel'}</small></span></button>`; }).join('');
  // (a film called exactly what he typed: the top result, as on the TV; only a game being played goes before it)
  const wait = !ads ? q.trim().length >= 3 : ads.q !== q.trim() || ads.asking;   // (the films' answer to this very text isn't here yet)
  const ti0 = at === 'first' ? -1 : titles.findIndex((m) => F.fold(m.name) === F.fold(q)), live = gs.some((g) => g.state === 'in');
  const best = ti0 < 0 ? '' : `<div class="sr-sec"><div class="sec-h">Top result</div>${filmOf(titles[ti0], `data-t="${ti0}"`).replace('class="sr-row"', 'class="sr-row sr-top sr-film"').replace('</button>', `${ic('chevR')}</button>`)}</div>`;
  const ti = titles.map((m, i) => (i === ti0 ? '' : filmOf(m, `data-t="${i}"`))).join('');
  const games = gs.length ? `<div class="sr-sec"><div class="sec-h">Games</div><div class="nb-grid">${gs.map((g) => gameCard(g)).join('')}</div></div>` : '';
  if (ti && seen.q !== q.trim()) seen = { q: q.trim(), at: Date.now() };
  // One line over the films while the people are on their way, always as high: who they are when they come late, or why nobody does
  if (ti && !at && ppl.asking) looked = q.trim();
  const slot = (h, act) => `<${act ? `button data-act="${act}"` : 'div tabindex="-1" data-act="slot"'} class="sr-slot">${h}</${act ? 'button' : 'div'}>`;
  const line = who || !(ti || gs.length || ch || best) ? '' : stand.at === 'late' && faces.length ? slot(`${faceOf(faces[0])}<b class="ellipsis">${esc(faces[0].name)}</b><small>${esc(faces.length > 1 ? `and ${faces.length - 1} more${faces.length > 2 ? ' people' : ''}` : faces[0].job || '')}</small>${ic('chevD')}`, 'late')
    : note ? slot(`<span>${note[0]}</span>${ppl.asking ? '' : `<button class="ghost sm" data-act="${ppl.failed ? 'askppl' : 'addkey'}">${note[1]}</button>`}`)
    : ti && ppl.asking ? slot('<span class="spin"></span><span>Looking for actors and directors…</span>')
    : ti && looked === q.trim() && !faces.length && ppl.doneAt - seen.at > 1000 ? slot('<span>No actors or directors by that name.</span>') : '';
  box.innerHTML = `${live ? '' : best}${at === 'first' ? who : ''}${games}${live ? best : ''}
    ${ch ? `<div class="sr-sec"><div class="sec-h">Channels</div><div class="sr-g">${ch}</div></div>` : ''}
    ${at === 'mid' ? who : ''}
    ${line}
    ${ti || ads?.asking ? `<div class="sr-sec"><div class="sec-h">Movies and series</div><div class="sr-g">${ti}</div>${ads?.asking ? '<div class="note">Asking your add-ons…</div>' : ''}</div>` : ''}
    ${at === 'last' ? who : ''}
    ${!gs.length && !ch && !ti && !best && !at && !ads?.asking && (wait || (ppl.asking && !ppl.failed)) ? '<div class="note">Looking…</div>' : ''}
    ${!gs.length && !ch && !ti && !best && !faces.length && !wait && (!ppl.asking || ppl.failed) ? nothing(ppl) : ''}`;
  kept();
  if (enter) openFirst();
}
const HIT = '.sr-row, .pp, .gcard, .poster, .st-tgrid button';
// (a result by what it is: its place in the list, a score or a clock can change)
const idOf = (b) => b.dataset.act || b.dataset.id || b.dataset.g || b.dataset.team || Object.keys(b.dataset)[0] + (b.querySelector('b, .cap')?.textContent || '');
// Enter on Windows opens the first result, once all have answered (the first of a half list may not be the one he means)
function openFirst() {
  const s = q.trim(), ppl = people.now(q, ads?.items);
  if (Date.now() < enter && (ppl.asking || (s.length >= 3 && (ads?.q !== s || ads.asking)))) return;
  enter = 0;
  [...el.querySelectorAll(`.sr-res :is(${HIT})`)].find((b) => !b.closest('.sr-pop'))?.click();   // (never what is only popular)
}
export default {
  name: 'search', tab: true,
  mount(root) {
    el = root;
    root.innerHTML = `<div class="ph-top"><h1>Search</h1></div><div class="sr-field">${ic('search')}<input id="sr-q" type="search" placeholder="${noProvider() ? (anyStreamAddon() ? 'Teams, movies, actors' : WORDS.searchNone[1]) : 'Movies, series, actors, channels'}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search" autocomplete="off"><span class="sr-x" role="button" aria-label="Clear">${ic('close')}</span></div><div class="sr-res"></div>`;
    root.querySelector('#sr-q').addEventListener('input', (e) => { q = e.target.value; enter = 0; askAddons(); people.ask(q); drawRes(); });
    root.querySelector('#sr-q').addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown') { const x = root.querySelector(`.sr-res :is(button.sr-slot, ${HIT})`) || root.querySelector('.sr-res button'); if (x) { e.preventDefault(); enter = 0; document.documentElement.classList.add('kb'); x.focus(); } }
      if (e.key !== 'Enter') return;
      if (!PC) return e.target.blur();   // (the phone's Search key: the keyboard goes, the results stay)
      if (q.trim()) { enter = Date.now() + 2500; setTimeout(() => { if (enter) openFirst(); }, 2550); openFirst(); }
    });
    root.querySelector('.sr-x').addEventListener('mousedown', (e) => e.preventDefault());   // (the field keeps the caret, the phone its keyboard)
    root.querySelector('.sr-x').addEventListener('click', () => { const i = root.querySelector('#sr-q'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); });
    root.querySelector('#sr-q').addEventListener('blur', () => { enter = 0; });
    root.addEventListener('mouseover', (e) => { const x = e.target.closest?.('.sr-who .pp :is(b, small)'); if (x && !x.title && x.scrollWidth > x.clientWidth) x.title = x.textContent; });
    root.addEventListener('click', (e) => {
      const ms = e.target.closest('[data-act]')?.dataset.act;
      if (ms === 'films') return filmsSheet(drawRes);
      if (ms === 'askppl') { people.ask(q, true); return drawRes(); }
      if (ms === 'all') { all = all === q.trim() ? '' : q.trim(); return drawRes(); }
      if (ms === 'late') { stand.at = stand.to; return drawRes(); }
      if (ms === 'clearrec') { store.set(scoped('searchOpened'), []); drawRes(); if (PC) root.querySelector('#sr-q').focus(); return; }
      const o = e.target.closest('[data-o]');
      if (o) { const x = opened()[+o.dataset.o]; if (x) (x.who ? openWho : openFilm)(x); return; }
      if (ms === 'addkey') return go('account', { open: 'tmdb' });
      if (ms === 'addprov') return emit('add-provider');
      const tm = e.target.closest('[data-team]');
      if (tm) return push('team', { abbr: tm.dataset.team });
      const w = e.target.closest('[data-pi]');
      if (w) { const x = faces[+w.dataset.pi]; if (x) openWho(x); return; }
      const c = e.target.closest('[data-ch]');
      if (c) { const ch = chans[+c.dataset.ch]; if (ch) playLive(ch, chans, 'All channels'); return; }
      const t = e.target.closest('[data-t]');
      if (t) { const m = titles[+t.dataset.t]; if (m) openFilm(m); return; }
      const po = e.target.closest('.sr-pop [data-i]');
      if (po) { const x = pop?.[+po.dataset.i]; if (x) { keep({ key: x.imdb || x.id, id: x.imdb || x.id, type: x.kind, name: x.name, poster: x.poster, year: x.year }); openTitle(x); } return; }
      const g = e.target.closest('.gcard[data-g]');
      if (g) push('game', { id: g.dataset.g });
    });
    on('nba', () => { if (isShown('search')) drawRes(); });
  },
  enter(root) { ensure('live').then(drawRes).catch(() => {}); drawRes(); setTimeout(() => root.querySelector('#sr-q')?.focus(), 250); },
};
void crestImg;
