// Saved (desktop SPEC 5.7): the TV's chips (Channels · Movies · Series · History) as a segmented control; favourite
// channels reorder by dragging the grip (Alt ↑ ↓ from the keyboard); the side card says what the order drives.
import { cardArt } from '../tv/js/startart.js';
import { filmsSheet } from './starter.js';
import { anyStreamAddon } from '../tv/js/imdb.js';
import { hm } from '../tv/js/util.js';
import { noProvider, WORDS } from '../tv/js/noprov.js';
import { S, on, emit, favList, setFavOrder, isFav, toggleFav, continueRows } from '../tv/js/state.js';
import { catalog } from '../tv/js/catalog.js';
import { guideNow, onNow } from '../tv/js/guide.js';
import { programmeView } from '../tv/js/catchup.js';
import { playLive } from '../tv/js/player.js';
import { resumeItem } from '../tv/js/actions.js';
import { keyOf } from '../tv/js/util.js';
import * as SH from '../tv/js/shelves.js';
import * as DL from '../tv/js/downloads.js';
import { ic, esc, go, isShown, menu, longPress, tileOf, cleanCh } from './ui.js';
import { posterCard } from './cards.js';
import { contCard } from '../tv/js/contcard.js';
import { CW, onMeta } from './home.js';
import { openTitle, playNow } from './detail.js';

