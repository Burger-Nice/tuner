// Library (SPEC 3.4, 10): Movies · Series · Saved as a segmented control, the shelf chips (Popular, New, Top rated, the
// add-ons' catalogs), Filters, Surprise me and the moods or what is on (browse.js, design/ui-v1/browse/SPEC.md), the
// context line and the TV's grid 3 across, read page by page (shelves.js Pager).
// The library is the add-ons', never the provider's VOD (the owner's rule).
import { cardArt } from '../tv/js/startart.js';
import { WORDS, stepsHtml } from '../tv/js/noprov.js';
import { filmsSheet } from './starter.js';
import { on, favList } from '../tv/js/state.js';
import { anyStreamAddon } from '../tv/js/imdb.js';
import * as SH from '../tv/js/shelves.js';
import * as B from '../tv/js/browse.js';
import { filterSheet, surpriseSheet, strip } from './finder.js';
import * as DL from '../tv/js/downloads.js';
import { avatar, ic, esc, push, isShown, menu, longPress } from './ui.js';
import { posterCard } from './cards.js';
import { openTitle } from './detail.js';

let el, seg = 'movie', view = null, pager = null, busy = false;
const shelfList = (kind) => SH.shelves(kind).filter((s) => !['saved', 'history'].includes(s.src));
function shelfNow() { const l = shelfList(seg); return l.find((s) => s.key === view.shelf) || l[0]; }
function items() {
  if (seg === 'saved') return [...SH.savedItems('movie'), ...SH.savedItems('series'), ...favList('movie').filter((f) => !String(f.id).startsWith('tt')), ...favList('series').filter((f) => !String(f.id).startsWith('tt'))];
  return pager ? B.visible(pager, view.f, seg) : [];
}
function draw() {
  if (!el) return;
  const segs = [['movie', 'Movies'], ['series', 'Series'], ['saved', 'Saved']].map(([k, l]) => `<button class="${k === seg ? 'sel' : ''}" data-seg="${k}">${l}</button>`).join('');
  const top = `<div class="ph-top"><h1>Library</h1><span class="sp"></span><button class="ib" data-act="search" aria-label="Search">${ic('search')}</button>${avatar()}</div><div class="lb-seg">${segs}</div>`;
  if (seg !== 'saved' && !anyStreamAddon()) { el.innerHTML = `${top}<div class="state st-live"><div class="st-strip">${cardArt.hubfilms()}</div><b>${WORDS.films[0]}</b><p>${WORDS.films[1]}</p>${stepsHtml()}<p class="st-paid">${WORDS.films[2]}</p><button class="pill noicon" data-act="bring">${WORDS.setFilms}</button></div>`; return; }
  const sh = seg === 'saved' ? null : shelfNow(), n = sh ? B.count(view.f) : 0;
  const chips = sh ? `<div class="chips lb-lists" style="margin-top:14px">${shelfList(seg).map((s) => `<button class="chip${s.key === sh.key ? ' sel' : ''}" data-shelf="${esc(s.key)}">${esc(s.label)}</button>`).join('')}</div>
    ${strip(seg, view.f, `<button class="ghost sm" data-act="filters">${ic('sliders')}Filters${n ? `<span class="cnt">${n}</span>` : ''}</button><button class="ghost sm" data-act="surprise" aria-label="Surprise me">${B.DICE}${n ? '' : 'Surprise me'}</button>`)}` : '';
  const list = items();
  const ctx = sh ? `<div class="lb-ctx"><b>${esc(B.words({ ...B.blank(), mood: view.f.mood }, seg) || sh.label)}</b><span>${esc(B.countText(pager, view.f, seg))}</span></div>${n > (view.f.mood ? 1 : 0) ? `<div class="lb-say">${esc(B.words({ ...view.f, mood: '' }, seg))}</div>` : ''}` : `<div class="lb-ctx"><b>Saved</b><span>${list.length} title${list.length === 1 ? '' : 's'}</span></div>`;
  const grid = list.length ? `<div class="lb-grid">${list.map((it, i) => posterCard(it, i)).join('')}</div>` : seg === 'saved' ? `<div class="state st-live">${anyStreamAddon() ? `<span class="ico">${ic('heart')}</span>` : `<div class="st-strip">${cardArt.hubfilms()}</div>`}<b>${WORDS.saved[0]}</b><p>${anyStreamAddon() ? 'Save a film or a series from its page.' : WORDS.saved[1]}</p>${anyStreamAddon() ? '' : `<button class="ghost" data-act="bring">${WORDS.setFilms}</button>`}</div>` : pager?.failed ? '<div class="state"><b>This shelf didn\'t load</b><button class="ghost" data-act="retry">Try again</button></div>' : pager?.end ? emptyHtml() : `<div class="lb-grid">${Array.from({ length: 9 }, () => '<div class="poster"><div class="box sk"></div></div>').join('')}</div>`;
  // what the debrid service is still fetching, above what is saved
  const dl = seg === 'saved' ? DL.waitingFor() : [];
  const dls = dl.length ? `<div class="lb-ctx"><b>Downloading</b><span>to your debrid service</span></div><div class="lb-dl">${dl.map((r, i) => `<button class="lr" data-dl="${i}">${r.poster ? `<img src="${esc(r.poster)}" alt="">` : ic('download')}<span class="col">${esc(r.name)}<small>${esc(DL.lineOf(r))}</small></span></button>`).join('')}</div>` : '';
  // (the rows that scroll sideways stay where they were)
  const y = el.scrollTop, xs = ['.lb-lists', '.bw-strip'].map((q) => el.querySelector(q)?.scrollLeft || 0);
  el.innerHTML = `${top}${chips}${dls}${ctx}${grid}${pager && !pager.end && list.length ? '<div class="lb-more"><span class="spin"></span></div>' : ''}`;
  el.scrollTop = y;
  ['.lb-lists', '.bw-strip'].forEach((q, i) => { const x = el.querySelector(q); if (x) x.scrollLeft = xs[i]; });
}
function emptyHtml() {
  const f = view.f, mix = !f.any && B.several(f), last = B.tags(f, seg).pop();
  if (!B.count(f)) return '<div class="state"><b>Nothing in this list</b><p>Pick another list.</p></div>';
  return `<div class="state"><b>Nothing matches</b><p>Nothing in ${esc(shelfNow().label)} is ${esc(B.words(f, seg))}.</p><div class="bw-act">${mix ? '<button class="pill noicon" data-act="any">Any of these genres</button>' : B.count(f) > 1 ? `<button class="pill noicon" data-tag="${last.k}" data-v="${esc(last.v || '')}">Take off ${esc(last.label)}</button>` : ''}<button class="ghost" data-act="clear">Clear filters</button></div></div>`;
}
function setFilter(f, shelf) { if (B.same(f, view.f) && !shelf) return; view = B.fixView(seg, { ...view, ...(shelf ? { shelf, order: shelf } : {}), f }); keep(); }
function keep() { B.saveView(seg, view); el.scrollTop = 0; setShelf(); }
const sideways = () => { const x = el.querySelector('.bw-strip'); if (x) x.scrollLeft = 0; };   // (tags in place of the moods start at the left)
async function more() {
  if (!pager || busy || pager.end || seg === 'saved') return;
  busy = true;
  const p = pager;
  try { await B.fill(p, view.f, seg, 9); } catch { /* shown by failed */ }
  busy = false;
  if (p === pager && isShown('lib')) draw();
}
function setShelf() { if (seg === 'saved') { pager = null; draw(); DL.check().catch(() => {}); return; } view ||= B.loadView(seg); pager = B.open(seg, view); busy = false; draw(); more(); }
export default {
  name: 'lib', tab: true,
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const s = e.target.closest('[data-seg]');
      if (s) { seg = s.dataset.seg; view = null; root.scrollTop = 0; setShelf(); return; }
      const c = e.target.closest('[data-shelf]');
      if (c) { view = B.fixView(seg, { ...view, shelf: c.dataset.shelf, order: 'popular' }); keep(); return; }
      const m = e.target.closest('[data-pick]');
      if (m) { setFilter(B.pickFilter(seg, m.dataset.pick, view.f), ['popular', 'new', 'top'].includes(view.shelf) ? view.shelf : 'popular'); return sideways(); }
      const tg = e.target.closest('[data-tag]');
      if (tg) return setFilter(B.without(view.f, tg.dataset.tag, tg.dataset.v));
      const b = e.target.closest('[data-act]');
      if (b) {
        if (b.dataset.act === 'account') return push('account');
        if (b.dataset.act === 'bring') return filmsSheet(() => isShown('lib') && (pager ? draw() : setShelf()));
        if (b.dataset.act === 'addons') return push('account', { open: 'addons' });
        if (b.dataset.act === 'search') return import('./ui.js').then((u) => u.go('search'));
        if (b.dataset.act === 'filters') return filterSheet(seg, view, pager, setFilter);
        if (b.dataset.act === 'surprise') return surpriseSheet(seg, view, pager);
        if (b.dataset.act === 'clear') { setFilter(B.cleared(view.f)); return sideways(); }
        if (b.dataset.act === 'any') return setFilter({ ...view.f, any: true });
        if (b.dataset.act === 'retry') return setShelf();
      }
      const d = e.target.closest('[data-dl]');
      if (d) { const r = DL.waitingFor()[+d.dataset.dl]; if (r) openTitle(DL.itemOf(r)); return; }
      const p = e.target.closest('.poster[data-i]');
      if (p) { const it = items()[+p.dataset.i]; if (it) openTitle(it.versions ? it : { ...it, kind: it.kind || seg }); }
    });
    longPress(root, '.poster[data-i]', (p) => { const it = items()[+p.dataset.i]; if (it) menu(it.name, [{ label: 'Details', icon: 'chevR', run: () => openTitle(it) }]); });
    longPress(root, '[data-dl]', (b) => { const r = DL.waitingFor()[+b.dataset.dl]; if (r) menu(r.name, [{ label: 'Remove from this list', icon: 'close', run: () => DL.remove(r.id) }]); });
    on('downloading', () => { if (isShown('lib') && seg === 'saved') draw(); });
    on('session', () => { view = null; pager = null; });
    on('tmdb', () => { view = null; pager = null; if (isShown('lib') && seg !== 'saved') setShelf(); });
    root.addEventListener('scroll', () => { if (root.scrollTop + root.clientHeight > root.scrollHeight - 900) more(); }, { passive: true });
    on('favs', () => { if (isShown('lib') && seg === 'saved') draw(); });
  },
  enter(root, params) {
    if (params.seg && params.seg !== seg) { seg = params.seg; view = null; pager = null; }
    if (seg !== 'saved') {
      const v = view ? B.fixView(seg, view) : B.loadView(seg);   // (an add-on or the key may have gone away)
      if (!view || !B.same(v, view)) { view = v; pager = null; }
      B.loadSeen().then(() => { if (view?.f.unseen && pager && isShown('lib')) draw(); });
    }
    if (!pager && seg !== 'saved') setShelf(); else { draw(); if (seg === 'saved') DL.check().catch(() => {}); }
  },
};
