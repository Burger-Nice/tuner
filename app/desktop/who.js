// Who is that? on Windows (design/ui-v1/who/SPEC.md): a film or an episode paused, the faces in the picture get their
// actors' names, and the cast sheet (W, or the button) lists who is in it, the ones on screen first. The player
// (player.js) says when the picture stands still and where it is; the shared part is app/tv/js/who/who.js.
import { whoQuery } from '../tv/js/player.js';
import { castFor, gallery, named, titleOf } from '../tv/js/who/who.js';
import { castSheet as openCast, redrawCast } from '../tv/js/who/castsheet.js';
import { settings } from '../tv/js/state.js';
import * as asked from '../tv/js/who/asked.js';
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
/** The faces themselves, small and square: the list shows whose name it would rather ask about. On this PC only. */
async function shots(pic, faces) {
  if (!faces.length) return;
  const all = new OffscreenCanvas(pic.width, pic.height);
  all.getContext('2d').putImageData(new ImageData(pic.data, pic.width, pic.height), 0, 0);
  await Promise.all(faces.map(async (f) => {
    const S = 1.5 * Math.max(f.box[2] * pic.width, f.box[3] * pic.height), c = new OffscreenCanvas(120, 120);
    c.getContext('2d').drawImage(all, (f.box[0] + f.box[2] / 2) * pic.width - S / 2, (f.box[1] + f.box[3] / 2) * pic.height - S / 2, S, S, 0, 0, 120, 120);
    const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer());
    f.shot = `data:image/jpeg;base64,${btoa(String.fromCharCode(...u))}`;
  }));
}
async function lookPhoto(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (r.status === 404 || r.status === 410) return [];   // (gone for good: nothing to try again)
  if (!r.ok) return null;
  const pic = await pixels(await r.blob(), 1000);
  return (await F.look(pic))?.map((f) => ({ ...f, box: [f.x / pic.width, f.y / pic.height, f.w / pic.width, f.h / pic.height] })) || null;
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
  redrawCast();   // (the list says at once that it is looking somewhere else)
  t = setTimeout(async () => {
    if (!(await canLook())) { if (at === me) { me.state = 'none'; redraw(); redrawCast(); } return; }
    const [q, jpg] = await Promise.all([whoQuery(), F.frame(mid)]);
    if (at !== me) return;
    if (!q || !jpg) { me.state = q ? 'none' : 'nocast'; redraw(); redrawCast(); return; }
    asked.playing(titleOf(q));
    me.q = q; me.state = 'look'; redraw();
    castFor(q).then((c) => { if (c && !c.people.length) { me.bare = true; if (at === me) redraw(); } });   // (the button doesn't offer a list that isn't there)
    const pic = await pixels(new Blob([jpg], { type: 'image/jpeg' }), 1920).catch(() => null);
    const faces = pic && await F.look(pic);
    if (at !== me) return;
    // (as parts of the picture, whatever size it's shown at; h stays in pixels too: a tiny face is never a sure one)
    me.faces = (faces || []).map((f) => ({ ...f, box: [f.x / pic.width, f.y / pic.height, f.w / pic.width, f.h / pic.height] }));
    await shots(pic, me.faces).catch(() => {});   // (without them a "?" stands there)
    if (at !== me) return;
    if (!me.faces.length) { me.state = 'done'; redraw(); redrawCast(); return; }
    const step = (people) => { if (at !== me) return; me.list = named(me.faces, people); if (me.g?.done) me.state = 'done'; redraw(); redrawCast(); };
    me.g = gallery(q, lookPhoto, step);
    step(me.g.people);
  }, now ? 0 : REST);
}
export function gone() { clearTimeout(t); at?.g?.off?.(); if (at) { at = null; redraw(); } }

/**
 * The names over the picture, each with a line to its face. A name goes under its face, else over it, else beside it, and
 * for a face that fills the picture low on it (the chin); else further off on a longer line. Never on somebody else's face or
 * another name: without room the parts go first, and then the name is left to the list. The TV's rule is the same (Who.java place).
 * r: where the picture itself is in the layer { x, y, w, h }; box: the free part { top, bottom, w }.
 */
