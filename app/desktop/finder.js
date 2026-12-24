// The Library's Filters sheet, Surprise me and the line of moods or what is on (design/ui-v1/browse/SPEC.md). One file for
// the iPhone and Windows (copied, like acctui.js): app/phone/finder.js and app/desktop/finder.js are the same. What a press
// means is js/browse.js's, shared with the TV.
import * as B from '../tv/js/browse.js';
import * as SH from '../tv/js/shelves.js';
import { toggleFav, isFav } from '../tv/js/state.js';
import { toast } from '../tv/js/ui.js';
import { sized } from '../tv/js/util.js';
import { sheet, esc, facts } from './ui.js';
import { openTitle } from './detail.js';

// Nothing on: the moods, one press each. Something on: what it is, each tag taking itself off.
export function strip(kind, f) {
  if (!B.count(f)) return `<div class="chips bw-strip">${B.picks(kind).map((p) => `<button class="chip" data-pick="${p.key}" title="${esc(p.sub)}">${esc(p.label)}</button>`).join('')}</div>`;
  return `<div class="chips bw-strip">${B.tags(f, kind).map((t) => `<button class="chip bw-t${t.out ? ' out' : ''}" data-tag="${t.k}" data-v="${esc(t.v || '')}" aria-label="${t.out ? 'No ' : ''}${esc(t.label)}, take off">${t.out ? B.NO : B.TICK}${t.out ? `<s>${esc(t.label)}</s>` : esc(t.label)}${B.X}</button>`).join('')}<button class="chip bw-q" data-act="clear">Clear all</button></div>`;
}
// Closing it keeps what was chosen, however it's closed (as on the TV)
export function filterSheet(kind, view, pager, onDone) {
  let draft = view.f;
  const s = sheet(`<div class="bw-top"><h3>Genres &amp; filters</h3><button class="ghost sm" data-act="reset">Clear all</button></div><div class="body bw-body">${B.sheetBody(kind, draft)}</div><div class="act2"><button class="pill noicon" data-act="show">${B.showText(kind)}</button></div>`, {
    full: true, cls: 'bw-sh',
    onClick: (act, t, close) => {
      if (act === 'show') return close();
      const next = act === 'reset' ? B.blank() : B.press(draft, act, t.dataset);
      if (!next) return;
      draft = next;
      const { g, k, v } = t.dataset, body = s.el.querySelector('.bw-body');
      body.innerHTML = B.sheetBody(kind, draft);
      // (the keyboard's place: the same choice, redrawn)
      const same = g ? body.querySelector(`.bw-g[data-g="${CSS.escape(g)}"]`) : k ? body.querySelector(`[data-act="${act}"][data-k="${k}"][data-v="${CSS.escape(v || '')}"]`) : null;
      same?.focus({ preventScroll: true });
      tell(draft);
    },
    onClose: () => onDone(draft),
  });
  const tell = B.counter(kind, view, pager, (txt) => { const b = s.el.querySelector('[data-act="show"]'); if (b) b.textContent = txt; });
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
  const saved = () => { const b = s.el.querySelector('[data-act="save"]'); if (b) b.textContent = it && isFav(SH.asTitle(it, it.imdb || it.id)) ? 'Saved' : 'Save'; };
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
