// Movies and Series (SPEC 3.4, 10): one line (the name, a Genres button, the lists: Popular, New, Top rated, the add-ons'
// catalogs), then the grid, read page by page (shelves.js Pager). Saved titles are the Saved page's.
// The library is the add-ons', never the provider's VOD (the owner's rule).
import { anyStreamAddon } from '../tv/js/imdb.js';
import * as SH from '../tv/js/shelves.js';
import { ic, esc, push, go, isShown, menu, longPress } from './ui.js';
import { posterCard } from './cards.js';
import { openTitle } from './detail.js';

let el, seg = 'movie', shelfKey = 'popular', pager = null, busy = false;
const shelfList = (kind) => [...SH.shelves(kind).filter((s) => !['saved', 'history'].includes(s.src)), ...SH.GENRES[kind].map((g) => SH.genreShelf(kind, g))];
function shelfNow() { const l = shelfList(seg); return l.find((s) => s.key === shelfKey) || l[0]; }
function items() { return pager?.items || []; }
const setHtml = (e, h) => { if (e._h !== h) { e.innerHTML = h; e._h = h; } };
const LISTS = 6;   // the lists shown as words; the rest under More
function draw() {
  if (!el) return;
  const name = seg === 'movie' ? 'Movies' : 'Series';
  if (!anyStreamAddon()) { el.innerHTML = `<div class="lb-top"><h1>${name}</h1></div><div class="state"><b>Add where your films and series come from</b><p>Rapt reads them from your Stremio add-ons. Add one and this page fills up.</p><button class="pill noicon" data-act="addons">Open Add-ons</button></div>`; return; }
  const sh = shelfNow(), all = shelfList(seg), lists = all.filter((s) => s.src !== 'genre');
  const first = lists.slice(0, LISTS), rest = lists.slice(LISTS), out = rest.find((s) => s.key === sh.key);
  const tab = (s) => `<button class="lb-t${s.key === sh.key ? ' sel' : ''}" data-shelf="${esc(s.key)}"${s.key === sh.key ? ' aria-current="true"' : ''}>${esc(s.label)}</button>`;
  const genre = sh.src === 'genre' ? sh.label : '';
  const top = `<div class="lb-top"><h1>${name}</h1><button class="lb-g${genre ? ' on' : ''}" data-act="genres" aria-haspopup="menu">${esc(genre || 'Genres')}${ic('chevD')}</button><div class="lb-tabs">${first.map(tab).join('')}${out ? tab(out) : ''}${rest.length ? `<button class="lb-t" data-act="lists" aria-haspopup="menu">More${ic('chevD')}</button>` : ''}</div><span class="lb-n"></span></div>`;
  const list = items();
  const grid = list.length ? `<div class="lb-grid">${list.map((it, i) => posterCard(it, i)).join('')}</div>` : pager?.failed ? '<div class="state"><b>This list didn\'t load</b><p>The add-on or TMDB did not answer.</p><button class="ghost" data-act="retry">Try again</button></div>' : pager?.end ? '<div class="state"><b>Nothing in this list</b><p>Pick another list or genre.</p></div>' : `<div class="lb-grid">${Array.from({ length: 18 }, () => '<div class="poster"><div class="box sk"></div></div>').join('')}</div>`;
  const y = el.scrollTop;
  // (the line along the top is redrawn only when it changes, so a click on it never lands on a replaced button)
  if (!el.querySelector('.lb-body')) el.innerHTML = '<div class="lb-head"></div><div class="lb-body"></div>';
  setHtml(el.querySelector('.lb-head'), top);
  el.querySelector('.lb-n').textContent = pager ? `${pager.totalLabel()} ${seg === 'movie' ? 'films' : 'series'}` : '';
  setHtml(el.querySelector('.lb-body'), `${grid}${pager && !pager.end && list.length ? '<div class="lb-more"><span class="spin"></span></div>' : ''}`);
  el.scrollTop = y;
}
function pickShelf(k) { shelfKey = k; el.scrollTop = 0; setShelf(); }
function under(b) { const r = b.getBoundingClientRect(); return { x: r.left, y: r.bottom + 8 }; }
function genresMenu(b) {
  const now = shelfNow().key;
  menu('', [...(now.startsWith('g:') ? [{ label: 'All genres', icon: 'back', run: () => pickShelf('popular') }] : []), ...SH.GENRES[seg].map((g) => ({ label: g, icon: now === `g:${g}` ? 'tick' : '', run: () => pickShelf(`g:${g}`) }))], { at: under(b), cls: 'cols' });
}
function listsMenu(b) {
  const now = shelfNow().key;
  menu('', shelfList(seg).filter((s) => s.src !== 'genre').slice(LISTS).map((s) => ({ label: s.label, sub: s.by || '', icon: s.key === now ? 'tick' : '', run: () => pickShelf(s.key) })), { at: under(b) });
}
async function more() {
  if (!pager || busy || pager.end) return;
  busy = true;
  const p = pager;
  try { await p.more(); } catch { /* shown by failed */ }
  busy = false;
  if (p === pager && isShown('lib')) draw();
}
function setShelf() { pager = new SH.Pager(shelfNow()); draw(); more(); }
export default {
  name: 'lib', tab: true,
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-shelf]');
      if (c) return pickShelf(c.dataset.shelf);
      const b = e.target.closest('[data-act]');
      if (b) {
        if (b.dataset.act === 'genres') return genresMenu(b);
        if (b.dataset.act === 'lists') return listsMenu(b);
        if (b.dataset.act === 'addons') return push('account', { open: 'addons' });
        if (b.dataset.act === 'retry') return setShelf();
      }
      const p = e.target.closest('.poster[data-i]');
      if (p) { const it = items()[+p.dataset.i]; if (it) openTitle(it.versions ? it : { ...it, kind: it.kind || seg }); }
    });
    longPress(root, '.poster[data-i]', (p) => { const it = items()[+p.dataset.i]; if (it) menu(it.name, [{ label: 'Details', icon: 'chevR', run: () => openTitle(it) }]); });
    root.addEventListener('scroll', () => { if (root.scrollTop + root.clientHeight > root.scrollHeight - 900) more(); }, { passive: true });
  },
  enter(root, params) {
    if (params.seg === 'saved') { setTimeout(() => go('saved'), 0); return; }
    if (params.seg && params.seg !== seg) { seg = params.seg; shelfKey = 'popular'; pager = null; }
    if (!pager) setShelf(); else draw();
  },
};
