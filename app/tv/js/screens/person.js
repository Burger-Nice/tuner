// A person's page (design/ui-v1/people/SPEC.md): the photo, who they are, a short biography (OK reads all of it) and what
// they made, a row each: Known for, Movies, Series, Directed… Opened from a title's people; Back returns there.
// openPerson({ tmdb, imdb, name, photo }) opens it for anyone; any of them may be missing.
import { esc, setHtml, dot } from '../util.js';
import { push, pop, mayFocus } from '../router.js';
import { focus } from '../focus.js';
import { readSheet } from '../ui.js';
import { poster } from '../cards.js';
import * as P from '../people.js';
import * as SH from '../shelves.js';

let el, who = null, d = null, fail = false, my = 0;
export const personCard = (p, i) => P.cardHtml(p, i, true);
export const openPerson = (p) => { if (p && (p.tmdb || p.imdb || p.name)) push('person', { p: { tmdb: +p.tmdb || 0, imdb: p.imdb || '', name: p.name || '', photo: p.photo || '' } }); };

const TOP = 198, STEP = 290, NEXT = 308, UP = 71;   // the first row, the second under it, the others under that (a line more), and where a lower row stands when he is on it
const topOf = (i) => TOP + (i ? STEP + (i - 1) * NEXT : 0);
const rowsOf = () => d?.rows || [];
const asPoster = (it) => ({ ...SH.asTitle(it), id: it.id, key: it.id });
function draw() {
  if (!el || !who) return;
  const same = el._who === who, old = (k) => (same ? el.querySelector(`.track[data-r="${k}"]`)?.style.transform || '' : '');
  const y = same ? el.querySelector('.d-page')?.style.transform || '' : '';
  el._who = who;
  const name = d?.name || who.name, photo = d?.photo || who.photo, facts = [d?.job, ...(d?.facts || [])].filter(Boolean).map(esc).join(dot);
  const rows = rowsOf().map((r, i) => {
    const x = old(r.key);
    return `<div class="abs rowtitle" data-n="${i}" style="left:48px;right:48px;top:${topOf(i)}px;font-size:20px">${esc(r.title)}${r.key === 'known' ? '' : `<small data-of="${r.items.length}">${r.items.length}</small>`}<span class="pn-now ellipsis"></span></div>
      <div class="rail abs" data-n="${i}" style="top:${topOf(i) + 38}px;left:0;right:0"><div class="track" data-row data-r="${r.key}"${x ? ` style="transform:${x}"` : ''}>${r.items.map((it, k) => poster(asPoster(it), `${i}:${k}`, { sub: P.underNarrow(it, r.key, i === 0) }).replace('data-key="t:', `data-key="${r.key}:t:`)).join('')}</div></div>`;
  }).join('');
  const state = fail ? `<div class="abs pn-st" style="top:${TOP + 20}px"><div class="t-body"><b>Couldn't get ${esc(name)}'s films.</b> TMDB didn't answer.</div><div data-row style="margin-top:14px"><span class="btn2 fx" tabindex="-1" data-act="again">Try again</span></div></div>`
    : !d ? `<div class="abs pn-wait" style="top:${TOP + 38}px" aria-label="Looking up their films and series">${'<i></i>'.repeat(6)}</div>`
    : !rows ? `<div class="abs pn-st t-body" style="top:${TOP + 20}px"><b>No films or series found for ${esc(name)}.</b> TMDB may not know them, or spells the name another way.<div data-row style="margin-top:14px"><span class="btn2 fx" tabindex="-1" data-act="back">Go back</span></div></div>` : '';
  const note = d && !d.full ? P.whyPlain() : '';
  setHtml(el, `${d?.back ? `<div class="d-back pn-back"><div class="art"><img src="${esc(d.back)}" alt="" decoding="async"></div><div class="d-scrim"></div></div>` : ''}<div class="pn-stick ellipsis">${esc(name)}</div><div class="d-page"${y ? ` style="transform:${y}"` : ''}>
  <div class="pn-ph"><i>${esc(P.initials(name))}</i>${photo ? `<img src="${esc(photo)}" alt="" decoding="async" onerror="this.remove()">` : ''}</div>
  <div class="pn-h"><div class="t-display ellipsis" data-ttl>${esc(name)}</div>${facts ? `<div class="t-cap ellipsis pn-f">${facts}</div>` : !d && !fail ? '<div class="pn-lines"><i></i><i></i><i></i><i></i></div>' : ''}
    ${d?.bio ? `<div data-row><div class="pn-b plotfx" data-act="bio"><div class="t-body clamp3">${esc(d.bio)}</div><span class="pn-more">More</span></div></div>` : note ? `<div class="t-body" style="margin-top:12px;color:var(--a-text-3)">${esc(note)}</div>` : ''}</div>${rows}${state}</div>`);
  fit();
  place();
}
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
// The focused card third from the left. A lower row slides up under the person's name, the ones above it out of sight. What
// the card he is on has no room for is written out beside the row's heading: a long title or part, Known for's year. A row
// longer than the screen says where in it he is
function place() {
  const a = document.activeElement, rail = a?.closest?.('.rail[data-n]'), page = el.querySelector('.d-page');
  if (page && el.contains(a)) { const n = rail ? +rail.dataset.n : 0; page.style.transform = n ? `translateY(${-(topOf(n) - UP)}px)` : ''; el.classList.toggle('pn-low', n > 0); page.querySelectorAll('[data-n]').forEach((x) => x.classList.toggle('gone', +x.dataset.n < n)); }
  const tr = a?.closest?.('.track[data-r]');
  el.querySelectorAll('.pn-now').forEach((x) => { x.textContent = ''; });
  el.querySelectorAll('.rowtitle[data-n] small').forEach((x) => { x.textContent = x.dataset.of; });
  if (!tr || !el.contains(tr)) return;
  const c = a.closest('.pc'), it = c && rowsOf()[+c.dataset.i.split(':')[0]]?.items[+c.dataset.i.split(':')[1]];
  const now = el.querySelector(`.rowtitle[data-n="${rail.dataset.n}"] .pn-now`);
  const n = now?.previousElementSibling;
  if (n?.dataset.of > 12) n.textContent = `${[...tr.children].indexOf(c) + 1} of ${n.dataset.of}`;
  if (it && now && (tr.dataset.r === 'known' || [...a.querySelectorAll('.cap, .cm')].some(tooLong))) now.textContent = [it.name, P.underPoster(it, tr.dataset.r)].filter(Boolean).join(' · ');
  const i = Math.min([...tr.children].indexOf(a.closest('.pc')), Math.max(2, tr.children.length - 4));
  tr.style.transform = i > 2 ? `translateX(${-(i - 2) * 148}px)` : '';
}
async function load() {
  const mine = ++my, p = who;
  fail = false; d = P.personNow(p);
  draw();
  if (d) return;
  let out = null;
  try { out = await P.person(p); } catch { /* said on the page */ }
  if (mine !== my) return;
  d = out; fail = !out;
  if (el.hidden) return;
  draw();
  if (mayFocus() && !el.contains(document.activeElement)) focus(entry());
}
const entry = () => el.querySelector('.track[data-r] .pc') || el.querySelector('[data-act]');

