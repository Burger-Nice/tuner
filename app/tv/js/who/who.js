// Who is that? the brain the three apps share (design/ui-v1/who/SPEC.md): the cast of what is playing, the numbers of
// their photos (made on the device, kept in IndexedDB), and which of them the faces in a paused picture are. How a
// picture's faces are found is the app's own (`look`): Windows' helper process, the TV's native player; the iPhone has none.
import { castOf, morePhotos, regulars } from './cast.js';
import { match } from './match.js';

const cache = window.Core.cache, DAY = 864e5, FIRST = 45, MOST = 110, V = 2;   // (MOST: how many of the cast are looked at, from FIRST on one photo each; V: how a kept cast was made)
const casts = new Map(), nums = new Map(), boxes = new Map(), making = new Map();
export const titleOf = (q) => keyOf(q);
const keyOf = (q) => `${q.imdb}${q.kind === 'series' ? `:${+q.season || 0}:${+q.episode || 0}` : ''}`;

/** q: { kind: 'movie' | 'series', imdb, season, episode } -> { people, from } or null when nobody could be asked */
export function castFor(q) {
  const k = keyOf(q);
  if (!casts.has(k)) {
    casts.set(k, (async () => {
      const kept = await cache.get(`who:cast:${k}`);
      if (kept?.v === V && Date.now() - kept.at < (kept.people.length ? 30 : 2) * DAY) return kept;
      const c = await castOf(q);
      if (!c) { casts.delete(k); return kept?.people ? kept : null; }
      const v = { ...c, at: Date.now(), v: V };
      if (c.part) casts.delete(k); else cache.set(`who:cast:${k}`, v);   // (some of it wasn't answered: asked again next time)
      return v;
    })());
  }
  return casts.get(k);
}

// a photo's numbers: the largest face, unless another is about as large (then it can't be told whose photo it is)
async function numbersOf(url, look) {
  if (nums.has(url)) return nums.get(url);
  const kept = await cache.get(`who:face:${url}`);
  if (kept?.at) boxes.set(url, kept.at);
  let v = kept?.v;
  if (v === undefined) {
    const f = await look(url).catch(() => null);
    if (!f) return null;   // (the photo or the engine didn't answer: tried again next time)
    const l = [...f].sort((a, b) => b.w * b.h - a.w * a.h);
    v = l.length && !(l[1] && l[1].h > l[0].h * 0.6) ? Float32Array.from(l[0].vec) : 0;
    if (v && l[0].box) boxes.set(url, [...l[0].box]);
    cache.set(`who:face:${url}`, { v, at: boxes.get(url) });
  }
  nums.set(url, v);
  return v;
}

/** Where the face is in a photo that has been read, as parts of it [x, y, w, h], for a list's round photos; else undefined. */
export const photoFace = (url) => boxes.get(url);
/** The ones found on an earlier day too. */
export const photoFaces = (people) => Promise.all(people.map(async (p) => { const u = p.photos?.[0]; if (u && !boxes.has(u)) { const k = await cache.get(`who:face:${u}`); if (k?.at || k?.at === null) boxes.set(u, k.at); } }));
/** The iPhone finds only where a face is (app/phone/facefind.js); null: it looked, and there is none. */
export function keepFace(url, box) { boxes.set(url, box); cache.set(`who:face:${url}`, { at: box }); }
/** The photo's address for a small round one: Commons has a small size ready; a face that is far away needs the larger. */
export const smallPhoto = (p) => { const u = p.photos?.[0] || '', f = boxes.get(u); return f && f[2] < 0.3 ? u : u.replace('?width=500', '?width=250'); };