const GAP = 16, sheetWide = () => (innerWidth < 1100 ? 340 : 440);   // (desktop.css .fl.clear .sheet: the names stay clear of it)
// a name's width as the page itself sets it, in the same font (a canvas measured some too narrow, and they were cut)
let ruler = null;
function wide(html, px) {
  if (!ruler?.isConnected) { ruler = document.createElement('div'); ruler.className = 'who-ruler'; document.body.append(ruler); }
  if (ruler._h !== html) { ruler._h = html; ruler.innerHTML = html; }
  ruler.style.fontSize = `${px}px`;
  return Math.ceil(ruler.getBoundingClientRect().width) + 3;
}
export function tags(r, box) {
  const more = at?.state === 'done' && at.faces.length > at.list.length;   // (a face without a name is marked too)
  if (!at || !r || (!at.list.length && !more)) return '';
  const b = sheetUp && !room ? { ...box, w: box.w - sheetWide() } : box;
  const a = places(r, b, true);
  if (a.clear) return a.html;
  const c = places(r, b, false);
  return c.html;
}
function places(r, box, parts) {
  const px = Math.round(Math.max(15, Math.min(21, r.h / 50))), H2 = Math.round(46 * px / 15), H1 = Math.round(32 * px / 15), put = [], L = 12, R = box.w - 12;
  const faces = at.faces.map((f) => ({ f, l: r.x + f.box[0] * r.w, t: r.y + f.box[1] * r.h, w: f.box[2] * r.w, h: f.box[3] * r.h }));
  let H = H1;   // (one line or two)
  const hits = (x, y, W, o, g) => x < o.l + o.w + g && o.l < x + W + g && y < o.t + o.h + g && o.t < y + H + g;
  let clear = true, over = 0;
  const html = at.list.map((m, i) => {
    const hid = asked.hidden(m), name = hid ? 'Show a guess' : m.person.name, role = hid ? '' : asked.partOf(m.person), part = parts && role, me = faces.find((o) => o.f === m.face), cx = me.l + me.w / 2, y1 = me.t + me.h;
    if (cx > R) return '';
    H = part ? H2 : H1;
    const words = `<span><b>${m.sure || hid ? '' : '<i>Possibly</i> '}${esc(name)}</b>${part ? `<small>${esc(role)}</small>` : ''}</span>${hid ? '' : ic('chevR')}`, W = Math.min(280 * px / 15, wide(words, px));
    const mid = Math.max(L, Math.min(R - W, cx - W / 2)), side = Math.max(box.top, Math.min(box.bottom - H, me.t + me.h / 2 - H / 2));
    const low = [mid, box.bottom - H], big = me.h > r.h * 0.6, across = [mid, me.l, me.l + me.w - W];
    const slid = [0.35, 0.65, 0.2, 0.8].map((k) => Math.max(L, Math.min(R - W, cx - W * k)));   // (a little to the side before further down: every name on a short line)
    const lower = []; for (let d = GAP + 10; d <= me.h * 1.1; d += 10) lower.push([mid, y1 + d]);   // (lower on his own chest before over his head)
    const spots = [...(big ? [low] : []), ...across.map((x) => [x, y1 + GAP]), ...slid.map((x) => [x, y1 + GAP]), ...lower.flatMap(([, y]) => [[mid, y], ...slid.map((x) => [x, y])]), ...across.map((x) => [x, me.t - GAP - H]), [me.l + me.w + GAP, side], [me.l - GAP - W, side]], near = spots.length;
    for (let d = GAP; d <= 160; d += 12) spots.push(...across.map((x) => [x, y1 + d]), ...across.map((x) => [x, me.t - d - H]));   // (further off, on a longer line)
    // (first where it doesn't lie on the body under somebody else's face either: it would read as theirs)
    const body = (x, y) => faces.some((o) => o !== me && hits(x, y, W, { l: o.l, t: o.t + o.h, w: o.w, h: o.h * 1.2 }, 0));
    const hair = (x, y) => faces.some((o) => o !== me && hits(x, y, W, { l: o.l - o.w * 0.12, t: o.t - o.h * 0.3, w: o.w * 1.24, h: o.h * 1.3 }, 4));   // (nor against somebody else's hair, where there's a choice)
    const fits = ([x, y], k) => x >= L && x + W <= R && y >= box.top && y + H <= (k < near ? box.bottom : box.deep) && !put.some((o) => hits(x, y, W, o, 4)) && !faces.some((o) => o !== me && hits(x, y, W, o, 0));
    const clean = (s, k) => k < near && fits(s, k) && !body(...s);
    const spot = spots.find((s, k) => clean(s, k) && !hair(...s)) || spots.find(clean) || spots.find(fits);
    if (!spot) { clear = false; return ''; }   // (never on another face: smaller names are tried next, and then the list has it)
    const [left, top] = spot;
    put.push({ l: left, t: top, w: W, h: H });
    if (top + H <= me.t) over++;
    const under = top >= y1, from = under ? y1 : top + H, to = under ? top : me.t;
    const quiet = lit && m.person.key !== lit && at.list.some((x) => x.person.key === lit) ? ' off' : '';
    const next = left >= me.l + me.w || left + W <= me.l, sx = left >= me.l + me.w ? me.l + me.w : left + W, sw = left >= me.l + me.w ? left - sx : me.l - sx;
    return `${next && !under && top + H > me.t && sw > 0 ? `<i class="who-ln side${left < me.l ? ' over' : ''}${quiet}" style="left:${Math.round(sx)}px;top:${Math.round(top + H / 2) - 1}px;width:${Math.round(sw)}px"></i>` : ''}${to > from && cx > left && cx < left + W ? `<i class="who-ln${under ? '' : ' over'}${quiet}" style="left:${Math.round(cx) - 1}px;top:${Math.round(from)}px;height:${Math.round(to - from)}px"></i>` : ''}<button class="who-tag${m.sure ? '' : ' maybe'}${hid ? ' guess' : ''}${lit && m.person.key === lit ? ' lit' : quiet}" data-act="who-${i}" style="left:${Math.round(left)}px;top:${Math.round(top)}px;width:${W}px;height:${H}px;font-size:${px}px">${words}</button>`;
  }).join('');
  let marks = '';
  const others = at.state === 'done' ? faces.filter((x) => !at.list.some((m) => m.face === x.f)) : [];
  if (sheetUp || others.length < 4) for (const o of others) {   // (not over a whole crowd)
    const S = 26, x = o.l + o.w / 2 - S / 2, free = (y) => y >= 0 && x >= L && x + S <= R && y + S <= box.bottom && !put.some((q) => x < q.l + q.w && q.l < x + S && y < q.t + q.h && q.t < y + S);
    const under = o.t + o.h, y = [under + GAP, o.t - S - GAP].find(free);
    if (y != null) marks += `<i class="who-ln${y > under ? '' : ' over'}" style="left:${Math.round(x + S / 2) - 1}px;top:${Math.round(y > under ? under : y + S)}px;height:${GAP}px"></i><${sheetUp ? 'i' : 'button data-act="who" data-tip="Not recognised · Other moments" aria-label="A face that was not recognised"'} class="who-q" style="left:${Math.round(x)}px;top:${Math.round(y)}px">?</${sheetUp ? 'i' : 'button'}>`;
  }
  return { html: html + marks, clear, over };
}
/** The button while paused: what became of the picture. It opens the cast whatever it says. */
export function button() {
  const s = at?.state, says = sheetUp || at?.list.length ? 'Who is that?' : at?.bare ? 'No cast list' : s === 'wait' || s === 'look' ? 'Finding names…' : s === 'done' ? `<i class="q">${at.faces.length ? 'Nobody recognised' : 'No clear face'}</i><i class="q">·</i>Other moments` : '';
  return `<button class="pv-act${sheetUp ? ' sel' : ''}" data-act="who" data-tip="Who is that? · W">${/^Finding/.test(says) ? '<i class="spin"></i>' : ic('user')}${says || 'Who is that?'}</button>`;
}
/** A name was pressed: its person, or null when that only brought the guess up. */
export function person(i) {
  const m = at?.list[i];
  if (!m) return null;
  if (asked.hidden(m)) { asked.showGuess(m.person); redraw(); redrawCast(); return null; }
  return m.person;
}
export const state = () => at && { state: at.state, faces: at.faces.length, names: at.list.map((m) => ({ name: m.person.name, sure: m.sure })), done: !!at.g?.done };

