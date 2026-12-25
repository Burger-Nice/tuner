// Who is that? on Windows (design/ui-v1/who/SPEC.md): a film or an episode paused, the faces in the picture get their
// actors' names, and the cast sheet (W, or the button) lists who is in it, the ones on screen first. The player
// (player.js) says when the picture stands still and where it is; the shared part is app/tv/js/who/who.js.
import { whoQuery } from '../tv/js/player.js';
import { castFor, gallery, named, photoCredits, photoPage } from '../tv/js/who/who.js';
import { settings } from '../tv/js/state.js';
import { ic, esc, sheet } from './ui.js';

const F = window.tuner?.faces || null;
const REST = 450, WARM = 60;   // ms the picture rests before it's looked at; seconds of play before the photos are read
let ready = null;              // can this PC look at pictures (the models are there)
const canLook = () => (ready ||= F ? F.ready().catch(() => false) : Promise.resolve(false));
let at = null;                 // the pause being looked at: { q, faces, list, state: 'wait' | 'look' | 'done' | 'none' | 'nocast', g }
let t = 0, warmed = '', redraw = () => {}, open = null;

export const onRedraw = (f) => { redraw = f; };
export const auto = () => settings().whoOnPause !== false;

// a picture's bytes as pixels, no larger than the engine gains from
async function pixels(blob, most) {
  const b = await createImageBitmap(blob), k = Math.min(1, most / Math.max(b.width, b.height)), w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k));
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(b, 0, 0, w, h);
  b.close();
  return { data: x.getImageData(0, 0, w, h).data, width: w, height: h };
}
async function lookPhoto(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (r.status === 404 || r.status === 410) return [];   // (gone for good: nothing to try again)
  return r.ok ? F.look(await pixels(await r.blob(), 1000)) : null;
}

/** Playing for a while: the cast's photos are read now, so the first pause has its names at once. */
let since = { id: null, t: 0 };
export async function playing(id, sec) {
  if (since.id !== id || sec < since.t) since = { id, t: sec };
  if (sec - since.t < WARM || warmed === id || !auto()) return;
  warmed = id;
  if (!(await canLook())) return;
  const q = await whoQuery();
  if (q) gallery(q, lookPhoto);
}

/** The picture stands still (or stands somewhere else now): look at it once it has rested. mid: mpv's picture. */
export function paused(mid, { now = false } = {}) {
  gone();
  if (!auto() && !now) return;
  const me = at = { state: 'wait', faces: [], list: [] };
  t = setTimeout(async () => {
    if (!(await canLook())) { if (at === me) { me.state = 'none'; redraw(); } return; }
    const [q, jpg] = await Promise.all([whoQuery(), F.frame(mid)]);
    if (at !== me) return;
    if (!q || !jpg) { me.state = q ? 'none' : 'nocast'; redraw(); return; }
    me.q = q; me.state = 'look'; redraw();
    const pic = await pixels(new Blob([jpg], { type: 'image/jpeg' }), 1920).catch(() => null);
    const faces = pic && await F.look(pic);
    if (at !== me) return;
    // (as parts of the picture, whatever size it's shown at; h stays in pixels too: a tiny face is never a sure one)
    me.faces = (faces || []).map((f) => ({ ...f, box: [f.x / pic.width, f.y / pic.height, f.w / pic.width, f.h / pic.height] }));
    if (!me.faces.length) { me.state = 'done'; redraw(); return; }
    const step = (people) => { if (at !== me) return; me.list = named(me.faces, people); if (me.g?.done) me.state = 'done'; redraw(); refresh(); };
    me.g = gallery(q, lookPhoto, step);
    step(me.g.people);
  }, now ? 0 : REST);
}
export function gone() { clearTimeout(t); at?.g?.off?.(); if (at) { at = null; redraw(); } }