// (asked once a month, found or not)
async function moreOf(p) {
  const k = `who:more:${p.key}`, kept = await cache.get(k);
  if (kept && Date.now() - kept.at < 30 * DAY) return kept.photos;
  const photos = await morePhotos(p);
  if (photos) cache.set(k, { photos, at: Date.now() });
  return photos || [];
}
/** In the order their photos are read: the leads, this episode's guests, then the rest (a long-running show has forty leads). */
export function inTurn(people) {
  const leads = people.filter((p) => !p.guest);
  return [...leads.slice(0, 15), ...people.filter((p) => p.guest), ...leads.slice(15)];
}
/** Everyone's numbers, the leads first. look(url) -> the faces of that photo. step(people): each time more are known. */
export function gallery(q, look, step) {
  const k = keyOf(q);
  if (!making.has(k)) {
    const g = { people: [], done: false, steps: new Set() };
    making.set(k, g);
    g.all = (async () => {
      const c = await castFor(q);
      const list = inTurn(c?.people || []);
      let i = 0, missed = !c;
      const work = async () => {
        while (i < Math.min(MOST, list.length)) {
          const many = i < FIRST ? 3 : 1, p = list[i++];
          if (!p.photos.length) p.photos = await moreOf(p);
          const vecs = [];
          for (const u of p.photos.slice(0, many)) { const v = await numbersOf(u, look); if (v) vecs.push(v); else if (v === null) missed = true; }
          if (vecs.length) g.people.push({ ...p, vecs });
          g.steps.forEach((f) => f(g.people));
        }
      };
      await Promise.all([work(), work()]);
      if (c?.from === 'tvmaze') { for (const p of await regulars(q)) if (!list.some((x) => x.key === p.key)) list.push(p); await Promise.all([work(), work()]); }
      g.done = true;
      if (missed) making.delete(k);   // (what couldn't be had is tried again at the next pause)
      g.steps.forEach((f) => f(g.people));
      g.steps.clear();
      return g.people;
    })();
  }
  const g = making.get(k);
  if (step && !g.done) g.steps.add(step);
  return { get people() { return g.people; }, get done() { return g.done; }, all: g.all, off: () => g.steps.delete(step) };
}

/** faces as `look` gives them -> [{ face, person, sure }] for the ones that could be named, left to right */
export function named(faces, people) {
  const by = new Map(people.map((p) => [p.key, p]));
  return match(faces, people).map((m, i) => m && { face: faces[i], person: by.get(m.key), sure: m.sure, score: m.score }).filter(Boolean).sort((a, b) => a.face.x - b.face.x);
}

/** Whose photo a person's page shows, when it is one from here (their licences ask for it); '' for anybody else's. */
export async function photoBy(url) {
  if (/static\.tvmaze\.com/.test(url || '')) return 'TVmaze, CC BY-SA';
  if (!photoPage(url)) return '';
  return (await photoCredits([{ photos: [url] }])).get(url) || 'Wikimedia Commons';
}
/** A Commons photo's own page: who made it, and its licence. */
export const photoPage = (u) => { const f = (/commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^?]+)/.exec(u || '') || [])[1]; return f ? `https://commons.wikimedia.org/wiki/File:${f}` : ''; };

/** Who made the Commons photos, for the cast sheet (their licences ask for it): photo address -> "Name, CC BY-SA 4.0" */
const credits = new Map();
export async function photoCredits(people) {
  const file = (u) => (/commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^?]+)/.exec(u) || [])[1];
  const want = people.map((p) => p.photos?.[0]).filter((u) => u && file(u) && !credits.has(u));
  for (let i = 0; i < want.length; i += 40) {
    const some = want.slice(i, i + 40), title = (u) => `File:${decodeURIComponent(file(u)).replace(/_/g, ' ')}`;
    try {
      const r = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=extmetadata&iiextmetadatafilter=Artist|LicenseShortName&titles=${encodeURIComponent(some.map(title).join('|'))}`, { signal: AbortSignal.timeout(12000) });
      const pages = Object.values((await r.json())?.query?.pages || {});
      for (const u of some) {
        const m = pages.find((p) => p.title === title(u))?.imageinfo?.[0]?.extmetadata;
        const by = new DOMParser().parseFromString(m?.Artist?.value || '', 'text/html').body;
        by.querySelectorAll('[style*="none"]').forEach((x) => x.remove());   // (Commons writes some names twice, once hidden)
        let who = by.textContent.trim().replace(/\s+/g, ' ').replace(/^(.{4,}?) ?\1$/, '$1').slice(0, 60);
        const free = /public domain/i.test(m?.LicenseShortName?.value || '');
        if (/^(unknown|anonymous)/i.test(who)) who = free ? '-' : '';
        if (m) credits.set(u, who === '-' ? 'Public domain' : [who || 'Wikimedia Commons', m.LicenseShortName?.value].filter(Boolean).join(', '));
      }
    } catch { /* the sheet says Wikimedia Commons */ }
  }
  return credits;
}