// ---------- the cast sheet ----------
/** onPerson(person): he picked someone */
let lit = '', sheetUp = false, room = false;   // (the names stay by their faces beside the list)
/** beside(on): the player makes the picture narrower while the list is up, so nobody is behind it; false: there is no room. */
/** back(): the time he paused at, once the picture is somewhere else; now(): the time in it. */
export function castSheet(onPerson, beside, onTry, back = () => '', now = () => '') {
  sheetUp = true; room = beside(true); redraw();
  return openCast({ onClose: () => { sheetUp = room = false; lit = ''; beside(false); redraw(); }, openUrl: (u) => window.tuner?.openExternal?.(u),
    onLit: (p) => { const k = p?.key || ''; if (k !== lit) { lit = k; redraw(); } }, ui: { ic, esc, sheet: (h, o) => sheet(h, { ...o, clear: true }) }, onPerson, onTry, onAsked: () => redraw(), picture: () => at && { list: at.list, more: at.state === 'done' ? at.faces.length - at.list.length : 0, unknown: at.state === 'done' ? at.faces.filter((f) => !at.list.some((m) => m.face === f)).map((f) => f.shot || '') : [], tip: at.state === 'done' ? 'try' : '', back: back(), at: now(), busy: at.state === 'wait' || at.state === 'look', say: SAY[at.state === 'done' ? (at.faces.length ? 'some' : 'nofaces') : at.state](now(), back()) } });
}
const look = (t, moved) => (moved ? `Looking at ${t}…` : 'Looking at the picture…');
const SAY = { wait: look, look, nofaces: (t, moved) => `No clear face at ${t}${moved ? ' either' : ''}`, some: (t, moved) => `Nobody recognised at ${t}${moved ? ' either' : ''}`, none: () => 'The picture could not be read' };
