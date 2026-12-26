// Movies and Series (SPEC 3.4, 10): one line (the name, Genres & filters, Surprise me, the lists: Popular, New, Top rated,
// the add-ons' catalogs), the moods or what is on (browse.js, design/ui-v1/browse/SPEC.md), then the grid, read page by
// page (shelves.js Pager). Saved titles are the Saved page's.
// The library is the add-ons', never the provider's VOD (the owner's rule).
import { cardArt } from '../tv/js/startart.js';
import { WORDS, stepsHtml } from '../tv/js/noprov.js';
import { filmsSheet } from './starter.js';
import { anyStreamAddon } from '../tv/js/imdb.js';
import * as SH from '../tv/js/shelves.js';
import * as B from '../tv/js/browse.js';
import { filterSheet, surpriseSheet, strip } from './finder.js';
import { ic, esc, push, go, isShown, menu, longPress, facts } from './ui.js';
import { posterCard } from './cards.js';
import { openTitle, playNow } from './detail.js';
import { isFav, toggleFav, on } from '../tv/js/state.js';
import { sized } from '../tv/js/util.js';
import { videoMask } from '../tv/js/catchup.js';
import { englishOnly } from '../tv/js/addons.js';

let el, seg = 'movie', view = null, pager = null, busy = false;
const shelfList = (kind) => SH.shelves(kind).filter((s) => !['saved', 'history'].includes(s.src));
function shelfNow() { const l = shelfList(seg); return l.find((s) => s.key === view.shelf) || l[0]; }
function items() { return pager ? B.visible(pager, view.f, seg) : []; }
const setHtml = (e, h) => { if (e._h !== h) { e.innerHTML = h; e._h = h; } };
// the list's own title of the day: one of its first ten with a picture, the same all day, picked once per list
let feat = null, featOf = null;
function featured() {
  if (featOf === pager && feat) return feat;
  const l = items().slice(0, 10).filter((x) => x.background && !videoMask(x));
  featOf = pager; feat = l.length ? l[Math.floor(Date.now() / 864e5) % l.length] : null;
  return feat;
}
function featHtml(it) {
  if (!it) return '';
  const len = it.runtime ? `${Math.floor(it.runtime / 60) ? `${Math.floor(it.runtime / 60)}h ` : ''}${it.runtime % 60}m` : '';
  const line = englishOnly(it.overview);
  return `<div class="pic"><img src="${esc(sized(String(it.background).replace(/\/background\/large\//, '/background/medium/'), 1280))}" alt=""></div>
    <div class="tx">${it.logo ? `<img class="logo" src="${esc(it.logo)}" alt="${esc(it.name)}">` : `<h2>${esc(it.name)}</h2>`}<div class="facts">${facts([it.year ? String(it.year) : '', (it.genres || []).slice(0, 2).join(', '), len, it.rating ? `IMDb ${(+it.rating).toFixed(1)}` : ''].filter(Boolean))}</div>${line ? `<p>${esc(line)}</p>` : ''}
    <div class="act"><button class="pill" data-act="fplay">${ic('play')}Play</button><button class="ghost" data-act="fopen">Details</button></div></div>`;
}
const LISTS = 6;   // the lists shown as words; the rest under More
function draw() {
  if (!el) return;
  const name = seg === 'movie' ? 'Movies' : 'Series';
  if (!anyStreamAddon()) { el.innerHTML = `<div class="lb-top"><h1>${name}</h1></div><div class="state st-live"><div class="st-strip">${cardArt.hubfilms()}</div><b>${WORDS.films[0]}</b><p>${WORDS.films[1]}</p>${stepsHtml()}<p class="st-paid">${WORDS.films[2]}</p><button class="pill noicon" data-act="bring">${WORDS.setFilms}</button></div>`; return; }
  const sh = shelfNow(), lists = shelfList(seg), n = B.count(view.f);
  const first = lists.slice(0, LISTS), rest = lists.slice(LISTS), out = rest.find((s) => s.key === sh.key);
  const tab = (s) => `<button class="lb-t${s.key === sh.key ? ' sel' : ''}" data-shelf="${esc(s.key)}"${s.key === sh.key ? ' aria-current="true"' : ''}>${esc(s.label)}</button>`;
  const top = `<div class="lb-top"><h1>${name}</h1><button class="lb-g${n ? ' on' : ''}" data-act="filters" aria-haspopup="dialog">${ic('sliders')}Genres &amp; filters${n ? `<span class="cnt">${n}</span>` : ''}</button><button class="lb-g" data-act="surprise">${B.DICE}Surprise me</button><div class="lb-tabs">${first.map(tab).join('')}${out ? tab(out) : ''}${rest.length ? `<button class="lb-t" data-act="lists" aria-haspopup="menu">More${ic('chevD')}</button>` : ''}</div><span class="lb-n"></span></div>`;
  const list = items();
  const grid = list.length ? `<div class="lb-grid">${list.map((it, i) => posterCard(it, i)).join('')}</div>` : pager?.failed ? '<div class="state"><b>This list didn\'t load</b><p>The add-on or TMDB did not answer.</p><button class="ghost" data-act="retry">Try again</button></div>' : pager?.end ? emptyHtml() : `<div class="lb-grid">${Array.from({ length: 18 }, () => '<div class="poster"><div class="box sk"></div></div>').join('')}</div>`;
  const y = el.scrollTop;
  // (the line along the top is redrawn only when it changes, so a click on it never lands on a replaced button)
  if (!el.querySelector('.lb-body')) el.innerHTML = '<div class="lb-head"></div><div class="lb-fe"></div><div class="lb-strip"></div><div class="lb-body"></div>';
  setHtml(el.querySelector('.lb-head'), top);
  el.querySelector('.lb-n').textContent = B.countText(pager, view.f, seg);
  // (with a filter on, what matches comes first: no title of the day)
  setHtml(el.querySelector('.lb-fe'), n ? '' : featHtml(featured()));
  setHtml(el.querySelector('.lb-strip'), strip(seg, view.f));
  setHtml(el.querySelector('.lb-body'), `${grid}${pager && !pager.end && list.length ? '<div class="lb-more"><span class="spin"></span></div>' : ''}`);
  el.scrollTop = y;
}
function emptyHtml() {
  const f = view.f, mix = !f.any && B.several(f), last = B.tags(f, seg).pop();
  if (!B.count(f)) return '<div class="state"><b>Nothing in this list</b><p>Pick another list.</p></div>';
  return `<div class="state"><b>Nothing matches</b><p>Nothing in ${esc(shelfNow().label)} is ${esc(B.words(f, seg))}.</p><div class="bw-act">${mix ? '<button class="pill noicon" data-act="any">Any of these genres</button>' : B.count(f) > 1 ? `<button class="pill noicon" data-tag="${last.k}" data-v="${esc(last.v || '')}">Take off ${esc(last.label)}</button>` : ''}<button class="ghost" data-act="clear">Clear filters</button></div></div>`;
}
function posterMenu(it) {
  const t = SH.asTitle(it, it.imdb || it.id);
  menu(it.name, [{ label: 'Play now', icon: 'play', key: 'Shift Enter', run: () => playNow(it) }, { label: 'Details', icon: 'chevR', key: 'Enter', run: () => openTitle(it) }, { label: isFav(t) ? 'Remove from Saved' : 'Save', icon: 'heart', key: 'S', run: () => toggleFav(t) }]);
}
function pickShelf(k) { view = B.fixView(seg, { ...view, shelf: k, order: 'popular' }); keep(); }
function setFilter(f, shelf) { if (B.same(f, view.f) && !shelf) return; view = B.fixView(seg, { ...view, ...(shelf ? { shelf, order: shelf } : {}), f }); keep(); }
const mood = (k) => setFilter(B.pickFilter(seg, k, view.f), ['popular', 'new', 'top'].includes(view.shelf) ? view.shelf : 'popular');
function keep() { B.saveView(seg, view); el.scrollTop = 0; setShelf(); }
function under(b) { const r = b.getBoundingClientRect(); return { x: r.left, y: r.bottom + 8 }; }
function listsMenu(b) {
  const now = shelfNow().key;
  menu('', shelfList(seg).slice(LISTS).map((s) => ({ label: s.label, sub: s.by || '', icon: s.key === now ? 'tick' : '', run: () => pickShelf(s.key) })), { at: under(b) });
}
async function more() {
  if (!pager || busy || pager.end) return;
  busy = true;
  const p = pager;
  try { await B.fill(p, view.f, seg, 12); } catch { /* shown by failed */ }
  busy = false;
  if (p === pager && isShown('lib')) draw();
}
function setShelf() { pager = B.open(seg, view); busy = false; draw(); more(); }
export default {
  name: 'lib', tab: true,
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-shelf]');
      if (c) return pickShelf(c.dataset.shelf);
      const m = e.target.closest('[data-pick]');
      if (m) return mood(m.dataset.pick);
      const tg = e.target.closest('[data-tag]');
      if (tg) return setFilter(B.without(view.f, tg.dataset.tag, tg.dataset.v));
      const b = e.target.closest('[data-act]');
      if (b) {
        if (b.dataset.act === 'filters') return filterSheet(seg, view, pager, setFilter);
        if (b.dataset.act === 'surprise') return surpriseSheet(seg, view, pager);
        if (b.dataset.act === 'clear') return setFilter(B.cleared(view.f));
        if (b.dataset.act === 'any') return setFilter({ ...view.f, any: true });
        if (b.dataset.act === 'fplay') return feat && playNow({ ...feat, kind: feat.kind || seg });
        if (b.dataset.act === 'fopen') return feat && openTitle({ ...feat, kind: feat.kind || seg });
        if (b.dataset.act === 'moods') return menu('', B.picks(seg).map((x) => ({ label: x.label, sub: x.sub, icon: B.isPick(seg, x.key, view.f) ? 'tick' : '', run: () => mood(x.key) })), { at: under(b) });
        if (b.dataset.act === 'lists') return listsMenu(b);
        if (b.dataset.act === 'bring') return filmsSheet(() => isShown('lib') && (pager ? draw() : setShelf()));
        if (b.dataset.act === 'addons') return push('account', { open: 'addons' });
        if (b.dataset.act === 'retry') return setShelf();
      }
      const p = e.target.closest('.poster[data-i]');
      if (p) { const it = items()[+p.dataset.i], d = e.target.closest('[data-pd]')?.dataset.pd; if (!it) return; const t = it.versions ? it : { ...it, kind: it.kind || seg }; if (d === 'play') return playNow(t); if (d === 'more') return posterMenu(t); openTitle(t); }
    });
    longPress(root, '.poster[data-i]', (p) => { const it = items()[+p.dataset.i]; if (it) posterMenu({ ...it, kind: it.kind || seg }); });
    on('session', () => { view = null; pager = null; });
    on('tmdb', () => { pager = null; view = null; if (isShown('lib')) { view = B.loadView(seg); setShelf(); } });
    root.addEventListener('scroll', () => { if (root.scrollTop + root.clientHeight > root.scrollHeight - 900) more(); }, { passive: true });
  },
  enter(root, params) {
    B.loadSeen().then(() => { if (view?.f.unseen && pager && isShown('lib')) draw(); });
    if (params.seg === 'saved') { setTimeout(() => go('saved'), 0); return; }
    if (params.seg && params.seg !== seg) { seg = params.seg; pager = null; view = null; }
    const v = view ? B.fixView(seg, view) : B.loadView(seg);   // (an add-on or the key may have gone away)
    if (!view || !B.same(v, view)) { view = v; pager = null; }
    if (!pager) setShelf(); else draw();
  },
};
