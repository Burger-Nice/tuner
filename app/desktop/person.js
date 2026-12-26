// A person's page on Windows and the iPhone (design/ui-v1/people/SPEC.md; one file, copied to both apps): the photo, who
// they are, a short biography (a press opens the rest), Known for, and everything they made behind a chip each.
// openPerson({ tmdb, imdb, name, photo }) opens it for anyone; any of them may be missing. Safe over the player: on
// Windows it steps aside by itself (main.js), on the iPhone it closes first.
import * as P from '../tv/js/people.js';
import { ic, esc, push, back, isShown, facts, menu, longPress } from './ui.js';
import { isFav, toggleFav, on } from '../tv/js/state.js';
import { resumeFilm } from '../tv/js/player.js';
import { isSeen, loadSeen } from '../tv/js/browse.js';
import { photoBy } from '../tv/js/who/who.js';
import * as R from '../tv/js/rows.js';
import * as SH from '../tv/js/shelves.js';
import { toast } from '../tv/js/ui.js';
import { posterCard } from './cards.js';
import * as detail from './detail.js';
import * as player from './player.js';

let el, who = null, d = null, fail = false, open = false, sec = '', my = 0, film = '', by = '';   // film: the title he came from, in the player; Back plays on
export const personCard = (p, i) => P.cardHtml(p, i);
export function openPerson(p) {
  if (!p || !(p.tmdb || p.imdb || p.name)) return;
  player.leavePlayer?.();
  push('person', { p: { tmdb: +p.tmdb || 0, imdb: p.imdb || '', name: p.name || '', photo: p.photo || '', ...(p.film ? { film: p.film, role: p.role || '' } : {}) } });
}
let sort = 'new';   // a long list: the newest first, or the top rated (Known for already has the best known)
const LONG = 24;
const sorted = (r) => (sort === 'top' && r.items.length > LONG && r.key !== 'soon' ? { ...r, items: [...r.items].sort((a, b) => (b.top || 0) - (a.top || 0)) } : r);
const watched = (it) => it.kind === 'movie' && isSeen(it);   // (a series he has begun isn't one he has seen)
const STACK = innerWidth < 600;   // (the iPhone's posters: the part on a line of its own)
const known = () => d?.rows.find((r) => r.key === 'known');
const secs = () => (d?.rows || []).filter((r) => r.key !== 'known');
const cards = (r, tag) => r.items.map((it, i) => posterCard(it, i, { sub: P.under(it, r.key) }).replace('class="poster"', `class="poster" data-pt="${tag}:${r.at ? r.at.get(it) : i}"`).replace('<div class="box">', watched(it) ? `<div class="box"><span class="pn-seen" aria-label="Watched">${ic('tick')}</span>` : '<div class="box">').replace(/<div class="cap">([^<]*)<small/, '<div class="cap"><span class="nm">$1</span><small')).join('');
function draw() {
  if (!el || !who) return;
  const name = d?.name || who.name, photo = d?.photo || who.photo, note = d && !d.full && d.rows.some((r) => r.items.length) ? P.whyPlain() : '';
  const all = secs(), cur = all.find((r) => r.key === sec) || all[0], kn = known();
  const chips = all.length > 1 ? all.map((r) => `<button class="chip${r === cur ? ' sel' : ''}" data-sec="${r.key}">${esc(r.title)} <small>${r.items.length}</small></button>`).join('') : '';
  const best = cur && sorted(cur), long = cur?.items.length > LONG && cur.key !== 'soon' && cur.items.some((x) => x.top);
  if (best && best !== cur) best.at = new Map(cur.items.map((x, i) => [x, i]));
  const beside = long && (!STACK || all.length < 3);   // (the iPhone's order stands beside one or two chips, under more)
  const pick = STACK ? `<div class="pn-sort"><button class="chip" data-act="order">${ic('sort')}${sort === 'top' ? 'Top rated' : 'Newest'}</button></div>`
    : `<div class="pn-sort" role="group" aria-label="Sort"><button${sort === 'new' ? ' class="sel"' : ''} data-sort="new">Newest</button><button${sort === 'top' ? ' class="sel"' : ''} data-sort="top">Top rated</button></div>`;
  const body = fail ? `<div class="state"><div class="ico">${ic('bang')}</div><b>Couldn't get ${esc(name)}'s movies and series</b><p>${P.noAnswer()}</p><button class="pill noicon" data-act="again">Try again</button></div>`
    : !d ? `<div class="pn-lines b">${'<i class="sk"></i>'.repeat(4)}</div><div class="pn-sk" aria-label="Looking up their films and series">${'<i class="sk"></i>'.repeat(12)}</div>`
    : !all.length ? `<div class="state"><div class="ico">${ic('search')}</div><b>${esc(P.nothing(name)[0])}</b><p>${P.nothing(name)[1]}</p>${film ? '' : '<button class="pill noicon" data-act="back">Go back</button>'}</div>`
    : `${kn ? `<div class="row"><div class="sec-h">Known for</div><div class="cards">${cards(kn, 'known')}</div></div>` : ''}
    ${all.length > 1 ? `<div class="chips pn-chips">${chips}${beside ? pick : ''}</div>` : `<div class="sec-h pn-one">${esc(cur.title)}<small>${cur.items.length}</small>${beside ? pick : ''}</div>`}${long && !beside ? pick : ''}<div class="lb-grid">${cards(best, cur.key)}</div>`;
  const sx = el.querySelector('.cards')?.scrollLeft || 0, y = el.scrollTop;
  el.innerHTML = `${d?.back ? `<div class="dt-pic pn-pic"><img src="${esc(d.back)}" alt=""><div class="cap"></div><div class="st"></div><div class="sb"></div></div>` : ''}
    <button class="disc l" data-act="back" aria-label="Back">${ic('back')}</button>
    <div class="pn-top"><div class="pn-ph"><i>${esc(P.initials(name))}</i>${photo ? `<img src="${esc(photo)}" alt="" onerror="this.remove()">` : ''}</div>
    <div class="pn-h"><div class="pn-n"><h1>${esc(name)}</h1>${!d && !fail ? `<div class="pn-lines">${'<i class="sk"></i>'.repeat(6)}</div>` : `<div class="facts">${facts([film ? `${who.role || 'In'} ${who.role ? 'in ' : ''}${film}` : d?.job, ...(d?.facts || [])])}</div>`}${film ? `<button class="ghost pn-film" data-act="back">${ic('play')}<span>Back to ${esc(film)}</span></button>` : ''}${by && photo === who.photo ? `<small class="pn-by">Photo: ${esc(by)}</small>` : ''}</div>${d?.bio ? `<button class="pn-bio${open ? ' open' : ''}" data-act="bio" aria-expanded="${open}"><span class="tx">${esc(d.bio)}</span><span class="mo">${open ? 'Less' : 'More'}</span></button>` : P.half(d) ? `<div class="pn-note">${P.HALF}<button class="ghost sm" data-act="again">Try again</button></div>` : note ? `<div class="pn-note">${esc(note)}</div>` : ''}</div></div>${body}<div class="pn-bar"><b>${esc(name)}${long && STACK ? `<small>${sort === 'top' ? 'Top rated' : 'Newest'}</small>` : ''}</b><span class="pn-bc chips">${chips}</span>${!long ? '' : STACK ? `<button class="pn-so" data-act="order" aria-label="Sort">${ic('sort')}</button>` : pick}</div>`;
  el.scrollTop = y;
  let top = null;   // (a fact that starts a new line drops the dot before it)
  for (const s of el.querySelectorAll('.pn-n .facts > span')) { s.classList.toggle('wrap', top != null && s.offsetTop > top + 2); top = s.offsetTop; }
  const b = el.querySelector('.pn-bio'), tx = b?.firstElementChild;   // (a biography that fits has nothing more to open)
  if (b && !open && tx.scrollHeight <= tx.clientHeight + 1) { b.classList.add('fits'); b.disabled = true; }
  widths();
  if (sx) el.querySelector('.cards')?.scrollTo({ left: sx, behavior: 'instant' });
}
// Windows: Known for's posters as wide as the grid's under it, whatever the window
function widths() {
  const g = !STACK && el?.querySelector('.lb-grid'), w = g ? parseFloat(getComputedStyle(g).gridTemplateColumns) : 0;
  if (w) el.style.setProperty('--pw', `${w}px`);
}
// (a photo that came with the cast: the photographer's licence asks for the name)
function credit() { const mine = who; by = ''; if (who.photo) photoBy(who.photo).then((s) => { if (who === mine && s) { by = s; draw(); } }); }
const itemOf = (c) => { const [k, i] = c.dataset.pt.split(':'); return d?.rows.find((r) => r.key === k)?.items[+i]; };
function notWanted(it) { R.notWanted(it); toast(`${it.name} won't be suggested for 30 days`); }
async function save(it) {
  if (!await SH.imdbOfItem(it).catch(() => '')) return toast('Rapt couldn\'t find this title\'s details');
  const t = SH.asTitle(it, it.imdb || it.id); toggleFav(t); toast(isFav(t) ? `${it.name} is saved` : `${it.name} left Saved`);
}
// A hold or a right-click on a poster, as on Home (Saved knows a title by its IMDb id: that first)
async function more(it) {
  const mine = who;
  await Promise.race([SH.imdbOfItem(it).catch(() => ''), new Promise((ok) => setTimeout(ok, 800))]);
  if (who !== mine || !isShown('person')) return;
  const t = () => SH.asTitle(it, it.imdb || it.id);
  menu(it.name, [detail.playNow ? { label: 'Play now', icon: 'play', key: 'Shift Enter', run: () => detail.playNow(it) } : null, { label: 'Details', icon: 'chevR', key: 'Enter', run: () => detail.openTitle(it) }, { label: isFav(t()) ? 'Remove from Saved' : 'Save', icon: 'heart', key: 'S', run: () => save(it) },
    { label: 'Not interested', icon: 'close', key: 'X', run: () => notWanted(it) }]);
}
// Scrolled past the name, it stands in a bar on top; on Windows with the chips, once those are past it too
function bar() {
  el.classList.toggle('past', el.scrollTop > 150);
  const c = el.querySelector('.pn-chips, .pn-one'), b = el.querySelector('.pn-bar');
  if (c && b) el.classList.toggle('pastc', c.getBoundingClientRect().top < b.getBoundingClientRect().bottom);
  const a = document.activeElement, on = el.classList.contains('pastc');   // (the chips under the bar are hidden: the keyboard moves to the same one in it)
  if (a?.dataset?.sec && el.contains(a) && !!a.closest('.pn-bar') !== on) el.querySelector(`${on ? '.pn-bar' : '.pn-chips'} [data-sec="${a.dataset.sec}"]`)?.focus({ preventScroll: true });
}
// Chosen in the bar: the new list from its start
function fromStart() { el.scrollTop += el.querySelector('.pn-chips, .pn-one').getBoundingClientRect().bottom - el.querySelector('.pn-bar').getBoundingClientRect().bottom; bar(); }
function order(k, top) { sort = k; draw(); if (top) fromStart(); }
async function load() {
  const mine = ++my;
  loadSeen().then(() => { if (mine === my && d && isShown('person')) draw(); });
  fail = false; d = P.hush(P.personNow(who), who);
  draw();
  if (d) return;
  let out = null;
  try { out = await P.person(who); } catch { /* said on the page */ }
  if (mine !== my) return;
  d = P.hush(out, who); fail = !out;
  if (isShown('person')) draw();
}
export default {
  name: 'person',
  mount(root) {
    el = root;
    if (!STACK) document.addEventListener('mouseover', (e) => {   // (a name or a title that is cut: all of it under the pointer)
      const x = e.target.closest?.('.pp b, .poster .cap');
      if (!x || x.dataset.tip) return;
      const s = x.querySelector('small'), cut = (y) => y && y.scrollWidth > y.clientWidth;
      if (cut(x) || cut(s)) x.dataset.tip = s ? [x.firstChild.textContent, cut(s) && s.textContent].filter(Boolean).join(' · ') : x.textContent;
    }, true);
    root.addEventListener('scroll', bar, { passive: true });
    window.addEventListener('resize', () => { if (isShown('person')) { widths(); bar(); } });
    on('progress', () => { if (!isShown('person') || !d) return; const at = document.activeElement?.dataset?.pt; draw(); if (at) el.querySelector(`[data-pt="${at}"]`)?.focus({ preventScroll: true }); });
    root.addEventListener('cardkey', (e) => {   // (Windows: S or X on a poster)
      const c = e.target.closest('[data-pt]'), it = c && itemOf(c);
      if (e.detail === 'save' && it) save(it);
      if (e.detail === 'notint' && it) notWanted(it);
    });
    longPress(root, '[data-pt]', (c) => { const it = itemOf(c); if (it) more(it); });
    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-pt]');
      if (c) { const it = itemOf(c); if (it && e.target.closest('[data-pd="more"]')) return more(it); if (it) (detail.playNow && e.target.closest('[data-pd="play"]') ? detail.playNow : detail.openTitle)(it); return; }
      const s = e.target.closest('[data-sec]');
      if (s) {
        const top = !!s.closest('.pn-bar'); sec = s.dataset.sec; draw();
        if (top) fromStart();
        el.querySelector(`${top ? '.pn-bar' : '.pn-chips'} [data-sec="${sec}"]`)?.focus({ preventScroll: true }); return;
      }
      const o = e.target.closest('[data-sort]')?.dataset.sort;
      if (o) { const top = !!e.target.closest('.pn-bar'); order(o, top); el.querySelector(`${top ? '.pn-bar ' : ''}[data-sort="${o}"]`)?.focus({ preventScroll: true }); return; }
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'back') back();
      if (a === 'order') menu('Sort', [['new', 'Newest'], ['top', 'Top rated']].map(([k, label]) => ({ label, icon: sort === k ? 'tick' : '', run: () => order(k, el.classList.contains('pastc')) })));
      if (a === 'again') load();
      if (a === 'bio') { open = !open; draw(); el.querySelector('.pn-bio')?.focus({ preventScroll: true }); }
    });
  },
  back() { if (!film) return false; film = ''; back(); resumeFilm(); return true; },   // (every way back: the button, Esc, the edge swipe)
  enter(root, params) {
    if (params.p && params.p !== who) { who = params.p; film = who.film || ''; credit(); open = false; sec = ''; sort = 'new'; root.scrollTop = 0; load(); } else if (!d && !fail) load(); else draw();
  },
};
