// Who is that? on the TV (design/ui-v1/who/SPEC.md): the native player (Who.java) copies the paused picture and finds the
// faces, in it and in the cast's photos; this page knows the cast and says whose they are. Called by player.js with the
// player's events. Slowly on purpose while a film plays: one photo at a time, and the engine is let go of after.
import { castFor, gallery, named, photoCredits, photoFace, photoFaces, smallPhoto } from './who.js';
import { shortAbout } from './cast.js';
import { settings } from '../state.js';

const WARM = 90;   // seconds of play before the cast's photos are read
const TELL = { tvmaze: 'Cast, photos: TVmaze (CC BY-SA)', wikidata: 'Wikidata, Wikipedia, Commons, TVmaze' };
let send = () => {}, query = async () => null, leave = () => {}, hold = () => '';
/** o: { cmd, query: whoQuery, leave(then): closes the player, then calls then() } */
export function wire(o) { send = (m) => o.cmd('who', m); query = o.query; leave = o.leave; hold = o.hold; }

const auto = () => settings().whoOnPause !== false;
const floats = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Float32Array(u.buffer); };
// a face as the engine shares it: parts of the picture, and its height in pixels
const faceOf = (f) => ({ x: f.box[0], y: f.box[1], w: f.box[2], h: +f.h, box: f.box, vec: floats(f.vec) });

let n = 0, off = null, chain = Promise.resolve(), warmed = '', from = { id: '', t: 0, played: 0 };
const waiting = new Map();
const ask = (url) => new Promise((res) => { const id = ++n, t = setTimeout(() => { waiting.delete(id); res(null); }, 45000); waiting.set(id, (v) => { clearTimeout(t); res(v); }); send({ do: 'photo', id, url }); });
const lookPhoto = (url) => { const r = chain.then(() => ask(url)); chain = r.catch(() => {}); return r; };

export function started() { off?.(); off = null; send({ do: 'auto', on: auto() }); }
export function closed() { off?.(); off = null; for (const [, f] of waiting) f(null); waiting.clear(); warmed = ''; }

export async function event(e) {
  if (e.type === 'who-photo') { const f = waiting.get(+e.id); waiting.delete(+e.id); f?.(e.faces ? e.faces.map((x) => { const y = faceOf(x); return { ...y, w: y.w || 1, h: y.h || 1 }; }) : null); return; }
  if (e.type === 'who-faces') {
    off?.(); off = null;
    if (!e.faces) return;
    const q = await query();
    if (q) castFor(q).then((c) => { if (c && !c.people.length) send({ do: 'nocast', look: e.look }); });   // (the button doesn't offer a list that isn't there)
    if (!e.faces.length) return;
    if (!q) { send({ do: 'names', look: e.look, done: true, list: [] }); return; }   // (it isn't known which film this is)
    const faces = e.faces.map(faceOf);
    let g = null;
    const tell = (people) => send({ do: 'names', look: e.look, done: !!g?.done, faces: e.faces.map((f) => f.box), list: named(faces, people).map((m) => ({ key: m.person.key, name: m.person.name, role: m.person.role, photo: smallPhoto(m.person), face: photoFace(m.person.photos?.[0]), sure: m.sure, box: m.face.box })) });
    g = gallery(q, lookPhoto, tell);
    off = g.off;
    tell(g.people);
    return;
  }
  if (e.type === 'who-person') {   // someone in the panel was pressed: their page (screens/person.js), once the player is closed
    const q = await query(), p = q && ((await castFor(q))?.people.find((x) => x.key === e.key) || gallery(q, lookPhoto).people.find((x) => x.key === e.key));
    const film = p && hold(e.key);
    if (p) leave(async () => (await import('../screens/person.js')).openPerson({ tmdb: p.tmdb, imdb: p.imdb, name: p.name, photo: p.photos?.[0], face: photoFace(p.photos?.[0]), film, role: e.part ? p.role : '', about: p.about, born: p.born, died: p.died }));
    return;
  }
  if (e.type === 'need') {   // what: 'cast', the panel opened
    const q = await query(), c = q ? await castFor(q) : { people: [], from: '' };
    const l = c?.people.slice(0, 60);
    if (l) await photoFaces(l);
    const tell = (by) => send({ do: 'cast', people: l?.map((p) => ({ key: p.key, name: p.name, role: p.role, about: shortAbout(p.about), guest: !!p.guest, photo: smallPhoto(p), face: photoFace(p.photos?.[0]), by: by?.get(p.photos?.[0]) || '' })), credit: c ? TELL[c.from] || '' : '' });
    tell();
    if (c?.from === 'wikidata') tell(await photoCredits(l));   // (the photographers: Commons' licences ask for them)
  }
}

/** The play goes on (the player's progress): the photos are read ahead once, so a pause has its names soon. */
export async function playing(id, sec) {
  if (from.id !== id) from = { id, t: sec, played: 0 };
  from.played += Math.max(0, Math.min(15, sec - from.t)); from.t = sec;   // (a seek isn't play)
  if (warmed === id || from.played < WARM || !auto()) return;
  warmed = id;
  const q = await query();
  if (q) gallery(q, lookPhoto).all.then(() => send({ do: 'rest' })).catch(() => {});
}
