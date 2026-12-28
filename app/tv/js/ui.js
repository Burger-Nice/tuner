// Overlays shared by every screen: toasts, sheets and menus. A sheet takes the focus while it is open and gives it back
// to whatever opened it when it closes (Back closes it).
import { $, esc, ic, focusPath, findPath } from './util.js';
import { pushLayer, popLayer, focus, entryOf } from './focus.js';
import { sfx } from './sfx.js';
import { on } from './state.js';

let toastT;
// Toasts never take focus and never bind a key.
export function toast(msg, ms = 2800) {
  const t = $('#toast');
  if (!t) return;
  if (!msg) { t.hidden = true; return; }   // ('' takes it away)
  t.innerHTML = `<span class="toast">${esc(msg)}</span>`;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), ms);
}
// The Stremio sync's notices (addons.js emits them): here, not in a screen, so the TV, iPhone and Windows apps all show
// them, each in its own #toast.
on('addon-toast', (m) => toast(m, 4000));

const stack = [];   // open overlays: { el, opener, onClose }
export const overlayOpen = () => stack.length > 0;
// html: the overlay markup (a .sheet, .menu or .ctxmenu); actions: { 'data-act value': fn }.
export function openOverlay(html, { onClick, onClose, focusSel, scrim = true, onKey, onBack } = {}) {   // (onBack: true when Back was dealt with, and the overlay stays)
  const host = $('#overlays');
  const el = document.createElement('div');
  el.className = 'ov';
  el.innerHTML = (scrim ? '<div class="scrim"></div>' : '') + html;
  host.appendChild(el);
  // the control that opened it, and how to find it again if the screen redraws while the sheet is up
  const opener = document.activeElement, scr = opener?.closest?.('[data-screen]');
  const entry = { el, opener, scr, key: scr ? focusPath(opener, scr) : null, onClose, onKey, onBack };
  stack.push(entry);
  sfx.request('open');   // only when a key opened it
  el.addEventListener('click', (e) => { const t = e.target.closest('[data-act]'); if (t && onClick) onClick(t.dataset.act, t, e); });
  requestAnimationFrame(() => el.classList.add('in'));
  pushLayer(el, (focusSel && el.querySelector(focusSel)) || null);
  return {
    el,
    close: (restore = true) => closeOverlay(entry, restore),
  };
}
function closeOverlay(entry, restore = true) {
  const i = stack.indexOf(entry);
  if (i < 0) return;
  stack.splice(i, 1);
  entry.el.remove();
  const back = !restore ? null : entry.opener?.isConnected ? entry.opener : entry.scr ? findPath(entry.scr, entry.key) || entryOf(entry.scr) : null;
  popLayer(entry.el, back);
  entry.onClose?.();
}
// Back closes the topmost overlay. Returns true if one was closed.
// Back closing a sheet (a pick that closes a menu is an OK, and sounds like one).
export function closeTop() { const e = stack[stack.length - 1]; if (!e) return false; if (e.onBack?.()) return true; sfx.request('close'); closeOverlay(e); return true; }
export function overlayKey(k, e) { const top = stack[stack.length - 1]; return !!top?.onKey?.(k, e); }

// A menu of radio rows (Sort, version, groups...): rows = [{ v, l, sub, on, dis }]
// (more rows than fit above the screen's safe edge scroll inside the menu)
export function radioMenu({ title, rows, value, onPick, extra = '', style = 'right:48px;top:120px;width:352px', cls = 'menu' }) {
  const list = rows.map((r) => `<div class="lr fx${r.dis ? ' dis' : ''}" tabindex="-1" data-act="pick" data-v="${esc(r.v)}"><span class="rd${r.v === value ? ' on' : ''}"></span><span class="grow ellipsis">${esc(r.l)}</span>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</div>`).join('');
  const long = rows.length > 6;
  const html = `<div class="${cls}" style="${style}"><h3>${esc(title)}</h3>${long ? `<div class="sheet-body" style="max-height:300px"><div class="inner" data-col>${list}</div></div>` : `<div data-col>${list}</div>`}${extra}</div>`;
  const ov = openOverlay(html, {
    focusSel: `[data-v="${CSS.escape(String(value ?? ''))}"]`,
    onClick: (act, t) => { if (act === 'pick') { ov.close(); onPick(t.dataset.v); } },
  });
  if (long) scrollList(ov.el);
  return ov;
}