/** The names over the picture. r: where the picture itself is in the layer { x, y, w, h }; box: the free part { top, bottom, w }. */
export function tags(r, box) {
  if (!at?.list.length || !r) return '';
  const W = 210, H = 46, put = [];
  return at.list.map((m, i) => {
    const [x, y, w, h] = m.face.box;
    const cx = r.x + (x + w / 2) * r.w, under = r.y + (y + h) * r.h + 10, over = r.y + y * r.h - H - 10;
    let top = under + H <= box.bottom ? under : over;
    top = Math.max(box.top, Math.min(box.bottom - H, top));
    const left = Math.max(12, Math.min(box.w - W - 12, cx - W / 2));
    for (let n = 0; n < 6; n++) { const hit = put.find((o) => Math.abs(o.left - left) < W && Math.abs(o.top - top) < H + 4); if (!hit) break; top = hit.top + H + 6 <= box.bottom - H ? hit.top + H + 6 : hit.top - H - 6; }
    put.push({ left, top });
    return `<button class="who-tag${m.sure ? '' : ' maybe'}" data-act="who-${i}" style="left:${Math.round(left)}px;top:${Math.round(top)}px;width:${W}px"><b>${m.sure ? '' : '<i>Possibly</i> '}${esc(m.person.name)}</b>${m.person.role ? `<small>${esc(m.person.role)}</small>` : ''}</button>`;
  }).join('');
}
/** The button's words while paused: what is happening, never a promise. */
export function button() {
  const s = at?.state, busy = s === 'look' && !at.list.length;
  return `<button class="pv-act" data-act="who" data-tip="Who is that? · W">${ic('user')}${busy ? 'Looking…' : 'Who is that?'}</button>`;
}
export const person = (i) => at?.list[i]?.person || null;
export const state = () => at && { state: at.state, faces: at.faces.length, names: at.list.map((m) => ({ name: m.person.name, sure: m.sure })), done: !!at.g?.done };

// ---------- the cast sheet ----------
const FROM = { tvmaze: 'Cast and photos from TVmaze (CC BY-SA)', wikidata: 'Cast from Wikidata, photos from Wikimedia Commons' };
function row(p, i, cr, note = '') {
  const u = p.photos?.[0], c = cr?.get(u);
  return `<button class="lr who-row" data-act="p${i}"><span class="who-ph">${u ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${ic('user')}</span><span class="col">${esc(p.name)}${p.role || note ? `<small>${esc([p.role, note].filter(Boolean).join(' · '))}</small>` : ''}${c ? `<small class="who-cr">Photo: ${esc(c)}</small>` : ''}</span></button>`;
}
let shown = [], guests = false, cast = null, cr = null;
function body() {
  if (cast === undefined) return '<p class="tx">Getting the cast…</p>';
  if (!cast) return '<p class="tx">The cast could not be reached. Check the internet and try again.</p>';
  if (!cast.people.length) return '<p class="tx">Nobody is listed for this one yet.</p>';
  const on = at?.list || [], keys = new Set(on.map((m) => m.person.key));
  shown = [];
  const add = (p, note) => { shown.push(p); return row(p, shown.length - 1, cr, note); };
  const rest = cast.people.filter((p) => !keys.has(p.key)), main = rest.filter((p) => !p.guest).slice(0, 40), g = rest.filter((p) => p.guest);
  return `${on.length ? `<div class="who-h">In this picture</div>${on.map((m) => add(m.person, m.sure ? '' : 'Possibly')).join('')}` : at?.state === 'done' && at.faces.length ? '<p class="tx">Nobody in this picture could be named for sure.</p>' : ''}
    <div class="who-h">Cast</div>${main.map((p) => add(p)).join('') || '<p class="tx">Only guests are listed.</p>'}
    ${g.length ? (guests ? `<div class="who-h">Guests in this episode</div>${g.map((p) => add(p)).join('')}` : `<button class="lr" data-act="guests">${ic('eye')}<span class="col">Show this episode's guests<small>It can give away who turns up</small></span></button>`) : ''}
    <p class="who-from">${FROM[cast.from] || ''}</p>`;
}
function refresh() { const b = open?.el.querySelector('.body'); if (b) { const y = b.scrollTop; b.innerHTML = body(); b.scrollTop = y; } }
/** onPerson(person): he picked someone */
export async function castSheet(onPerson) {
  cast = undefined; cr = null; guests = false;
  const me = open = sheet(`<h3>Who is that?</h3><div class="body">${body()}</div>`, {
    onClick: (a, el, close) => { if (a === 'guests') { guests = true; refresh(); } else if (/^p\d+$/.test(a)) { const p = shown[+a.slice(1)]; if (p) { close(); onPerson(p); } } },
    onClose: () => { if (open === me) open = null; },
  });
  const q = await whoQuery(), c = q ? await castFor(q) : { people: [], from: '' };
  if (open !== me) return;
  cast = c;
  refresh();
  if (c?.from === 'wikidata') { const x = await photoCredits(c.people.slice(0, 40)); if (open === me) { cr = x; refresh(); } }
}
export { photoPage };
