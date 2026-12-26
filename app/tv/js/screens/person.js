// A person's page (design/ui-v1/people/SPEC.md): the photo, who they are, a short biography (OK reads all of it) and what
// they made, a row each: Known for, Movies, Series, Directed… Opened from a title's people; Back returns there.
// openPerson({ tmdb, imdb, name, photo }) opens it for anyone; any of them may be missing.
import { esc, setHtml, dot, ic } from '../util.js';
import { on } from '../state.js';
import { isSeen, loadSeen } from '../browse.js';
import { photoBy } from '../who/who.js';
import { push, pop, mayFocus } from '../router.js';
import { resumeFilm } from '../player.js';
import { focus } from '../focus.js';
import { readSheet, radioMenu } from '../ui.js';
import { stateCard } from '../nba/common.js';
import { poster } from '../cards.js';
import * as P from '../people.js';
import * as SH from '../shelves.js';

const dayOf = (s, w) => { const t = /^\d{4}-\d\d-\d\d$/.test(s || '') && !/-01-01$/.test(s) ? new Date(`${s}T12:00:00Z`) : null; return t ? `${w} ${t.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}` : ''; };   // (Wikidata writes 1 January for a year alone)
let el, who = null, d = null, fail = false, my = 0, film = '', by = '', order = 'new';   // film: the title he came from, in the player; Back plays on. order: a long row, the newest first or the top rated
export const personCard = (p, i) => P.cardHtml(p, i, true);
export const openPerson = (p) => { if (p && (p.tmdb || p.imdb || p.name)) push('person', { p: { tmdb: +p.tmdb || 0, imdb: p.imdb || '', name: p.name || '', photo: p.photo || '', ...(p.face ? { face: p.face } : {}), ...(p.film ? { film: p.film, role: p.role || '', about: p.about || '', born: p.born || '', died: p.died || '' } : {}) } }); };

