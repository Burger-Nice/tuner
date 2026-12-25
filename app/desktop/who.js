// Who is that? on Windows (design/ui-v1/who/SPEC.md): a film or an episode paused, the faces in the picture get their
// actors' names, and the cast sheet (W, or the button) lists who is in it, the ones on screen first. The player
// (player.js) says when the picture stands still and where it is; the shared part is app/tv/js/who/who.js.
import { whoQuery } from '../tv/js/player.js';
import { gallery, named } from '../tv/js/who/who.js';
import { castSheet as openCast, redrawCast } from '../tv/js/who/castsheet.js';
import { settings } from '../tv/js/state.js';
import { ic, esc, sheet } from './ui.js';

const F = window.tuner?.faces || null;
const REST = 450, WARM = 60;   // ms the picture rests before it's looked at; seconds of play before the photos are read
let ready = null;              // can this PC look at pictures (the models are there)
const canLook = () => (ready ||= F ? F.ready().catch(() => false) : Promise.resolve(false));
let at = null;                 // the pause being looked at: { q, faces, list, state: 'wait' | 'look' | 'done' | 'none' | 'nocast', g }
let t = 0, warmed = '', redraw = () => {};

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
    if (!(await canLook())) { if (at === me) { me.state = 'none'; redraw(); redrawCast(); } return; }
    const [q, jpg] = await Promise.all([whoQuery(), F.frame(mid)]);
    if (at !== me) return;
    if (!q || !jpg) { me.state = q ? 'none' : 'nocast'; redraw(); redrawCast(); return; }
    me.q = q; me.state = 'look'; redraw();
    const pic = await pixels(new Blob([jpg], { type: 'image/jpeg' }), 1920).catch(() => null);
    const faces = pic && await F.look(pic);
    if (at !== me) return;
    // (as parts of the picture, whatever size it's shown at; h stays in pixels too: a tiny face is never a sure one)
    me.faces = (faces || []).map((f) => ({ ...f, box: [f.x / pic.width, f.y / pic.height, f.w / pic.width, f.h / pic.height] }));
    if (!me.faces.length) { me.state = 'done'; redraw(); redrawCast(); return; }
    const step = (people) => { if (at !== me) return; me.list = named(me.faces, people); if (me.g?.done) me.state = 'done'; redraw(); redrawCast(); };
    me.g = gallery(q, lookPhoto, step);
    step(me.g.people);
  }, now ? 0 : REST);
}
export function gone() { clearTimeout(t); at?.g?.off?.(); if (at) { at = null; redraw(); } }

/** The names over the picture, each with a line to its face. When they would land on each other the parts go, so there is
 *  room for the names. r: where the picture itself is in the layer { x, y, w, h }; box: the free part { top, bottom, w }. */
let pen = null;
const wide = (t, font) => { pen ||= new OffscreenCanvas(1, 1).getContext('2d'); pen.font = `${font} Inter, sans-serif`; return pen.measureText(t).width; };
export function tags(r, box) {
  if (!at?.list.length || !r || sheetUp) return '';
  const a = places(r, box, true);
  return (a.clear ? a : places(r, box, false)).html;
}
function places(r, box, parts) {
  const H = parts ? 46 : 32, put = [];
  let clear = true;
  const html = at.list.map((m, i) => {
    const [x, y, w, h] = m.face.box, { name, role } = m.person, part = parts && role;
    const W = Math.round(Math.min(260, 28 + Math.max(wide(`${m.sure ? '' : 'Possibly '}${name}`, '650 15px'), part ? wide(role, '500 13px') : 0)));
    const cx = r.x + (x + w / 2) * r.w, y0 = r.y + y * r.h, y1 = y0 + h * r.h;
    let top = Math.max(box.top, Math.min(box.bottom - H, y1 + 12 + H <= box.bottom ? y1 + 12 : y0 - H - 12));
    const left = Math.max(12, Math.min(box.w - W - 12, cx - W / 2));
    for (let n = 0; n < 6; n++) { const hit = put.find((o) => left < o.left + o.W + 6 && o.left < left + W + 6 && Math.abs(o.top - top) < H + 4); if (!hit) break; clear = false; top = hit.top + 2 * H + 6 <= box.bottom ? hit.top + H + 6 : hit.top - H - 6; }
    put.push({ left, top, W });
    const from = top >= y1 ? y1 : top + H, to = top >= y1 ? top : y0;
    return `${to > from && cx > left && cx < left + W ? `<i class="who-ln" style="left:${Math.round(cx) - 1}px;top:${Math.round(from)}px;height:${Math.round(to - from)}px"></i>` : ''}<button class="who-tag${m.sure ? '' : ' maybe'}" data-act="who-${i}" style="left:${Math.round(left)}px;top:${Math.round(top)}px;width:${W}px;height:${H}px"><b>${m.sure ? '' : '<i>Possibly</i> '}${esc(name)}</b>${part ? `<small>${esc(role)}</small>` : ''}</button>`;
  }).join('');
  return { html, clear };
}
/** The button's words while paused: what is happening, never a promise. */
export function button() {
  const s = at?.state, busy = s === 'look' && !at.list.length;
  return `<button class="pv-act" data-act="who" data-tip="Who is that? · W">${ic('user')}${busy ? 'Looking…' : 'Who is that?'}</button>`;
}
export const person = (i) => at?.list[i]?.person || null;
export const state = () => at && { state: at.state, faces: at.faces.length, names: at.list.map((m) => ({ name: m.person.name, sure: m.sure })), done: !!at.g?.done };

// ---------- the cast sheet ----------
/** onPerson(person): he picked someone */
let sheetUp = false;   // (the names step aside while the list is open)
export function castSheet(onPerson) {
  sheetUp = true; redraw();
  return openCast({ onClose: () => { sheetUp = false; redraw(); }, ui: { ic, esc, sheet }, onPerson, picture: () => at && { list: at.list, say: SAY[at.state === 'done' ? (at.faces.length ? 'some' : 'nofaces') : at.state] } });
}
const SAY = { wait: 'Looking at the picture…', look: 'Looking at the picture…', nofaces: 'No faces found in this picture.', some: 'Nobody in this picture could be named for sure.', none: 'The picture could not be read, so here is the cast.' };
