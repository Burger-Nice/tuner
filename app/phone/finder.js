// The Library's Filters sheet, Surprise me and the line of moods or what is on (design/ui-v1/browse/SPEC.md). One file for
// the iPhone and Windows (copied, like acctui.js): app/phone/finder.js and app/desktop/finder.js are the same. What a press
// means is js/browse.js's, shared with the TV.
import * as B from '../tv/js/browse.js';
import * as SH from '../tv/js/shelves.js';
import { toggleFav, isFav } from '../tv/js/state.js';
import { toast } from '../tv/js/ui.js';
import { sized } from '../tv/js/util.js';
import { sheet, esc, facts, ic, longPress } from './ui.js';
import { openTitle } from './detail.js';

// What is on, each tag taking itself off, and the moods, one press each (lead: the iPhone's buttons, first in the same row)
export function strip(kind, f, lead = '') {
  const clear = B.clearable(f) ? '<button class="chip bw-q" data-act="clear">Clear all</button>' : '', on = B.count(f) > 0;
  const moods = B.picks(kind).map((p) => { const sel = B.isPick(kind, p.key, f); return `<button class="chip${sel ? ' sel' : ''}" data-pick="${p.key}" aria-pressed="${sel}" title="${esc(p.sub)}">${esc(p.label)}</button>`; }).join('');
  const list = B.tags(f, kind);
  if (lead && list[0]?.flip) list.splice(f.inc.length, 0, list.shift());   // (a narrow row: what is on comes first)
  const tags = list.map((t) => (t.flip ? `<button class="chip bw-f" data-tag="any" title="All of these genres, or any of them">${t.label}${ic('chevD')}</button>` : `<button class="chip bw-t${t.out ? ' out' : ''}" data-tag="${t.k}" data-v="${esc(t.v || '')}" aria-label="${t.out ? 'No ' : ''}${esc(t.label)}, take off">${t.out ? B.NO : B.TICK}${t.out ? `<s>${esc(t.label)}</s>` : esc(t.label)}${B.X}</button>`)).join('');
  if (lead) return `<div class="chips bw-strip">${lead}${tags}${on ? clear : ''}${moods}</div>`;
  // (one row: with something on, the moods are a menu named after the one that's on)
  const now = B.picks(kind).find((p) => B.isPick(kind, p.key, f));
  return `<div class="chips bw-strip">${on ? `${tags}${clear}<button class="chip bw-f" data-act="moods" aria-haspopup="menu">${now ? esc(now.label) : 'Moods'}${ic('chevD')}</button>` : moods}</div>`;
}
// Closing it keeps what was chosen, however it's closed (as on the TV)
export function filterSheet(kind, view, pager, onDone) {
  let draft = view.f;
  const how = matchMedia('(pointer:coarse)').matches ? 'hold' : 'right-click';
  const s = sheet(`<div class="bw-top"><h3>Genres &amp; filters</h3><button class="ghost sm" data-act="reset">Clear all</button></div><div class="body bw-body">${B.sheetBody(kind, draft, { how })}</div><div class="act2"><button class="pill noicon" data-act="show">${B.showText(kind)}</button></div>`, {
    full: true, cls: 'bw-sh',
    onClick: (act, t, close) => {
      if (act === 'show') return close();
      const next = act === 'reset' ? B.cleared(draft) : B.press(draft, act, t.dataset);
      if (next) redraw(next, act, t);
    },
    onClose: () => onDone(draft),
  });
  function redraw(next, act, t) {
    draft = next;
    const { g, k, v } = t.dataset, body = s.el.querySelector('.bw-body');
    body.innerHTML = B.sheetBody(kind, draft, { how });
    // (the keyboard's place: the same choice, redrawn)
    const same = g ? body.querySelector(`.bw-g[data-g="${CSS.escape(g)}"]`) : k ? body.querySelector(`[data-act="${act}"][data-k="${k}"][data-v="${CSS.escape(v || '')}"]`) : null;
    same?.focus({ preventScroll: true });
    tell(draft);
  }
  longPress(s.el, '.bw-g', (t) => redraw(B.hold(draft, t.dataset.g), 'genre', t));
  const tell = B.counter(kind, view, pager, (txt, c) => { const b = s.el.querySelector('[data-act="show"]'), any = s.el.querySelector('[data-act="match"][data-v="1"]'); if (b) b.textContent = txt; if (any) any.textContent = B.anyText(kind, c); });
  tell(draft);
  return s;
}
// One title from the list he is looking at; Another one draws again without closing
export function surpriseSheet(kind, view, pager) {
  let it = null, my = 0;
  const wait = '<div class="bw-wait"><span class="spin"></span></div>';
  const s = sheet(`<div class="bw-in">${wait}</div><div class="act2 bw-acts"><button class="ghost" data-act="save">Save</button><button class="ghost" data-act="again">${B.DICE}Another one</button><button class="pill noicon" data-act="open">Open</button></div>`, {
    center: true, cls: 'bw-card',
    onClick: async (act, t, close) => {
      if (act === 'again') return next();
      if (!it) return;
      if (act === 'open') { close(); return openTitle({ ...it, kind }); }
      if (act === 'save') {
        const x = it, id = await SH.imdbOfItem(x);
        if (!id) return toast('Rapt couldn\'t find this title\'s details');
        toast(toggleFav(SH.asTitle(x, id)) ? `Saved ${x.name}` : `Removed ${x.name}`);
        if (x === it) saved();
      }
    },
    onClose: () => { my = -1; },
  });
  // (no title: only Another one is left to press)
  const saved = () => { for (const k of ['open', 'save']) { const x = s.el.querySelector(`[data-act="${k}"]`); if (x) x.style.display = it ? '' : 'none'; } const b = s.el.querySelector('[data-act="save"]'); if (b) b.textContent = it && isFav(SH.asTitle(it, it.imdb || it.id)) ? 'Saved' : 'Save'; };
  async function next() {
    const id = ++my, box = s.el.querySelector('.bw-in');
    it = null;
    const t = setTimeout(() => { if (id === my) box.innerHTML = wait; }, 250);
    const got = await B.surprise(kind, view, pager).catch(() => undefined);
    clearTimeout(t);
    if (id !== my) return;
    it = got || null;
    const pic = it && sized(it.background || it.poster, 1280);
    box.innerHTML = it ? `<div class="bw-pic"><img src="${esc(pic)}" alt=""></div><div class="bw-tx"><b>${esc(it.name)}</b><div class="fa">${facts(B.facts(it))}</div><p>${esc(it.overview || '')}</p></div>`
      : `<div class="bw-wait"><span>${got === undefined ? 'The list isn\'t answering. Try again in a minute.' : 'Nothing left in this list that you haven\'t seen. Take a filter off, or pick another list.'}</span></div>`;
    saved();
  }
  next();
  return s;
}