const TOP = 212, STEP = 330, NEXT = 308, UP = 71;   // the first row, the second under it (off the screen: the first's heading says what is there), the others under that (a line more), and where a lower row stands when he is on it
const topOf = (i) => TOP + (i ? STEP + (i - 1) * NEXT : 0);
const long = (r) => r.items.length > 24 && !['known', 'soon'].includes(r.key) && r.items.some((x) => x.top);
const rowsOf = () => (d?.rows || []).map((r) => (order === 'top' && long(r) ? (r.best ||= { ...r, top: true, items: [...r.items].sort((a, b) => (b.top || 0) - (a.top || 0)) }) : r));
const asPoster = (it) => ({ ...SH.asTitle(it), id: it.id, key: it.id });
const watched = (it) => it.kind === 'movie' && isSeen(it);   // (a series he has begun isn't one he has seen)
function draw() {
  if (!el || !who) return;
  const same = el._who === who, old = (k) => (same ? el.querySelector(`.track[data-r="${k}"]`)?.style.transform || '' : '');
  const y = same ? el.querySelector('.d-page')?.style.transform || '' : '';
  el._who = who;
  const name = d?.name || who.name, photo = d?.photo || who.photo, facts = d || fail ? [film ? `${who.role || 'In'} ${who.role ? 'in ' : ''}${film}` : d?.job, ...(d?.facts?.length ? d.facts : film ? [dayOf(who.born, 'Born'), dayOf(who.died, 'Died')] : [])].filter(Boolean).map(esc).join(dot) : '';
  const rows = rowsOf().map((r, i) => {
    const x = old(r.key);
    return `<div class="abs rowtitle" data-n="${i}" style="left:48px;right:48px;top:${topOf(i)}px;font-size:20px">${esc(r.title)}${r.key === 'known' ? '' : `<small data-of="${r.items.length}">${r.items.length}</small>`}<span class="pn-now ellipsis"></span>${r.items.length > 12 && r.key !== 'soon' ? `<span class="pn-keys"><i>P+</i><b></b><i>P−</i><b></b></span>` : ''}${long(r) ? `<span class="pn-srt" data-row><span class="pillbtn fx" tabindex="-1" data-act="sort" data-r="${r.key}">${ic('sort')}Sort<b>${r.top ? 'Top rated' : 'Newest'}</b></span></span>` : ''}${i === 0 && rowsOf().length > 1 ? `<span class="pn-ix">${ic('chevD')}${rowsOf().slice(1).map((x) => `${esc(x.title)} ${x.items.length}`).join(dot)}</span>` : ''}</div>
      <div class="rail abs" data-n="${i}" style="top:${topOf(i) + 38}px;left:0;right:0"><div class="track" data-row data-r="${r.key}"${x ? ` style="transform:${x}"` : ''}>${r.items.map((it, k) => poster(asPoster(it), `${i}:${k}`, { sub: P.under(it, r.key, 'TV') }).replace('data-key="t:', `data-key="${r.key}:t:`).replace('<div class="box">', watched(it) ? `<div class="box"><span class="pn-seen">${ic('check')}</span>` : '<div class="box">')).join('')}</div></div>`;
  }).join('');
  const plain = d && film && !rows && !!P.whyFilms();   // (from a paused film, without a key: who they are, and one quiet line)
  const state = fail ? stateCard({ title: `Couldn't get ${name}'s movies and series`, text: P.noAnswer(), btn: ['again', 'Try again'], top: TOP + 20 })
    : !d ? `<div class="abs pn-wait" style="top:${TOP + 38}px" aria-label="Looking up their films and series">${'<i></i>'.repeat(6)}</div>`
    : !rows && plain ? `<div class="abs pn-plain" style="top:${TOP - 61}px"><span class="btn2 fx" tabindex="-1" data-act="back">Back to ${esc(film)}</span><div class="t-cap">${esc(P.whyFilms())}</div></div>`
    : !rows ? stateCard({ icon: 'search', title: P.nothing(name)[0], text: P.nothing(name)[1], btn: ['back', film ? `Back to ${film}` : 'Go back'], top: TOP + 20 }) : '';
  const note = d && !d.full && rows ? P.whyPlain() : '', half = P.half(d);
  setHtml(el, `${d?.back ? `<div class="d-back pn-back"><div class="art"><img src="${esc(d.back)}" alt="" decoding="async"></div><div class="d-scrim"></div></div>` : ''}${film && !(d && !rows) ? `<div class="pn-fb"><kbd>Back</kbd><span class="ellipsis">to ${esc(film)}</span></div>` : ''}<div class="pn-stick ellipsis">${esc(name)}</div><div class="d-page"${y ? ` style="transform:${y}"` : ''}>
  <div class="pn-ph"><i>${esc(P.initials(name))}</i>${photo ? `<img src="${esc(photo)}" alt="" decoding="async" onerror="this.remove()"${who.face && photo === who.photo ? ' data-face' : ''}>` : ''}</div>
  <div class="pn-h">${by && photo === who.photo ? `<div class="pn-by ellipsis">Photo: ${esc(by === 'Public domain' ? 'Wikimedia, public domain' : by.replace(/, Public domain$/, ', public domain'))}</div>` : ''}<div class="t-display ellipsis" data-ttl>${esc(name)}</div>${facts ? `<div class="t-cap ellipsis pn-f">${facts}</div>` : !d && !fail ? '<div class="pn-lines"><i></i><i></i><i></i><i></i><i></i></div>' : ''}
    ${d?.bio ? `<div data-row><div class="pn-b plotfx" data-act="bio"><div class="t-body clamp4">${esc(d.bio)}</div><span class="pn-more">More</span></div></div>` : half ? `<div data-row class="pn-half"><div class="t-body">${P.HALF}</div><span class="btn2 fx" tabindex="-1" data-act="again">Try again</span></div>` : who.about && (plain || fail) ? `<div class="t-body" style="margin-top:12px">${esc(who.about)}</div>` : note ? `<div class="t-body" style="margin-top:12px;color:var(--a-text-3)">${esc(note)}</div>` : ''}</div>${rows}${state}</div>`);
  const im = el.querySelector('.pn-ph img[data-face]');
  if (im) { if (im.complete) onFace(im); else im.addEventListener('load', () => onFace(im)); }
  fit();
  // Up and Down go from row to row; a long row's Sort button is between them only on the way up
  const tracks = [...el.querySelectorAll('.track')], sorts = tracks.map((t) => el.querySelector(`.pn-srt [data-r="${t.dataset.r}"]`));
  tracks.forEach((t, i) => {
    const to = (k, from) => { const x = tracks[k], c = x && (x._mem?.isConnected ? x._mem : nearest(x, from)); return c ? focus(c) : undefined; };
    t.navHook = (dir, cur) => (dir === 'down' ? to(i + 1, cur) : dir === 'up' && sorts[i] ? focus(sorts[i]) : dir === 'up' ? to(i - 1, cur) : undefined);
    if (sorts[i]) sorts[i].parentElement.navHook = (dir, cur) => (dir === 'down' ? to(i, cur) : dir === 'up' ? to(i - 1, cur) : undefined);
  });
  place();
}
// A photo from the cast is often a whole person: the face, where that is known, about a third of the frame's height
function onFace(im) {
  const [x, y, w, h] = who?.face || [], W = im.naturalWidth, H = im.naturalHeight, fw = im.parentElement.clientWidth, fh = im.parentElement.clientHeight;
  if (!h || !W || !H) return;
  const cover = Math.max(fw / W, fh / H), k = Math.max(cover, Math.min((0.36 * fh) / (h * H), cover * 3)), at = (v, most, size) => Math.min(0, Math.max(size - most, v));
  im.style.cssText = `inset:auto;object-fit:fill;max-width:none;width:${W * k}px;height:${H * k}px;left:${at(fw / 2 - (x + w / 2) * W * k, W * k, fw)}px;top:${at(fh * 0.42 - (y + h / 2) * H * k, H * k, fh)}px`;
}
// (a photo that came with the cast: the photographer's licence asks for the name)
function credit() { const mine = who; by = ''; if (who.photo) photoBy(who.photo).then((s) => { if (who === mine && s) { by = s; draw(); } }); }
const nearest = (tr, from) => { const x = from.getBoundingClientRect(), d = (c) => Math.abs(c.getBoundingClientRect().left - x.left); return [...tr.children].reduce((a, c) => (d(c) < d(a) ? c : a)); };
// A name too long for one line is set smaller; a biography opens only when there is more of it than fits
function fit() {
  const n = el.querySelector('[data-ttl]'), b = el.querySelector('[data-act="bio"]');
  if (n) n.classList.toggle('shrink', n.scrollWidth > n.clientWidth);
  if (!b) return;
  const [x, more] = b.children, cut = x.scrollHeight > x.clientHeight + 2;
  b.classList.toggle('fx', cut); more.hidden = !cut;
  if (cut) b.tabIndex = -1; else b.removeAttribute('tabindex');
}
// (measured to the fraction: a line half a pixel too long is cut as well)
export const tooLong = (x) => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect().width > x.getBoundingClientRect().width + 0.1; };
// The focused card third from the left. A lower row slides up under the person's name, the ones above it out of sight. Beside
// the row's heading: a title or part the card had to cut, written out. A long row says where in it he is, and which keys jump
function place() {
  const a = document.activeElement, rail = a?.closest?.('[data-n]'), page = el.querySelector('.d-page');
  if (page && el.contains(a)) { const n = rail ? +rail.dataset.n : 0; page.style.transform = n ? `translateY(${-(topOf(n) - UP)}px)` : ''; el.classList.toggle('pn-low', n > 0); page.querySelectorAll('[data-n]').forEach((x) => x.classList.toggle('gone', +x.dataset.n < n)); }
  const tr = a?.closest?.('.track[data-r]');
  el.querySelectorAll('.pn-now').forEach((x) => { x.textContent = ''; });
  el.querySelectorAll('.rowtitle[data-n] small').forEach((x) => { x.textContent = x.dataset.of; });
  el.querySelectorAll('.rowtitle').forEach((x) => x.classList.toggle('on', !!tr && x.dataset.n === rail.dataset.n));   // (the keys jump only from a poster)
  if (!tr || !el.contains(tr)) return;
  const c = a.closest('.pc'), it = c && rowsOf()[+c.dataset.i.split(':')[0]]?.items[+c.dataset.i.split(':')[1]];
  const now = el.querySelector(`.rowtitle[data-n="${rail.dataset.n}"] .pn-now`);
  const n = now?.previousElementSibling;
  const at = [...tr.children].indexOf(c), row = rowsOf()[+rail.dataset.n];
  if (n?.dataset.of > 12) n.textContent = `${at + 1} of ${n.dataset.of}`;
  now?.nextElementSibling?.querySelectorAll('b').forEach((x, k) => {   // (the decade a press goes to)
    const to = jump(row, at, k ? 1 : -1), y = +row.items[to]?.year;
    x.style.visibility = x.previousElementSibling.style.visibility = to === at ? 'hidden' : '';   // (nothing further that way)
    x.textContent = row.top ? (k ? 'Lower' : 'Higher') : y ? `${Math.floor(y / 10)}0s` : k ? 'Older' : 'Newer';
  });
  const cut = (s) => { const x = a.querySelector(s); return x && tooLong(x); };
  if (it && now) now.textContent = [cut('.cap') && it.name, cut('.cm') && it.as].filter(Boolean).join(' · ');
  const i = Math.min([...tr.children].indexOf(a.closest('.pc')), Math.max(2, tr.children.length - 4));
  tr.style.transform = i > 2 ? `translateX(${-(i - 2) * 148}px)` : '';
}
// Where P- (1) and P+ (-1) go in a long row: to the next decade back or on, six cards where the row isn't by date or stays in one
function jump(r, i, by) {
  const n = r.items.length, dec = (x) => Math.floor((+r.items[x]?.year || 0) / 10);
  let to = i + 6 * by;
  if (!r.top && !['known', 'soon'].includes(r.key) && n > 12) {
    let j = i; while (r.items[j + by] && dec(j + by) === dec(i)) j += by;
    if (by > 0) { if (r.items[j + 1]) to = j + 1; } else if (j < i) to = j; else { let m = i - 1; while (r.items[m - 1] && dec(m - 1) === dec(m)) m--; if (m >= 0) to = m; }   // (back: this decade's start first)
  }
  return Math.max(0, Math.min(n - 1, to));
}
function setOrder(k, key) {
  order = k; draw();
  const tr = el.querySelector(`.track[data-r="${key}"]`);
  if (tr) { tr.style.transform = ''; focus(tr.firstElementChild); }
}
async function load() {
  const mine = ++my, p = who;
  loadSeen().then(() => { if (mine === my && d && !el.hidden) draw(); });
  fail = false; d = P.hush(P.personNow(p), who);
  draw();
  if (d) return;
  let out = null;
  try { out = await P.person(p); } catch { /* said on the page */ }
  if (mine !== my) return;
  d = P.hush(out, who); fail = !out;
  if (el.hidden) return;
  draw();
  if (mayFocus() && !el.contains(document.activeElement)) focus(entry());
}
const entry = () => el.querySelector('.track[data-r] .pc') || el.querySelector('[data-act]');

