// The iPhone's round photos, cropped to the face (design/ui-v1/who/SPEC.md): many of Commons' photos show the whole person,
// and in a small circle nobody can be told from another. Only where a face is, never whose. vendor/facefind.js
// (scripts/build-facefind.js) is loaded the first time it's needed; what is found is kept with the photo's address.
import { photoFace, photoFaces, keepFace } from '../tv/js/who/who.js';

let lib = null, chain = Promise.resolve();
const load = () => (lib ||= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'vendor/facefind.js'; s.onload = () => ok(window.tracking.ViolaJones); s.onerror = () => { lib = null; no(new Error('facefind')); };
  document.head.append(s);
}));
const missed = new Set();   // (not answered: not asked again until the app starts anew)

// the clearest face, as parts of the photo; null: none
async function findIn(url) {
  const V = await load(), r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('photo');
  const src = URL.createObjectURL(await r.blob()), img = new Image();
  try {
    img.src = src; await img.decode();
    for (const most of [300, 200, 520]) {   // (the large one last: a small face, the whole person in the photo)
      const k = most / Math.max(img.width, img.height), w = Math.round(img.width * k), h = Math.round(img.height * k), c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, w, h);
      const l = V.detect(x.getImageData(0, 0, w, h).data, w, h, 1, 1.2, 1.5, 0.1, V.classifiers.face).filter((r) => r.total > 1 && r.y < h * 0.7).sort((p, q) => q.total * q.width - p.total * p.width)[0];   // (found once only: too often a pattern)
      if (l) return [l.x / w, Math.max(0, l.y - l.height * 0.15) / h, l.width / w, (l.height * 1.2) / h];   // (it marks brow to chin: the hair belongs in the circle too)
    }
    return null;
  } finally { URL.revokeObjectURL(src); }
}

/** Finds the faces in these people's photos, one photo at a time. step(): one more is known. */
export async function findFaces(people, step) {
  await photoFaces(people);
  for (const p of people) {
    const u = p.photos?.[0];
    if (!u || photoFace(u) !== undefined || missed.has(u)) continue;
    const one = chain.then(async () => {
      if (photoFace(u) !== undefined || missed.has(u)) return !!photoFace(u);   // (the strip and the sheet ask for the same ones)
      try { keepFace(u, await findIn(u)); return !!photoFace(u); } catch { missed.add(u); return false; }
    });
    chain = one.catch(() => {});
    if (await one) step?.(u);
  }
}
