// A person's page (design/ui-v1/people/SPEC.md): the photo, who they are, a short biography (OK reads all of it) and what
// they made, a row each: Known for, Movies, Series, Directed… Opened from a title's people; Back returns there.
// openPerson({ tmdb, imdb, name, photo }) opens it for anyone; any of them may be missing.
import { esc, setHtml, dot } from '../util.js';
import { push, mayFocus } from '../router.js';
import { focus } from '../focus.js';
import { readSheet, SPIN } from '../ui.js';
import { poster } from '../cards.js';
import * as P from '../people.js';
import * as SH from '../shelves.js';

let el, who = null, d = null, fail = false, my = 0;
export const personCard = (p, i) => P.cardHtml(p, i, true);
export const openPerson = (p) => { if (p && (p.tmdb || p.imdb || p.name)) push('person', { p: { tmdb: +p.tmdb || 0, imdb: p.imdb || '', name: p.name || '', photo: p.photo || '' } }); };

const TOP = 232, STEP = 290;   // the first row, and from one row to the next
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
    return `<div class="abs rowtitle" style="left:48px;top:${TOP + i * STEP}px;font-size:20px">${esc(r.title)}${r.key === 'known' ? '' : `<small>${r.items.length}</small>`}</div>
      <div class="rail abs" data-n="${i}" style="top:${TOP + 38 + i * STEP}px;left:0;right:0"><div class="track" data-row data-r="${r.key}"${x ? ` style="transform:${x}"` : ''}>${r.items.map((it, k) => poster(asPoster(it), `${i}:${k}`, { sub: P.underPoster(it, r.key) }).replace('data-key="t:', `data-key="${r.key}:t:`)).join('')}</div></div>`;
  }).join('');
  const state = fail ? `<div class="abs pn-st" style="top:${TOP + 20}px"><div class="t-body">TMDB didn't answer, so there is nothing to show yet.</div><div data-row style="margin-top:14px"><span class="btn2 fx" tabindex="-1" data-act="again">Try again</span></div></div>`
    : !d ? `<div class="abs pn-st t-body" style="top:${TOP + 20}px;display:flex;gap:10px;align-items:center">${SPIN}Looking up their films and series…</div>`
    : !rows ? `<div class="abs pn-st t-body" style="top:${TOP + 20}px">No films or series found for ${esc(name)}.</div>` : '';
  const note = d && !d.full ? P.whyPlain() : '';
  setHtml(el, `${d?.back ? `<div class="d-back pn-back"><div class="art"><img src="${esc(d.back)}" alt="" decoding="async"></div><div class="d-scrim"></div></div>` : ''}<div class="d-page"${y ? ` style="transform:${y}"` : ''}>
  <div class="pn-ph"><i>${esc(P.initials(name))}</i>${photo ? `<img src="${esc(photo)}" alt="" decoding="async" onerror="this.remove()">` : ''}</div>
  <div class="pn-h"><div class="t-display ellipsis" data-ttl>${esc(name)}</div>${facts ? `<div class="t-cap clamp2" style="margin-top:8px">${facts}</div>` : ''}
    ${d?.bio ? `<div data-row style="margin-top:12px"><div class="t-body clamp3 plotfx fx" tabindex="-1" data-act="bio">${esc(d.bio)}</div></div>` : note ? `<div class="t-body" style="margin-top:12px;color:var(--a-text-3)">${esc(note)}</div>` : ''}</div>${rows}${state}</div>`);
  place();
}
// The focused card third from the left, its row under the top of the screen with the next one's title in view
function place() {
  const a = document.activeElement, rail = a?.closest?.('.rail[data-n]'), page = el.querySelector('.d-page');
  if (page && el.contains(a)) { const n = rail ? +rail.dataset.n : 0; page.style.transform = n ? `translateY(${-(TOP + n * STEP - 150)}px)` : ''; }
  const tr = a?.closest?.('.track[data-r]');
  if (!tr || !el.contains(tr)) return;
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
      if (act === 'bio') readSheet(esc(d.name), [d.job, ...d.facts].filter(Boolean).map(esc).join(dot), `<div class="t-body" style="white-space:pre-line">${esc(d.bio)}</div>`);
    });
    root.addEventListener('tvfocus', place);
  },
  enter(root, params) {
    if (params.p && params.p !== who) { who = params.p; root._last = null; load(); } else if (!d && !fail) load(); else draw();
  },
  entry,
};