const me = {
  name: 'person',
  bar: false,
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const c = e.target.closest('.pc');
      if (c) { const [r, k] = c.dataset.i.split(':'), it = rowsOf()[+r]?.items[+k]; if (it) SH.openItem(it); return; }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'again') load();
      if (act === 'back') { if (!me.back()) pop(); }
      if (act === 'sort') { const key = e.target.closest('[data-act]').dataset.r; radioMenu({ title: 'Sort', value: order, rows: [{ v: 'new', l: 'Newest' }, { v: 'top', l: 'Top rated' }], onPick: (v) => setOrder(v, key) }); }
      if (act === 'bio') readSheet(esc(d.name), [d.job, ...d.facts].filter(Boolean).map(esc).join(dot), `<div class="t-body" style="white-space:pre-line">${esc(d.bio)}</div>`);
    });
    root.addEventListener('tvhold', async (e) => {   // (as on Home: Play now, Save, …)
      const c = e.target.closest('.pc'), [r, k] = c?.dataset.i.split(':') || [], it = rowsOf()[+r]?.items[+k];
      if (!it) return;
      await Promise.race([SH.imdbOfItem(it).catch(() => ''), new Promise((ok) => setTimeout(ok, 800))]);   // (Saved knows it by its IMDb id)
      if (document.activeElement === c && !el.hidden) (await import('./home.js')).posterMenu(c, it, null);
    });
    root.addEventListener('tvfocus', place);
    on('progress', () => { if (!el.hidden && d) draw(); });
  },
  back() { if (!film) return false; film = ''; pop(); resumeFilm(); return true; },
  enter(root, params) {
    if (params.p && params.p !== who) { who = params.p; film = who.film || ''; credit(); order = 'new'; root._last = null; load(); } else if (!d && !fail) load(); else draw();
  },
  entry,
  key(k) {   // P- and P+ (jump)
    const c = document.activeElement?.closest?.('.pc'), tr = c?.parentElement;
    if ((k !== 'chup' && k !== 'chdown') || !tr || !el.contains(tr)) return false;
    const [r, i] = c.dataset.i.split(':');
    focus(tr.children[jump(rowsOf()[+r], +i, k === 'chdown' ? 1 : -1)]);
    return true;
  },
};
export default me;