// Context menu for hold OK on a card: Save to Saved first and focused, so hold then OK saves.
// rows: [{ icon, lead (markup in place of the icon: a crest), label, run, dis }]; opts.cls: 'cu-w' (the 292 px menu of
// catch-up 5.4, whose first row is Watch from tip-off), and with it the placement rule of 5.4.
export function contextMenu(anchor, rows, { cls = '', title = '', scrim = false } = {}) {
  const r = anchor.getBoundingClientRect();
  const ov = openOverlay(`<div class="ctxmenu${cls ? ' ' + cls : ''}" style="left:${Math.max(48, r.left + 12)}px;top:${Math.max(27, r.top + 24)}px" data-col>${title ? `<div class="t-label t-2 ctxhead">${esc(title)}</div>` : ''}${rows.map((row, i) => `<div class="lr fx${row.dis ? ' dis' : ''}" tabindex="-1" data-act="${i}">${row.lead || ic(row.icon || 'chevR', 'sm')}${esc(row.label)}</div>`).join('')}</div>`, {
    scrim,
    focusSel: rows.focus != null ? `[data-act="${rows.focus}"]` : null,
    onClick: (act) => { ov.close(); rows[+act]?.run(); },
  });
  const m = ov.el.querySelector('.ctxmenu'), h = m.offsetHeight, w = m.offsetWidth;
  if (cls.includes('cu-w')) {
    // below the card if it fits by y 513; else above if that clears the card; else beside the card (its right + 16, or
    // its left − 16 − the menu), y clamped to the safe area (the cards under it aren't focusable while it's open)
    const left = Math.min(Math.max(48, r.left + 12), 912 - w);
    if (r.bottom + 8 + h <= 513) { m.style.left = `${left}px`; m.style.top = `${r.bottom + 8}px`; return ov; }
    if (r.top - 8 - h >= 27) { m.style.left = `${left}px`; m.style.top = `${r.top - 8 - h}px`; return ov; }
    const x = r.right + 16 + w <= 912 ? r.right + 16 : Math.max(48, r.left - 16 - w);
    m.style.left = `${x}px`; m.style.top = `${Math.min(Math.max(27, r.top + r.height / 2 - h / 2), 513 - h)}px`;
    return ov;
  }
  // clamped by its measured height to the safe line (y 513); when that pushes it up over the card, it opens above it
  m.style.left = `${Math.min(Math.max(48, r.left + 12), 912 - w)}px`;   // (it grows to fit a long row, up to 340)
  let y = Math.min(Math.max(27, r.top + 24), 513 - h);
  if (y < r.top + 24 && r.top - 8 - h >= 27) y = r.top - 8 - h;
  m.style.top = `${y}px`;
  return ov;
}

export function confirmMenu({ title, text, yes, no = 'Cancel', onYes, onNo, alt = '', onAlt, yesFirst = false, risky = false }) {   // (alt: a third way; yesFirst: the yes risks nothing, so it leads and has the focus; risky: it can show a score, so it isn't the bright one)
  const born = Date.now();   // (a double press: its second half isn't an answer)
  const noB = `<span class="btn2 fx" tabindex="-1" data-act="no">${esc(no)}</span>`, yesB = `<span class="${risky ? 'btn2' : 'btn'} fx" tabindex="-1" data-act="yes">${esc(yes)}</span>`, altB = alt ? `<span class="btn2 fx" tabindex="-1" data-act="alt">${esc(alt)}</span>` : '';
  const ov = openOverlay(`<div class="menu" style="left:50%;top:50%;transform:translate(-50%,-50%);width:${alt ? 516 : 420}px"><h3>${esc(title)}</h3>${text ? `<p class="t-body" style="padding:0 8px 12px">${esc(text)}</p>` : ''}<div data-row class="row-flex" style="gap:20px;padding:4px 8px">${yesFirst ? yesB + noB + altB : noB + altB + yesB}</div></div>`, {
    focusSel: yesFirst ? '[data-act="yes"]' : '[data-act="no"]',
    onClick: (act) => { if (Date.now() - born < 400) return; ov.close(); if (act === 'yes') onYes(); else if (act === 'alt') onAlt(); else onNo?.(); },
  });
  return ov;
}
// Sheets with more rows than fit: the list slides so the focused row stays inside (with room for its ring).
// It's placed at once for the row the sheet opens on (focus() from opening a sheet fires no tvfocus), and the
// focused row keeps 14 px from either edge: its ring is 4-5 px outside it.
export function scrollList(root) {
  // (measured on screen: a row's offsetTop is relative to whatever positioned box holds it, not to the list)
  const place = (row) => {
    const body = row?.closest?.('.sheet-body'); if (!body) return;
    const inner = body.querySelector('.inner');
    const cur = -(parseFloat((inner.style.transform.match(/-?[\d.]+/) || [0])[0]) || 0);
    const b = body.getBoundingClientRect(), r = row.getBoundingClientRect(), pad = 8;   // (the body's padding)
    let t = cur;
    if (r.bottom > b.bottom - pad - 14) t = cur + r.bottom - (b.bottom - pad - 14);
    else if (r.top < b.top + pad + 14) t = Math.max(0, cur - (b.top + pad + 14 - r.top));
    inner.style.transform = `translateY(${-t}px)`;
    // more below (or above) than shows: the edge fades, so you know to keep going
    const ih = inner.scrollHeight, vh = body.clientHeight - 2 * pad;
    body.classList.toggle('more', ih - t > vh + 2);
    body.classList.toggle('less', t > 2);
  };
  root.addEventListener('tvfocus', (e) => place(e.target));
  if (root.contains(document.activeElement)) {
    const inner = document.activeElement.closest('.sheet-body')?.querySelector('.inner');
    if (inner) { inner.style.transition = 'none'; place(document.activeElement); inner.offsetHeight; inner.style.transition = ''; }
  }
}
export { focus };

