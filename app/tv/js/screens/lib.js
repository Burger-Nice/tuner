// Movies and Series: the add-on library (design/ui-v1/home-final/SPEC.md 7). One long scroll per shelf: Popular and New
// (Cinemeta's catalogs, paged 50 at a time), Top rated, the genres, Anime and In Icelandic (TMDB's lists, paged 20; Cinemeta's
// genre catalogs re-filtered when there is no TMDB key), the other add-ons' catalogs, Saved and History. The grid is
// six posters a row (124 px, 20 px gutters from x 58, so every ring stays inside the safe area); scrolled, a solid band
// at the top holds where you are, the focused title and its facts, and the bubble while a key repeats.
// Finding something: several genres at once, genres left out, quick picks and Surprise me are browse.js's
// (design/ui-v1/browse/SPEC.md); this file draws them for the remote.
// The provider's own films and series are never listed here (the owner's decision): a title the provider also has
// opens the provider's page, where its copy is ranked with the add-ons' (shelves.js titleOf).
import { cardArt } from '../startart.js';
import { esc, ic, dot, setHtml, initials } from '../util.js';
import { on, store, scoped, toggleFav, isFav, markWatched } from '../state.js';
import { barHidden, current, go } from '../router.js';
import { focus } from '../focus.js';
import { openOverlay, overlayOpen, contextMenu, toast, scrollList, radioMenu, SPIN } from '../ui.js';
import { anyStreamAddon } from '../imdb.js';
import { WORDS, stepsHtml } from '../noprov.js';
import { addWays } from './addons.js';
import * as SH from '../shelves.js';
import * as TM from '../tmdb.js';
import * as R from '../rows.js';
import * as B from '../browse.js';
import { videoMask } from '../catchup.js';

const COLS = 6, PITCH = 210, COLW = 144, TOP0 = 184, TOPF = 156, BEFORE = 3, AFTER = 4;
const ORDERS = [['popular', 'Popular'], ['new', 'New'], ['top', 'Top rated'], ['az', 'Title A–Z']];
const DEFAULT_G = { movie: ['Comedy', 'Action', 'Drama', 'Sci-Fi'], series: ['Comedy', 'Drama', 'Crime', 'Sci-Fi'] };