export default {
  name: 'person',
  bar: false,
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const c = e.target.closest('.pc');
      if (c) { const [r, k] = c.dataset.i.split(':'), it = rowsOf()[+r]?.items[+k]; if (it) SH.openItem(it); return; }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'again') load();
      if (act === 'back') pop();
      if (act === 'bio') readSheet(esc(d.name), [d.job, ...d.facts].filter(Boolean).map(esc).join(dot), `<div class="t-body" style="white-space:pre-line">${esc(d.bio)}</div>`);
    });
    root.addEventListener('tvhold', async (e) => {   // (as on Home: Play now, Save, …)
      const c = e.target.closest('.pc'), [r, k] = c?.dataset.i.split(':') || [], it = rowsOf()[+r]?.items[+k];
      if (!it) return;
      await Promise.race([SH.imdbOfItem(it).catch(() => ''), new Promise((ok) => setTimeout(ok, 800))]);   // (Saved knows it by its IMDb id)
      if (document.activeElement === c && !el.hidden) (await import('./home.js')).posterMenu(c, it, null);
    });
    root.addEventListener('tvfocus', place);
  },
  enter(root, params) {
    if (params.p && params.p !== who) { who = params.p; root._last = null; load(); } else if (!d && !fail) load(); else draw();
  },
  entry,
  key(k) {   // P+ and P-: six cards on or back in a long row
    const c = document.activeElement?.closest?.('.pc'), tr = c?.parentElement;
    if ((k !== 'chup' && k !== 'chdown') || !tr || !el.contains(tr)) return false;
    const l = [...tr.children], i = l.indexOf(c) + (k === 'chdown' ? 6 : -6);
    focus(l[Math.max(0, Math.min(l.length - 1, i))]);
    return true;
  },
};