// ---------- small parts shared by screens and sheets (from screens/addons.js) ----------
export const PUZZLE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4.5a2 2 0 1 1 4 0V6h3.5a1 1 0 0 1 1 1v3.5H17a2 2 0 1 0 0 4h1.5V18a1 1 0 0 1-1 1H14v-1.5a2 2 0 1 0-4 0V19H6.5a1 1 0 0 1-1-1v-3.5H7a2 2 0 1 0 0-4H5.5V7a1 1 0 0 1 1-1H10z"/></svg>';
export const SPIN = '<svg class="ic ad-spin" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg>';
// Text fields open the TV keyboard on OK (as on the sign-in screen); Enter on it moves on, Back closes it.
export function fieldKeys(root, order, after) {
  let opening = false;
  root.addEventListener('click', (e) => {
    const f = e.target.closest('input.field'); if (!f || !f.readOnly) return;
    opening = true; f.readOnly = false; f.blur(); f.focus(); opening = false;
    try { f.setSelectionRange(f.value.length, f.value.length); } catch {}
  });
  root.addEventListener('keydown', (e) => {
    const f = e.target.closest?.('input.field'); if (!f || f.readOnly) return;
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); f.readOnly = true; const i = order.indexOf(f.id); focus(i >= 0 && i < order.length - 1 ? root.querySelector('#' + order[i + 1]) : after()); }
    if (e.key === 'Escape' || e.keyCode === 4) { e.preventDefault(); e.stopPropagation(); f.readOnly = true; focus(f); }
  }, true);
  root.addEventListener('focusout', (e) => { const f = e.target.closest?.('input.field'); if (f && !f.readOnly && !opening) f.readOnly = true; });
}
// Something to read (a film's description, a person's biography): a sheet that ▲▼ scroll when it's long. Markup in.
export function readSheet(title, facts, body) {
  const ov = openOverlay(`<div class="sheet about" style="width:520px"><h3 class="clamp2">${title}</h3>${facts ? `<div class="t-cap" style="margin-top:-4px">${facts}</div>` : ''}
    <div class="sheet-body"><div class="inner fx" tabindex="-1" data-col style="outline:none">
      ${body}
    </div></div><div class="t-cap" data-more style="text-align:right"></div></div>`, {
    focusSel: '.inner',
    onKey: (k) => {
      if (k !== 'up' && k !== 'down') return false;
      const inner = ov.el.querySelector('.inner'), box = inner.parentElement;
      const max = Math.max(0, inner.scrollHeight - box.clientHeight + 16);
      const y = Math.max(0, Math.min(max, (inner._y || 0) + (k === 'down' ? 120 : -120)));
      inner._y = y; inner.style.transform = `translateY(${-y}px)`;
      hint();
      return true;
    },
  });
  const hint = () => {
    const inner = ov.el.querySelector('.inner'), box = inner.parentElement, y = inner._y || 0;
    const more = inner.scrollHeight - box.clientHeight + 16 - y > 4;
    ov.el.querySelector('[data-more]').textContent = more ? '▼ More' : y > 0 ? '▲ Back to the top' : '';
    box.classList.toggle('more', more); box.classList.toggle('less', y > 0);   // (the text fades where it goes on)
  };
  hint();
  return ov;
}