let el, seg = '';
const chans = () => favList('live').map((f) => catalog.live?.byId.get(f.id) || f).filter(Boolean);
const watched = () => S.recents.map((id) => catalog.live?.byId.get(id)).filter((c) => c && !c._sep && !isFav(c)).slice(0, 8);
// what he watched, or else the start of his own list, so there is always something to star
const recent = () => { const w = watched(); return w.length ? w : (catalog.live?.items || []).filter((c) => !c._sep && !isFav(c)).slice(0, 12); };
// (with no add-on that plays, the Movies page is empty too: the way to one instead)
const browse = (k) => (anyStreamAddon() ? [k, k === 'movie' ? 'Browse movies' : 'Browse series'] : ['bring', 'Bring your add-ons']);
const card = (art, b, p, act, verb) => `<div class="state st-live"><div class="st-strip">${art()}</div><b>${b}</b><p>${p}</p><button class="pill noicon" data-act="${act}">${verb}</button></div>`;
function emptyChannels() {
  if (noProvider()) return card(cardArt.hubtv, WORDS.live[0], WORDS.live[1], 'addprov', WORDS.add);
  const list = recent();
  return `<div class="sv-empty"><b>Keep the channels you watch here</b><p>Star one and it comes first in Live, and in the player when you change channel.</p><button class="ghost" data-act="live">Open Live</button></div>${list.length ? `<h2 class="sv-h">${watched().length ? 'Watched recently' : 'From your channels'}</h2><div class="sv-list">${list.map((c, i) => { const p = onNow(guideNow(c)); return `<div class="sv-ch">${tileOf(c)}<button class="col" data-tuner="${i}"><b>${esc(cleanCh(c.name))}</b><small>${esc(p ? `${programmeView(c, p).title} · until ${hm(p.end)}` : c.num ? `Channel ${c.num}` : '')}</small></button><button class="ib off" data-fav="${i}" aria-label="Save" data-tip="Save">${ic('star')}</button></div>`; }).join('')}</div>` : ''}`;
}
const empty = (b, p, act, verb) => (act === 'bring' ? card(cardArt.hubfilms, WORDS.saved[0], WORDS.saved[1], act, verb) : `<div class="sv-empty"><b>${b}</b><p>${p}</p><button class="pill noicon" data-act="${act}">${verb}</button></div>`);
const filled = (k) => (k === 'channels' ? chans().length : k === 'history' ? continueRows().length : k === 'downloading' ? DL.waitingFor().length : itemsOf(k).length);
function draw() {
  if (!el) return;
  if (!seg) seg = ['channels', 'movie', 'series', 'history', 'downloading'].find(filled) || (noProvider() ? 'movie' : 'channels');   // the first tab with something in it
  const segs = [...(noProvider() ? [] : [['channels', 'Channels']]), ['movie', 'Movies'], ['series', 'Series'], ['history', 'History'], ...(noProvider() ? [['channels', 'Channels']] : []), ...(seg === 'downloading' || filled('downloading') ? [['downloading', 'Downloading']] : [])].map(([k, l]) => `<button class="lb-t${k === seg ? ' sel' : ''}" data-seg="${k}">${l}</button>`).join('');
  let body = '';
  if (seg === 'channels') {
    const list = chans();
    body = list.length ? `<p class="sv-hint">Drag to reorder. Live and the player (Page Up, Page Down) follow this order.</p><div class="sv-list">${list.map((c, i) => { const p = onNow(guideNow(c)); return `<div class="sv-ch" draggable="true" data-i="${i}"><span class="grip" data-tip="Drag to reorder · Alt ↑ ↓">${ic('grip')}</span><span class="no">${i + 1}</span>${tileOf(c)}<button class="col" data-tune="${i}"><b>${esc(cleanCh(c.name))}</b><small>${esc(p ? `${programmeView(c, p).title} · until ${hm(p.end)}` : c.num ? `Channel ${c.num}` : '')}</small></button><button class="ib" data-unfav="${i}" aria-label="Remove">${ic('star')}</button></div>`; }).join('')}</div>`
      : emptyChannels();
  } else if (seg === 'history') {
    const rows = continueRows();
    body = rows.length ? `<div class="sv-grid hist">${rows.map((p, i) => contCard({ cont: p }, i, { ...CW, over: `<span class="go">${ic('play')}</span>`, done: soonHistory })).join('')}</div>` : empty('Nothing started yet', 'What you start and don\'t finish waits here, at the minute you left it.', ...browse('movie'));
  } else if (seg === 'downloading') {
    const l = DL.waitingFor();
    body = l.length ? `<p class="sv-hint">Your debrid service is fetching these. Open one to play it once it's there.</p><div class="sv-list">${l.map((r, i) => `<div class="sv-ch dl">${r.poster ? `<img class="dlp" src="${esc(r.poster)}" alt="">` : ''}<button class="col" data-dl="${i}"><b>${esc(r.name)}</b><small>${esc(DL.lineOf(r))}</small></button><button class="ib off" data-undl="${i}" aria-label="Remove" data-tip="Remove from this list">${ic('close')}</button></div>`).join('')}</div>` : empty('Nothing is downloading', 'A film or an episode your debrid service still has to fetch waits here.', ...browse('movie'));
  } else {
    const items = itemsOf(seg);
    body = items.length ? `<div class="lb-grid">${items.map((it, i) => posterCard(it, i)).join('')}</div>` : seg === 'movie' ? empty('Save films for later', 'Press Save on a film\'s page, or S while the pointer is on its poster.', ...browse('movie')) : empty('Save series to follow', 'Press Save on a series\' page, or S while the pointer is on its poster.', ...browse('series'));
  }
  el.innerHTML = `<div class="lb-head"><div class="lb-top"><h1>Saved</h1><div class="lb-tabs">${segs}</div></div></div>${body}`;
}
let histT = 0;
const soonHistory = () => { clearTimeout(histT); histT = setTimeout(() => { if (seg === 'history' && isShown('saved')) draw(); }, 150); };
onMeta.add(soonHistory);
const savedMenu = (it) => menu(it.name, [{ label: 'Play now', icon: 'play', run: () => playNow(it) }, { label: 'Details', icon: 'chevR', run: () => openTitle(it) }, { label: isFav(it) ? 'Remove from Saved' : 'Save', icon: 'heart', run: () => toggleFav(SH.asTitle(it, it.imdb || it.id)) }]);
const itemsOf = (k) => [...SH.savedItems(k), ...favList(k).filter((f) => !String(f.id).startsWith('tt') && !f.addon)];
const itemsNow = () => (seg === 'movie' || seg === 'series' ? itemsOf(seg) : []);
function move(i, d) {
  const list = favList('live'), j = i + d;
  if (j < 0 || j >= list.length) return;
  const keys = list.map((f) => keyOf(f));
  [keys[i], keys[j]] = [keys[j], keys[i]];
  setFavOrder(keys);
  draw();
  el.querySelector(`.sv-ch[data-i="${j}"] .col`)?.focus();
}
export default {
  name: 'saved', tab: true,
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const s = e.target.closest('[data-seg]'); if (s) { seg = s.dataset.seg; draw(); if (seg === 'downloading') DL.check().catch(() => {}); return; }
      const dl = e.target.closest('[data-dl]'); if (dl) { const r = DL.waitingFor()[+dl.dataset.dl]; if (r) openTitle(DL.itemOf(r)); return; }
      const ud = e.target.closest('[data-undl]'); if (ud) { const r = DL.waitingFor()[+ud.dataset.undl]; if (r) DL.remove(r.id); return; }
      const t = e.target.closest('[data-tune]'); if (t) { const list = chans(), ch = list[+t.dataset.tune]; if (ch) playLive(ch, list, 'Saved'); return; }
      const rt = e.target.closest('[data-tuner]'); if (rt) { const ch = recent()[+rt.dataset.tuner]; if (ch) playLive(ch, catalog.live?.items || [ch], 'All channels'); return; }
      const fv = e.target.closest('[data-fav]'); if (fv) { const ch = recent()[+fv.dataset.fav]; if (ch) toggleFav(ch); return; }
      const ac = e.target.closest('[data-act]')?.dataset.act; if (ac === 'live') return go('live'); if (ac === 'addprov') return emit('add-provider'); if (ac === 'bring') return filmsSheet(() => isShown('saved') && draw()); if (ac === 'movie' || ac === 'series') return go('lib', { seg: ac });
      const u = e.target.closest('[data-unfav]'); if (u) { const ch = chans()[+u.dataset.unfav]; if (ch) toggleFav(ch); return; }
      const p = e.target.closest('.poster[data-i]'); if (p) { const it = itemsNow()[+p.dataset.i], d = e.target.closest('[data-pd]')?.dataset.pd; if (it) (d === 'play' ? playNow : d === 'more' ? savedMenu : openTitle)(it); return; }
      const w = e.target.closest('.cw[data-i]'); if (w) { const r = continueRows()[+w.dataset.i]; if (r) resumeItem(r.item); }
    });
    longPress(root, '.poster[data-i]', (p) => { const it = itemsNow()[+p.dataset.i]; if (it) savedMenu(it); });
    // drag the grip to reorder
    let from = -1;
    root.addEventListener('dragstart', (e) => { const r = e.target.closest('.sv-ch'); if (!r) return; from = +r.dataset.i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-airglow', `c:${chans()[from]?.id}`); });
    root.addEventListener('dragover', (e) => { if (from >= 0 && e.target.closest('.sv-ch')) e.preventDefault(); });
    root.addEventListener('drop', (e) => { const r = e.target.closest('.sv-ch'); if (!r || from < 0) return; e.preventDefault(); const to = +r.dataset.i; const keys = favList('live').map((f) => keyOf(f)); const [k] = keys.splice(from, 1); keys.splice(to, 0, k); setFavOrder(keys); from = -1; draw(); });
    root.addEventListener('keydown', (e) => { if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return; const r = e.target.closest('.sv-ch'); if (!r) return; e.preventDefault(); e.stopPropagation(); move(+r.dataset.i, e.key === 'ArrowUp' ? -1 : 1); }, true);
    on('favs', () => { if (isShown('saved')) draw(); });
    on('downloading', () => { if (isShown('saved')) draw(); });
  },
  enter(root, params) { if (params.seg) seg = params.seg; draw(); if (seg === 'downloading') DL.check().catch(() => {}); },
};