export default function lib(kind) {
  const label = kind === 'movie' ? 'Movies' : 'Series';
  let el, grid, view = null, pager = null, list = [], row = 0, inGrid = false, bubbleT = 0, repeatSince = 0, gen = 0, myG = DEFAULT_G[kind], want = 0;
  const loadView = () => { view = B.loadView(kind); };
  const saveView = () => B.saveView(kind, view);
  // ---------- the shelf in use ----------
  const shelfName = () => SH.shelves(kind).find((x) => x.key === view.shelf)?.label || 'Popular';
  const fixedShelf = () => ['popular', 'new', 'top'].includes(view.shelf);
  const sortKey = () => (view.order === 'az' || !fixedShelf() ? view.order : view.shelf);
  // (a fixed shelf names its order only when it's A–Z; Saved and History keep their own order)
  const orderName = () => (['saved', 'history'].includes(view.shelf) || (fixedShelf() && view.order !== 'az') ? '' : ORDERS.find(([k]) => k === view.order)?.[1] || '');
  // "Comedy + Crime, no Horror · Popular"
  const context = () => [B.words(view.f, kind), shelfName(), orderName()].filter(Boolean).join(' · ');
  // the pager for this shelf, order and filter
  function openShelf() {
    pager = B.open(kind, view);
    list = [];
    row = 0;
    const my = ++gen;
    loadMore(my);
  }
  const fCount = () => B.count(view.f);
  // is the filter worked out here, over what has loaded? (else TMDB answers it, and its count is the real one)
  const local = () => !!pager && B.local(pager, view.f);
  function relist() {
    // (a hidden game's video: left out, SPEC 10 of the add-ons)
    let l = B.visible(pager, view.f, kind).filter((it) => !videoMask({ kind: 'movie', id: it.id, name: it.name }));
    if (view.order === 'az') l = [...l].sort((a, b) => a.name.localeCompare(b.name));
    else if (sortKey() === 'new' && !pager.tm && (view.f.inc.length || view.shelf === 'anime')) l = [...l].sort((a, b) => (b.year || 0) - (a.year || 0));
    list = l;
  }
  async function loadMore(my = gen, rounds = 0) {
    if (!pager || pager.end || pager.busy) return;
    const before = list.length;
    draw();
    try { await pager.more(); } catch { if (my !== gen) return; draw(); return; }
    if (my !== gen) return;
    relist();
    // filtered here: keep reading until there are 50 matches (or 10 pages); else until the focus has room below
    const need = Math.max(local() ? 50 : 0, (row + AFTER + 2) * COLS);
    if (!pager.end && list.length < need && rounds < (local() ? 10 : 3) && list.length - before < need) return loadMore(my, rounds + 1);
    draw();
  }
  // ---------- the header and the chips ----------
  // The lists, then what is on (each tag takes itself off), then his genres (on or off), the picker, the other lists
  function chipDefs() {
    const key = TM.hasKey(), mine = myG.slice(0, 4);
    const lists = [['popular', 'Popular'], ['new', 'New'], ...(key ? [['top', 'Top rated']] : [])].map(([k, label]) => ({ k, label, on: k === view.shelf }));
    const on = B.tags(view.f, kind).filter((t) => t.k !== 'mood').map((t) => ({ k: `x:${t.k}:${t.v || ''}`, label: t.label, tag: true, out: t.out, flip: t.flip }));
    const g = mine.filter((x) => !B.stateOf(view.f, x)).map((x) => ({ k: `g:${x}`, label: B.genreLabel(kind, x) }));
    const more = SH.shelves(kind).filter((s) => !['popular', 'new', 'top'].includes(s.key)).map((s) => ({ k: s.key, label: s.label, by: s.by, on: s.key === view.shelf }));
    // (nothing on: a few moods in one press; Pick for me has them all)
    const now = fCount() ? B.picks(kind).find((p) => B.isPick(kind, p.key, view.f)) : null;   // (the mood that's on keeps its name here)
    const moods = (fCount() ? [now].filter(Boolean) : B.picks(kind).slice(0, 3)).map((p) => ({ k: `m:${p.key}`, label: p.label, on: p === now }));
    const cut = { cut: true };
    return [...lists, cut, ...(B.clearable(view.f) ? [{ k: 'clear', label: 'Clear all', quiet: true }] : []), ...moods, ...on, cut, ...g, { k: 'more', label: 'More genres' }, ...more];
  }
  const countLine = () => {
    if (!pager) return '';
    if (view.order === 'az') return `${list.length.toLocaleString()} loaded, A–Z`;
    if (local() && !pager.end) return `${list.length.toLocaleString()} so far${pager.busy ? ' · still looking' : ''}`;
    if (local()) return `${list.length.toLocaleString()} ${B.noun(kind, list.length)}`;
    if (!pager.items.length && !pager.end) return pager.failed ? '' : 'Looking…';
    { const t = pager.totalLabel(); return `${t} ${B.noun(kind, t === '1' ? 1 : 2)}`; }
  };
  function header() {
    // (nothing to list yet: only the name, and the card's button under it)
    if (!anyStreamAddon()) return `<div class="lib-head" data-row><span class="t-head">${label}</span></div>`;
    const chips = chipDefs().map((c) => c.cut ? '<i class="ad-cut"></i>' : `<span class="chip lg fx${c.on ? ' sel' : ''}${c.flip ? ' bw-f' : c.tag ? ` bw-t${c.out ? ' out' : ''}` : ''}${c.quiet ? ' bw-q' : ''}" tabindex="-1" data-chip="${esc(c.k)}">${c.tag && !c.flip ? (c.out ? B.NO : B.TICK) : ''}${c.out ? `<s>${esc(c.label)}</s>` : esc(c.label)}${c.by ? `<span class="ad-by">${esc(c.by)}</span>` : ''}${c.flip ? ic('chevD', 'sm') : c.tag ? B.X : ''}</span>`).join('');
    return `<div class="lib-head" data-row><span class="t-head">${label}</span><span class="t-cap ellipsis bw-cx">${fCount() || fixedShelf() ? '' : `${esc(context())}${dot}`}${esc(countLine())}</span><span class="grow"></span>
      <span class="pillbtn fx" tabindex="-1" data-act="picks">${B.DICE}Pick for me</span>
      <span class="pillbtn fx" tabindex="-1" data-act="filters">${ic('sliders')}Genres &amp; filters${fCount() ? `<span class="cnt">${fCount()}</span>` : ''}</span>
      <span class="pillbtn fx" tabindex="-1" data-act="sort">${ic('sort')}<b>${fixedShelf() && view.order !== 'az' ? 'Sort' : esc(ORDERS.find(([k]) => k === sortKey())?.[1] || 'Popular')}</b></span>
      <span class="pillbtn fx bw-ico" tabindex="-1" data-act="search" aria-label="Search">${ic('search')}</span></div>
      <div class="lib-chips" data-row>${chips}</div>`;
  }
  // ---------- the grid ----------
  function cell(it, i) {
    const art = it.poster ? `<img src="${esc(SH.posterSmall(it.poster))}" alt="" decoding="async" data-ini="${esc(initials(it.name))}">` : '';
    return `<div class="lb-p fx${it.poster ? '' : ' txt'}" tabindex="-1" data-i="${i}" data-key="t:${esc(it.kind)}:${esc(it.imdb || it.id)}" data-hold style="left:${(i % COLS) * COLW}px;top:${Math.floor(i / COLS) * PITCH}px">${art}${it.poster ? '' : `<small>No poster</small><b>${esc(it.name)}</b>`}</div>`;
  }
  // A state card (no add-on, empty, failed, loading): left alone when it hasn't changed (the 'nba' poll redraws often), and
  // focus stays on its button when it has.
  function setState(html) {
    if (grid._state === html && !grid.querySelector('.lb-p')) return;
    const a = document.activeElement, act = grid.contains(a) ? a.dataset.act : null;
    grid.innerHTML = html; grid._state = html;
    const b = act && grid.querySelector(`[data-act="${act}"]`);
    if (b) focus(b);
  }
  const mixed = () => !view.f.any && B.several(view.f);
  const lastTag = () => B.tags(view.f, kind).pop();
  function drawGrid(focusIdx) {
    if (!anyStreamAddon()) {
      setState(`<div class="state big" style="position:relative;margin:-34px auto 0;left:0;width:620px"><div class="st-strip">${cardArt.hubfilms()}</div><b>${WORDS.films[0]}</b>${stepsHtml()}<p class="st-paid">${WORDS.films[2]}</p><span class="row-flex" data-row style="gap:12px;justify-content:center"><span class="btn fx" tabindex="-1" data-act="addons">${WORDS.setFilms}</span></span></div>`);
      grid.style.transform = `translateY(${TOP0}px)`;
      return;
    }
    if (!list.length) {
      const loading = pager && !pager.end && !pager.failed;
      setState(loading ? Array.from({ length: 12 }, (_, i) => `<span class="skb" style="position:absolute;left:${(i % COLS) * COLW}px;top:${Math.floor(i / COLS) * PITCH}px;width:124px;height:186px;border-radius:12px"></span>`).join('')
        : pager?.failed ? `<div class="state big" style="position:relative;margin:24px auto 0;left:0"><div class="ico">${ic('wifiOff')}</div><b>This shelf isn't answering</b><p>Try again in a minute, or pick another shelf.</p><span class="row-flex" data-row style="gap:12px;justify-content:center"><span class="btn fx" tabindex="-1" data-act="retry">Try again</span></span></div>`
        : `<div class="state big" style="position:relative;margin:24px auto 0;left:0"><div class="ico">${ic('sliders')}</div><b>${fCount() ? 'Nothing matches these filters' : 'Nothing here yet'}</b><p>${fCount() ? `Nothing in ${esc(shelfName())} is ${esc(B.words(view.f, kind))}.` : view.shelf === 'saved' ? 'Titles you save show up here.' : view.shelf === 'history' ? 'Titles you watch show up here.' : 'This shelf came back empty. Pick another one, or look again later.'}</p>${fCount() ? `<span class="row-flex" data-row style="gap:12px;justify-content:center">${mixed() ? '<span class="btn fx" tabindex="-1" data-act="any">Any of these genres</span>' : fCount() > 1 ? `<span class="btn fx" tabindex="-1" data-act="last">Take off ${esc(lastTag().label)}</span>` : ''}<span class="${mixed() || fCount() > 1 ? 'btn2' : 'btn'} fx" tabindex="-1" data-act="clear">Clear filters</span></span>` : ''}</div>`);
      grid.style.transform = `translateY(${TOP0}px)`;
      return;
    }
    grid._state = null;
    // the list re-sorted under the focus (A–Z merging a new page, the shield's masks): focus follows the title it was on
    const cur = document.activeElement;
    if (focusIdx == null && cur?.parentElement === grid && cur.dataset.i && cur._t && list[+cur.dataset.i] !== cur._t) {
      const j = list.indexOf(cur._t);
      focusIdx = j >= 0 ? j : Math.min(+cur.dataset.i, list.length - 1);
      row = Math.floor(focusIdx / COLS);
    }
    // at most 8 rows (48 titles) mounted around the focus; the rest are drawn again from the list on the way back
    const a = Math.max(0, row - BEFORE), b = Math.min(Math.ceil(list.length / COLS), row + AFTER + 1);
    const want = new Set();
    for (let r = a; r < b; r++) for (let c = 0; c < COLS; c++) { const i = r * COLS + c; if (i < list.length) want.add(i); }
    for (const node of [...grid.children]) { const i = +node.dataset.i; if (!node.dataset.i || !want.has(i) || node._t !== list[i]) { if (node === document.activeElement && focusIdx == null) continue; node.remove(); } }
    const have = new Set([...grid.children].map((n) => +n.dataset.i));
    let html = '';
    for (const i of want) if (!have.has(i)) html += cell(list[i], i);
    if (html) grid.insertAdjacentHTML('beforeend', html);
    for (const node of grid.children) if (node.dataset.i) node._t = list[+node.dataset.i];
    const rows = Math.ceil(list.length / COLS);
    grid.querySelectorAll('.lb-more').forEach((x) => x.remove());
    if (!pager.end && b >= rows) grid.insertAdjacentHTML('beforeend', pager.failed ? `<div class="lb-more card" style="top:${rows * PITCH}px">${ic('bang')}<span class="grow">The next page didn't come · ▼ tries again</span></div>` : Array.from({ length: COLS }, (_, c) => `<span class="lb-more ad-skel" style="left:${c * COLW}px;top:${rows * PITCH}px"></span>`).join(''));
    grid.style.transform = `translateY(${(inGrid ? TOPF : TOP0) - row * PITCH}px)`;
    if (focusIdx != null) focus(grid.querySelector(`[data-i="${focusIdx}"]`));
  }
  function band() {
    const b = el.querySelector('.lb-band');
    b.hidden = !inGrid;
    el.querySelector('[data-head]').style.visibility = inGrid ? 'hidden' : '';
    barHidden(inGrid && current() === kind);
    if (!inGrid) return;
    const a = document.activeElement, it = a?.closest?.('.lb-p') ? list[+a.dataset.i] : null;
    const ctx = `${label} · ${context()}`;
    const d = it?._d || {};
    const rt = d.runtime || it?.runtime;
    const facts = it ? [it.year ? (kind === 'series' ? `${it.year}–` : String(it.year)) : '', rt ? (kind === 'series' ? `${rt} min` : rt >= 60 ? `${Math.floor(rt / 60)}h ${String(rt % 60).padStart(2, '0')}m` : `${rt} min`) : '', matched(it).slice(0, 3).join(', '), it.rating ? `${it.src === 'tmdb' ? 'Rated' : 'IMDb'} ${it.rating.toFixed(1)}` : ''].filter(Boolean).join('  ·  ') : '';
    setHtml(b.querySelector('.lb-txt'), `<span class="cx">${esc(ctx)}</span><b class="ft">${esc(it?.name || '')}</b><span class="fm">${esc(facts)}</span><p class="pl">${esc(it?.overview || d.overview || '')}</p>`, false);
  }
  // the genres he asked for first, so a poster says why it's here
  const matched = (it) => { const g = it.genres || [], w = (x) => (view.f.inc.some((y) => B.isGenre(kind, x, y)) ? 0 : 1); return [...g].sort((a, b) => w(a) - w(b)); };
  function draw(focusIdx) {
    if (!el || current() !== kind) return;
    setHtml(el.querySelector('[data-head]'), header());
    drawGrid(focusIdx);
    band();
  }
  // ▼ near the end asks for the next page; ◀ ▶ stop at the edges; ▲ from the first row goes to the chips
  function gridHook(dir, cur, repeat) {
    const i = +cur.dataset.i, n = list.length;
    let t = null;
    if (dir === 'left') { if (i % COLS === 0) return false; t = i - 1; }
    else if (dir === 'right') { if (i % COLS === COLS - 1 || i + 1 >= n) return false; t = i + 1; }
    else if (dir === 'up') {
      if (i < COLS) { inGrid = false; row = 0; draw(); const chip = el.querySelector('.lib-chips .chip.sel') || el.querySelector('.lib-chips .chip'); return chip ? focus(chip) : undefined; }
      t = i - COLS;
    } else {
      if (i + COLS < n) t = i + COLS;
      else if (Math.floor(i / COLS) < Math.floor((n - 1) / COLS)) t = n - 1;
      else if (pager.failed) { pager.failed = false; loadMore(); return true; }
      else if (!pager.end) { loadMore(); return true; }   // (on its way: focus stays, even under key repeat)
      else return false;
    }
    move(t, repeat && (dir === 'up' || dir === 'down'));
    return true;
  }
  function move(t, rep) {
    inGrid = true;
    row = Math.floor(t / COLS);
    if (row >= Math.ceil(list.length / COLS) - 2) loadMore();
    drawGrid(t);
    band();
    bubble(rep, t);
  }
  // While ▲▼ repeat: "#313 of 3,000+"
  function bubble(rep, i) {
    const b = el.querySelector('.lb-bubble');
    if (!rep) { repeatSince = 0; b.hidden = true; return; }
    if (!repeatSince) repeatSince = Date.now();
    if (Date.now() - repeatSince < 700) return;
    b.innerHTML = `<b>#${(i + 1).toLocaleString()}</b><span>of ${esc(local() ? `${list.length} so far` : pager.totalLabel())}</span>`;
    b.hidden = false;
    clearTimeout(bubbleT);
    bubbleT = setTimeout(() => (b.hidden = true), 700);
  }
  // ---------- sheets ----------
  function setShelf(shelf, order) {
    const fixed = ['popular', 'new', 'top'].includes(shelf);
    view = B.fixView(kind, { ...view, shelf, order: order || (fixed ? shelf : view.order === 'az' || !ORDERS.some(([k]) => k === view.order) ? 'popular' : view.order) });
    saveView(); openShelf(); draw();
  }
  // From the sheet or a mood straight to the first poster, unless he has moved on while it loaded
  async function toPosters() {
    const my = gen, at = document.activeElement;
    for (let i = 0; i < 40 && !list.length && !pager?.end && !pager?.failed; i++) await new Promise((r) => setTimeout(r, 100));
    const a = document.activeElement;
    if (my === gen && current() === kind && list.length && !overlayOpen() && (a === at || a === document.body || a?.dataset.act === at?.dataset.act)) move(0, false);
    else if (my === gen && current() === kind && !list.length && !overlayOpen()) { const b = grid.querySelector('.btn.fx'); if (b) focus(b); }   // (nothing there: the way out)
  }
  function setFilter(f) {
    if (B.same(f, view.f)) return;
    view = B.fixView(kind, { ...view, f }); saveView(); inGrid = false; openShelf(); draw();
  }
  // Focus after the chips were redrawn: the same chip (a genre moves between his genres and the tags), else the one that
  // took its place
  const chipAt = (k, i) => { const c = el.querySelector(`[data-chip="${CSS.escape(k)}"]`) || [...el.querySelectorAll('.lib-chips .chip')][Math.max(0, i)]; if (c) focus(c); };
  function pressChip(chip) {
    const k = chip.dataset.chip, i = [...el.querySelectorAll('.lib-chips .chip')].indexOf(chip);
    if (k === 'more') return filterSheet();
    chip.blur();   // (it may be gone from the redrawn row, and focus would go to the posters: chipAt puts it back)
    if (k === 'clear') { setFilter(B.cleared(view.f)); return chipAt(view.shelf, 0); }
    if (k.startsWith('m:')) { if (!chip.classList.contains('sel')) return mood(k.slice(2)); setFilter(B.cleared(view.f)); return chipAt(k, i); }
    if (k.startsWith('g:')) { setFilter(B.toggle(view.f, k.slice(2))); return chipAt(`x:${k}`, i); }
    if (k.startsWith('x:')) { const [, a, v] = k.split(':'); setFilter(B.without(view.f, a, v)); return chipAt(k.slice(2), i); }
    setShelf(k);
    chipAt(k, i);
  }
  function sortMenu() {
    const fixed = fixedShelf();
    const rows = ORDERS.filter(([k]) => k !== 'top' || TM.hasKey()).map(([v, l]) => ({ v, l, sub: v === 'az' ? 'What has loaded so far' : '' }));
    if (list.length > 100) rows.push({ v: 'jump', l: 'Jump down the list …' });
    radioMenu({ title: 'Sort by', value: sortKey(), rows, onPick: (v) => {
      if (v === 'jump') return jumpMenu();
      if (fixed && v !== 'az') setShelf(v, v);
      else { view = { ...view, order: v }; saveView(); if (v === 'az') { relist(); row = 0; draw(); } else { openShelf(); draw(); } }
      focus(el.querySelector('[data-act="sort"]'));
    } });
  }
  // The filters: genres in a grid (OK once: want it, twice: leave it out), then the rest. Back keeps what was chosen.
  function filterSheet() {
    let draft = view.f, shown = false;
    const ov = openOverlay(`<div class="sheet bw-sheet"><div class="row-flex" data-row style="gap:12px"><h3 class="grow">Genres &amp; filters</h3><span class="pillbtn fx" tabindex="-1" data-act="reset" style="height:32px;padding:0 14px;font-size:14px">Clear all</span></div>
      <div class="sheet-body"><div class="inner">${B.sheetBody(kind, draft, { tv: true })}</div></div><div class="sheet-foot" data-row><span class="btn btn-full fx" tabindex="-1" data-act="show">${B.showText(kind)}</span><span class="t-cap">or press Back</span></div></div>`, {
      focusSel: '.bw-g.in, .bw-g',
      onClick: (act, t) => {
        if (act === 'show') { shown = true; return ov.close(); }
        const next = act === 'reset' ? B.cleared(draft) : B.press(draft, act, t.dataset);
        if (next) redraw(next, act, t);
      },
      onClose: () => { setFilter(draft); if (shown) toPosters(); },
    });
    const redraw = (next, act, t) => {
      draft = next;
      setHtml(ov.el.querySelector('.inner'), B.sheetBody(kind, draft, { tv: true }), false);
      focus(act === 'reset' ? ov.el.querySelector('.bw-g') : ov.el.querySelector(act === 'genre' ? `.bw-g[data-g="${CSS.escape(t.dataset.g)}"]` : `[data-act="${act}"][data-k="${t.dataset.k}"][data-v="${CSS.escape(t.dataset.v)}"]`));
      tell(draft);
    };
    ov.el.addEventListener('tvhold', (e) => { const t = e.target.closest('.bw-g'); if (t) redraw(B.hold(draft, t.dataset.g), 'genre', t); });
    const tell = B.counter(kind, view, pager, (txt, c) => { const b = ov.el.querySelector('[data-act="show"]'), any = ov.el.querySelector('[data-act="match"][data-v="1"]'); if (b) b.textContent = txt; if (any) any.textContent = B.anyText(kind, c); });
    tell(draft);
    scrollList(ov.el);
  }
  // (a mood is a list of its own: on Saved or an add-on's list it starts from Popular)
  function mood(key) {
    const shelf = fixedShelf() ? view.shelf : 'popular';
    view = { ...view, shelf, order: shelf, f: B.pickFilter(kind, key, view.f) };
    saveView(); inGrid = false; openShelf(); draw(); toPosters();
  }
  // Pick for me: Surprise me, then the moods, two across so they all fit
  function picksMenu() {
    const ps = B.picks(kind), rowOf = (act, icon, l, sub, on) => `<div class="lr fx" tabindex="-1" data-act="${act}">${icon}<span class="grow"><span class="a">${esc(l)}</span><span class="b">${esc(sub)}</span></span>${on ? B.TICK : ''}</div>`;
    const ov = openOverlay(`<div class="sheet bw-sheet"><h3>Pick for me</h3><div class="sheet-body"><div class="inner">
      ${rowOf('surprise', B.DICE, 'Surprise me', `One title from ${fCount() ? B.words(view.f, kind) : label.toLowerCase()}`)}
      <div class="sec">In the mood for: lists picked by hand</div><div class="bw-ps" data-grid data-cols="2">${ps.map((x) => rowOf(x.key, '', x.label, x.sub, B.isPick(kind, x.key, view.f))).join('')}</div></div></div></div>`, {
      onClick: (act) => {
        ov.close();
        if (act === 'surprise') return surprise();
        mood(act);
      },
    });
    scrollList(ov.el);
  }
  // One title, its picture and what it's about; Another one draws again without closing
  async function surprise() {
    let it = null, my = 0;
    const card = () => (!it ? `<div class="bw-wait">${SPIN}<span>Finding one…</span></div>` : `<div class="bw-pic">${it.background || it.poster ? `<img src="${esc(it.background || it.poster)}" alt="">` : ''}</div><div class="bw-tx"><b>${esc(it.name)}</b><span class="fa">${B.facts(it).map(esc).join('<i>·</i>')}</span><p>${esc(it.overview || '')}</p></div>`);
    const ov = openOverlay(`<div class="menu bw-card"><div class="bw-in">${card()}</div><div class="row-flex" data-row style="gap:12px"><span class="btn fx" tabindex="-1" data-act="open">Open</span><span class="btn2 fx" tabindex="-1" data-act="again">${B.DICE}Another one</span><span class="btn2 fx" tabindex="-1" data-act="save">Save</span></div></div>`, {
      onClick: async (act) => {
        if (act === 'again') return next();
        if (!it) return;
        if (act === 'open') { ov.close(); return SH.openItem(it); }
        if (act === 'save') { const x = it; await toggleSaved(x); if (x === it) saved(); }
      },
      onClose: () => { my = -1; },
    });
    // (no title: only Another one is left to press)
    const saved = () => { for (const k of ['open', 'save']) ov.el.querySelector(`[data-act="${k}"]`).hidden = !it; const b = ov.el.querySelector('[data-act="save"]'); b.textContent = it && isFav(favOf(it)) ? 'Saved' : 'Save'; };
    async function next() {
      const id = ++my; it = null;
      const box = ov.el.querySelector('.bw-in');
      const wait = setTimeout(() => { if (id === my) box.innerHTML = card(); }, 250);
      const got = await B.surprise(kind, view, pager).catch(() => undefined);
      clearTimeout(wait);
      if (id !== my) return;
      it = got || null;
      box.innerHTML = it ? card() : `<div class="bw-wait"><span>${got === undefined ? 'The list isn\'t answering. Try again in a minute.' : 'Nothing left in this list that you haven\'t seen. Take a filter off, or pick another list.'}</span></div>`;
      const a = document.activeElement?.dataset.act;
      saved();
      if (!it && a !== 'again') focus(ov.el.querySelector('[data-act="again"]'));
    }
    next();
  }
  const favOf = (it) => ({ kind, id: it.imdb || it.id, key: it.imdb || it.id, name: it.name, poster: it.poster, year: it.year ? String(it.year) : '', addon: { type: kind }, _genres: it.genres });
  async function toggleSaved(it) {
    const fav = favOf(it), id = await SH.imdbOfItem(it);
    if (!id) return toast('Rapt couldn\'t find this title\'s details');
    fav.id = fav.key = id;
    toast(toggleFav(fav) ? `Saved ${it.name}` : `Removed ${it.name}`);
  }
  function jumpMenu() {
    const marks = [0, 100, 250, 500, 1000, 2000].filter((x) => x < list.length);
    radioMenu({ title: 'Jump to', value: null, rows: marks.map((x) => ({ v: String(x), l: x ? `#${x.toLocaleString()}` : 'Top of the list' })), extra: '<div class="t-cap" style="padding:8px 8px 2px">Further down loads as you scroll</div>', onPick: (v) => { const i = +v; move(Math.max(0, i - 1), false); } });   // (#100 is the 100th, as the bubble counts)
  }
  // the genres he watches most come first in the chips (the taste profile, else a sensible default)
  async function learnGenres() {
    try {
      const p = await R.profile();
      const top = Object.entries(p.share).filter(([g]) => SH.GENRES[kind].includes(g)).sort((a, b) => b[1] - a[1]).map(([g]) => g);
      const next = [...new Set([...top, ...DEFAULT_G[kind]])].filter((g) => B.GENRES[kind].includes(g)).slice(0, 4);
      if (next.join() !== myG.join()) { myG = next; if (current() === kind) setHtml(el.querySelector('[data-head]'), header()); }
    } catch {}
  }

  return {
    name: kind,
    mount(root) {
      el = root;
      root.innerHTML = `<div data-head></div><div class="lb-band" hidden><div class="lb-txt"></div><div class="lb-bubble" hidden></div></div><div class="lb-grid" data-grid data-cols="6"></div>`;
      grid = root.querySelector('.lb-grid');
      grid.navHook = gridHook;
      root.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-chip]');
        if (chip) return pressChip(chip);
        const b = e.target.closest('[data-act]');
        const act = b?.dataset.act;
        if (act === 'sort') return sortMenu();
        if (act === 'filters') return filterSheet();
        if (act === 'picks') return picksMenu();
        if (act === 'jump') return jumpMenu();
        if (act === 'search') return go('search', { scope: kind, from: kind });
        if (act === 'addons') return addWays(() => { if (current() === kind) { pager = null; openShelf(); draw(); if (anyStreamAddon()) focus(el.querySelector('.lib-chips .chip.sel')); } });
        if (act === 'retry') { openShelf(); return; }
        if (act === 'clear') { setFilter(B.cleared(view.f)); focus(el.querySelector('.lib-chips .chip.sel')); return; }
        if (act === 'last') { const t = lastTag(); setFilter(B.without(view.f, t.k, t.v)); focus(el.querySelector('.lib-chips .chip.sel')); return; }
        if (act === 'any') { setFilter({ ...view.f, any: true }); focus(el.querySelector('.lib-chips .chip.sel')); return; }
        const card = e.target.closest('.lb-p');
        if (card) SH.openItem(card._t || list[+card.dataset.i]);   // (the title drawn on it)
      });
      root.addEventListener('tvhold', (e) => {
        const card = e.target.closest('.lb-p'); if (!card) return;
        const it = card._t || list[+card.dataset.i]; if (!it) return;
        const fav = favOf(it);
        contextMenu(card, [
          { icon: 'saved', label: isFav(fav) ? 'Remove from Saved' : 'Save to Saved', run: () => toggleSaved(it) },
          { icon: 'check', label: 'Mark watched', run: async () => { const id = await SH.imdbOfItem(it); if (id) { markWatched({ kind: kind === 'series' ? 'series' : 'movie', id, name: it.name, _title: it.name, year: it.year }); toast(`${it.name} is marked watched`); } } },
          { icon: 'info', label: 'Details', run: () => SH.openItem(it) },
        ]);
      });
      root.addEventListener('tvfocus', (e) => {
        if (!e.target.closest('.lb-grid') && inGrid) { inGrid = false; row = 0; draw(); }
        // into the grid from the chips: the grid moves up under the band (the posters carry no caption: the band is it)
        if (e.target.closest('.lb-p')) { if (!inGrid) { inGrid = true; row = Math.floor(+e.target.dataset.i / COLS); drawGrid(); } band(); }
        // A long chip row scrolls sideways so the focused chip is always on screen.
        const strip = e.target.closest('.lib-chips');
        if (strip) {
          const c = e.target, l = c.offsetLeft, r = l + c.offsetWidth;
          if (l < strip.scrollLeft + 8) strip.scrollLeft = Math.max(0, l - 8);
          else if (r > strip.scrollLeft + strip.clientWidth - 8) strip.scrollLeft = r - strip.clientWidth + 8;
          strip.classList.toggle('scrolled', strip.scrollLeft > 0);
        }
      });
      on('session', () => { view = null; pager = null; list = []; });
      on('addons', () => { if (current() === kind) draw(); });
      on('tmdb', () => { if (view) { pager = null; if (current() === kind) { openShelf(); draw(); } } });
      on('progress', () => { if (view?.f.unseen && pager && current() === kind) { relist(); draw(); } });
      on('nba', () => { if (current() === kind && pager) { relist(); drawGrid(); } });   // (the shield's masks follow what you've seen)
    },
    enter(root, params, { fresh }) {
      if (!view) loadView();
      // (a door or a See all: that list, without the filters from before but for what he always leaves out)
      if (params?.shelf) { view = B.fixView(kind, { shelf: params.shelf, order: ['popular', 'new', 'top'].includes(params.shelf) ? params.shelf : 'popular', f: B.cleared(view.f) }); saveView(); pager = null; inGrid = false; }
      else { const v = B.fixView(kind, view); if (!B.same(v, view)) { view = v; pager = null; } }   // (an add-on or the key went away)
      if (!pager) openShelf();
      if (fresh) { inGrid = false; row = 0; }
      draw();
      learnGenres();
      B.loadSeen().then(() => { if (view?.f.unseen && pager && current() === kind) { relist(); draw(); } });
      // the provider's films and series, for its copies of what the add-ons list (once, quietly, after a rest here)
      clearTimeout(want); want = setTimeout(() => { if (current() === kind) SH.warmProvider(kind); }, 800);
    },
    leave() { barHidden(false); clearTimeout(want); },
    key(k) {
      if (!el || current() !== kind || !inGrid) return false;
      if (k === 'chup' || k === 'chdown') { const a = document.activeElement; const i = +a?.dataset?.i || 0; const t = k === 'chdown' ? Math.min(list.length - 1, i + 3 * COLS) : Math.max(0, i - 3 * COLS); move(t, false); return true; }
      return false;
    },
    entry: (root) => root.querySelector(`.lb-p[data-i="${row * COLS}"]`) || root.querySelector('.lb-p') || root.querySelector('.lib-chips .chip.sel'),
    toTop() { if (el.contains(document.activeElement)) document.activeElement.blur(); inGrid = false; row = 0; draw(); },
  };
}
