// Rapt's sheets on Home (design/brand-v7/rapt/batch4: home-item, home-why, home-picker; KEYMAP-NOTES "Home's small
// sheets"), built on ui.js's openOverlay so Back, focus layers and sounds work as everywhere. Their plates carry .rapt.
import { esc, initials } from '../util.js';
import { isFav } from '../state.js';
import { push } from '../router.js';
import { focus } from '../focus.js';
import { openOverlay, toast } from '../ui.js';
import { bestChannel, show, reveal, heldLive, gameById } from '../games.js';
import { replaysOf } from '../catchup.js';
import { posterUrl } from '../canvas.js';
import * as R from '../rows.js';
import * as SH from '../shelves.js';
import { act } from './home.js';

// The item's one menu (rule 4: More, or Hold OK): its own rows, then on a row Home made, Why this row? · Hide this row
export function menuOf(it, shelf) {
  if (!it) return [];
  const a = (l, w) => ({ l, run: () => act(it, w) });
  const out = [];
  if (it.t === 'title') out.push(a(isFav(favLite(it.x)) ? 'Remove from Saved' : 'Save', 'save'), a(it.x.kind === 'series' ? 'Play episode 1' : 'Play', 'playnow'), a('Details', 'open'), a('Not interested', 'notwanted'));
  else if (it.t === 'cont') {
    const x = it.p.item;
    if (x.kind === 'rp') out.push(a('Resume', 'resume'), ...(x.game ? [a('From tip-off', 'tipoff'), a('Game page', 'game')] : []), a('Remove from Home', 'remove'));
    else out.push(a('Start over', 'restart'), a('Details', 'details'), a('Mark watched', 'watched'), a('Remove from Home', 'remove'));
  } else if (it.t === 'show') out.push(a(`Play episode ${it.f.next.episode}`, 'playep'), a('Details', 'details'), a(isFav(favLite({ kind: 'series', id: it.f.imdb, name: it.f.name })) ? 'Remove from Saved' : 'Save', 'save'));
  else if (it.t === 'game') {
    const g = gameById(it.g.id) || it.g, live = g.state === 'in' || heldLive(g);
    if (live && bestChannel(g)) out.push(a('Watch live', 'watch'));
    if (g.state !== 'pre' && replaysOf(g)?.length) out.push(a(live ? 'From tip-off' : 'Watch from tip-off', 'tipoff'));
    out.push(a('Game page', 'game'), { l: `${g.away.name} page`, run: () => push('team', { abbr: g.away.abbr }) }, { l: `${g.home.name} page`, run: () => push('team', { abbr: g.home.abbr }) });
    if (show(g)?.hidden) out.push({ l: 'Show the score', run: () => reveal(g.id) });
  } else if (it.t === 'ch') out.push({ l: isFav(it.ch) ? 'Remove from Saved' : 'Save channel', run: () => act(it, 'savech') }, a('Open in the guide', 'guide'));
  if (out.length && shelf?.row && !shelf.row.live) out.push({ l: 'Why this row?', run: () => act({ ...it, r: shelf.row }, 'why') }, { l: 'Hide this row', run: () => act({ ...it, r: shelf.row }, 'hiderow') });
  return out;
}
const favLite = (x) => ({ kind: x.kind, id: x.imdb || x.id, key: x.imdb || x.id, name: x.name });

// The menu: a plate under the actions row, its rows a list (Up / Down, OK does it, Back closes)
export function itemMenu(it, rows, anchor) {
  if (!rows?.length) return null;
  const r = anchor?.getBoundingClientRect?.(), z = parseFloat(document.body.style.zoom) || 1;
  const top = Math.min(540 - 27 - rows.length * 35 - 20, Math.max(120, 318));
  const left = r && r.left / z > 600 ? 600 : 196;
  const ov = openOverlay(`<div class="rapt r-sheet r-menu-plate" style="left:${left}px;top:${top}px"><div data-col>${rows.map((x, i) => `<div class="r-li fx" tabindex="-1" data-act="${i}">${esc(x.l)}</div>`).join('')}</div></div>`, {
    scrim: false,
    onClick: (a) => { const x = rows[+a]; ov.close(); x?.run(); },
  });
  return ov;
}

// Why this row? (home-why): its reason, a few titles behind it, Keep the row · Hide this row
export async function whySheet(row, onHide) {
  const w = await R.whyRow(row).catch(() => ({ title: row.name, lines: [row.reason || ''] }));
  const ov = openOverlay(`<div class="rapt r-veil"></div><div class="rapt r-sheet r-dlg2" role="dialog"><h2>${esc(w.title)}</h2>${w.lines.filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('')}
    <div class="r-act" data-row><span class="r-pill fx" tabindex="-1" data-act="keep">Keep the row</span><span class="r-pill fx" tabindex="-1" data-act="hide">Hide this row</span></div></div>`, {
    scrim: false, focusSel: '[data-act="keep"]',
    onClick: (a) => { ov.close(); if (a === 'hide') onHide?.(); },
  });
  return ov;
}

