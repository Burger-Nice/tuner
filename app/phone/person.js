// A person's page on Windows and the iPhone (design/ui-v1/people/SPEC.md; one file, copied to both apps): the photo, who
// they are, a short biography (a press opens the rest), Known for, and everything they made behind a chip each.
// openPerson({ tmdb, imdb, name, photo }) opens it for anyone; any of them may be missing. Safe over the player: on
// Windows it steps aside by itself (main.js), on the iPhone it closes first.
import * as P from '../tv/js/people.js';
import { ic, esc, push, back, isShown, facts } from './ui.js';
import { posterCard } from './cards.js';
import * as detail from './detail.js';
import * as player from './player.js';
import { resumeFilm } from '../tv/js/player.js';

let el, who = null, d = null, fail = false, open = false, sec = '', my = 0, film = '';   // film: the title he came from, in the player; Back plays on
export const personCard = (p, i) => P.cardHtml(p, i);
export function openPerson(p) {
  if (!p || !(p.tmdb || p.imdb || p.name)) return;
  player.leavePlayer?.();
  push('person', { p: { tmdb: +p.tmdb || 0, imdb: p.imdb || '', name: p.name || '', photo: p.photo || '', ...(p.film ? { film: p.film } : {}) } });
}
const known = () => d?.rows.find((r) => r.key === 'known');
const secs = () => (d?.rows || []).filter((r) => r.key !== 'known');
const cards = (r, tag) => r.items.map((it, i) => posterCard(it, i, { sub: P.underPoster(it, r.key) }).replace('class="poster"', `class="poster" data-pt="${tag}:${i}"`)).join('');
function draw() {
  if (!el || !who) return;
  const name = d?.name || who.name, photo = d?.photo || who.photo, note = d && !d.full ? P.whyPlain() : '';
  const all = secs(), cur = all.find((r) => r.key === sec) || all[0], kn = known();
  const body = fail ? `<div class="state"><b>Couldn't get ${esc(name)}'s films</b><p>TMDB didn't answer.</p><button class="ghost" data-act="again">Try again</button></div>`
    : !d ? `<div class="pn-sk" aria-label="Looking up their films and series">${'<i class="sk"></i>'.repeat(12)}</div>`
    : !all.length ? `<div class="state"><b>No films or series found for ${esc(name)}</b><p>TMDB may not know them, or spells the name another way.</p></div>`
    : `${kn ? `<div class="row"><div class="sec-h">Known for</div><div class="cards">${cards(kn, 'known')}</div></div>` : ''}
    ${all.length > 1 ? `<div class="chips pn-chips">${all.map((r) => `<button class="chip${r === cur ? ' sel' : ''}" data-sec="${r.key}">${esc(r.title)} <small>${r.items.length}</small></button>`).join('')}</div>` : `<div class="sec-h pn-one">${esc(cur.title)}<small>${cur.items.length}</small></div>`}<div class="lb-grid">${cards(cur, cur.key)}</div>`;
  const sx = el.querySelector('.cards')?.scrollLeft || 0, y = el.scrollTop;
  el.innerHTML = `${d?.back ? `<div class="dt-pic pn-pic"><img src="${esc(d.back)}" alt=""><div class="cap"></div><div class="st"></div><div class="sb"></div></div>` : ''}
    <button class="disc l" data-act="back" aria-label="Back">${ic('back')}</button>
    <div class="pn-bar" aria-hidden="true">${esc(name)}</div><div class="pn-top"><div class="pn-ph"><i>${esc(P.initials(name))}</i>${photo ? `<img src="${esc(photo)}" alt="" onerror="this.remove()">` : ''}</div>
    <div class="pn-h"><div class="pn-n"><h1>${esc(name)}</h1>${!d && !fail ? '<div class="pn-lines"><i class="sk"></i><i class="sk"></i><i class="sk"></i><i class="sk"></i><i class="sk"></i></div>' : `<div class="facts">${facts([d?.job, ...(d?.facts || [])])}</div>`}${film ? `<button class="ghost pn-film" data-act="back">${ic('play')}<span>Back to ${esc(film)}</span></button>` : ''}</div>${d?.bio ? `<button class="pn-bio${open ? ' open' : ''}" data-act="bio" aria-expanded="${open}"><span class="tx">${esc(d.bio)}</span><span class="mo">${open ? 'Less' : 'More'}</span></button>` : note ? `<div class="pn-note">${esc(note)}</div>` : ''}</div></div>${body}`;
  el.scrollTop = y;
  let top = null;   // (a fact that starts a new line drops the dot before it)
  for (const s of el.querySelectorAll('.pn-n .facts > span')) { s.classList.toggle('wrap', top != null && s.offsetTop > top + 2); top = s.offsetTop; }
  const b = el.querySelector('.pn-bio'), tx = b?.firstElementChild;   // (a biography that fits has nothing more to open)
  if (b && !open && tx.scrollHeight <= tx.clientHeight + 1) { b.classList.add('fits'); b.disabled = true; }
  if (sx) el.querySelector('.cards')?.scrollTo({ left: sx, behavior: 'instant' });
}
async function load() {
  const mine = ++my;
  fail = false; d = P.personNow(who);
  draw();
  if (d) return;
  let out = null;
  try { out = await P.person(who); } catch { /* said on the page */ }
  if (mine !== my) return;
  d = out; fail = !out;
  if (isShown('person')) draw();
}
export default {
  name: 'person',
  mount(root) {
    el = root;
    root.addEventListener('scroll', () => root.classList.toggle('past', root.scrollTop > 150), { passive: true });   // (the iPhone: the name in a bar on top)
    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-pt]');
      if (c) { const [k, i] = c.dataset.pt.split(':'), it = d?.rows.find((r) => r.key === k)?.items[+i]; if (it) (detail.playNow && e.target.closest('[data-pd="play"]') ? detail.playNow : detail.openTitle)(it); return; }
      const s = e.target.closest('[data-sec]');
      if (s) { sec = s.dataset.sec; draw(); el.querySelector(`[data-sec="${sec}"]`)?.focus({ preventScroll: true }); return; }
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'back') back();
      if (a === 'again') load();
      if (a === 'bio') { open = !open; draw(); el.querySelector('.pn-bio')?.focus({ preventScroll: true }); }
    });
  },
  back() { if (!film) return false; film = ''; back(); resumeFilm(); return true; },   // (every way back: the button, Esc, the edge swipe)
  enter(root, params) {
    if (params.p && params.p !== who) { who = params.p; film = who.film || ''; open = false; sec = ''; root.scrollTop = 0; load(); } else if (!d && !fail) load(); else draw();
  },
};