// Pick what you like (home-picker): the genres six across, Start my rows under them, and the lit genre's first titles
const PICKABLE = ['Comedy', 'Drama', 'Crime', 'Anime', 'Action', 'Sci-Fi', 'Thriller', 'Horror', 'Romance', 'Documentary', 'Fantasy', 'Mystery', 'Animation', 'Family', 'Adventure', 'History', 'War', 'Western'];
const named = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || '');
export function pickSheet(done) {
  let sel = [...R.picked()], previewT = 0, lit = '';
  const line = () => (sel.length ? `${sel.length} of 3 picked · ${named(sel)}` : 'Up to three');
  const startL = () => (sel.length === 3 ? 'Start my rows' : sel.length ? `Start my rows · ${sel.length} of 3` : 'Pick up to 3');
  const ov = openOverlay(`<div class="rapt r-page r-picker">
    <div class="r-back">‹ Home</div>
    <div class="r-pk-h"><div class="r-k">${esc(line())}</div><h1>Pick what you like</h1><div class="r-m">Three genres start your rows. Rapt learns the rest from what you watch.</div></div>
    <div class="r-grid" data-grid data-cols="6">${PICKABLE.map((g) => `<span class="r-g fx${sel.includes(g) ? ' on' : ''}" tabindex="-1" data-act="g" data-v="${esc(g)}">${esc(g === 'Sci-Fi' ? 'Sci-fi' : g)}</span>`).join('')}</div>
    <div class="r-act" data-row><span class="r-pill fx" tabindex="-1" data-act="done">${esc(startL())}</span><span class="r-hint">OK picks or unpicks a genre</span></div>
    <div class="r-pv"><div class="r-name"></div><div class="r-pvrow"></div></div></div>`, {
    scrim: false, focusSel: '.r-g',
    onClose: () => clearTimeout(previewT),
    onClick: (a, t) => {
      if (a === 'g') {
        const g = t.dataset.v;
        if (sel.includes(g)) sel = sel.filter((x) => x !== g);
        else if (sel.length < 3) sel = [...sel, g];
        else { toast('3 of 3 picked · unpick one first'); return; }
        ov.el.querySelectorAll('.r-g').forEach((c) => c.classList.toggle('on', sel.includes(c.dataset.v)));
        ov.el.querySelector('.r-pk-h .r-k').textContent = line();
        ov.el.querySelector('[data-act="done"]').textContent = startL();
        if (sel.length === 3) focus(ov.el.querySelector('[data-act="done"]'));   // (the third pick: Start my rows next)
      } else if (a === 'done') {
        if (!sel.length) return;
        ov.close();
        R.setPicks(sel);
        toast(`Your rows · they start from ${named(sel)}`);
        done?.(sel);
      }
    },
  });
  // the lit genre's first titles, 250 ms after focus rests on it
  const preview = (g) => {
    if (!g || g === lit) return;
    lit = g; clearTimeout(previewT);
    previewT = setTimeout(async () => {
      if (lit !== g || !ov.el?.isConnected) return;   // (closed within the rest: nothing to draw, nothing to ask)
      const name = ov.el.querySelector('.r-pv .r-name'), row = ov.el.querySelector('.r-pvrow');
      if (!name || !row) return;
      name.innerHTML = `${esc(g === 'Sci-Fi' ? 'Sci-fi' : g)}<span>what its row would start with</span>`;
      try {
        const pg = new SH.Pager(g === 'Anime' ? SH.shelves('series').find((s) => s.key === 'anime') || SH.genreShelf('series', 'Animation') : SH.genreShelf('movie', g));
        await pg.more();
        if (lit !== g || !ov.el?.isConnected) return;
        row.innerHTML = pg.items.filter((x) => x.poster).slice(0, 10).map((x) => `<div class="r-p"><span class="r-ini">${esc(initials(x.name))}</span><img src="${esc(posterUrl(x.poster))}" alt="" decoding="async"></div>`).join('');
      } catch { if (lit === g) row.innerHTML = ''; }
    }, 250);
  };
  ov.el.addEventListener('tvfocus', (e) => preview(e.target.dataset?.v));
  preview(ov.el.querySelector('.r-g')?.dataset.v);   // (the sheet opens on the first genre: its titles too)
  return ov;
}
