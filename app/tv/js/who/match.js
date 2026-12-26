// Who is that? which of the cast a face is (design/ui-v1/who/SPEC.md, "When it says a name"). Numbers in, names out.
// SURE and MAYBE were measured, not guessed: tests/who/measure.js (0.363 is also
// where OpenCV draws the line for this model).
export const SURE = 0.45, MAYBE = 0.363, GAP = 0.06, SMALL = 42;

export function near(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

/** faces: [{ vec, h }]; people: [{ key, vecs: [] }]. Each face gets { key, score, gap, sure } or null; nobody is in the picture twice. */
export function match(faces, people, { sure = SURE, maybe = MAYBE, gap = GAP } = {}) {
  const pairs = [];
  faces.forEach((f, i) => {
    const l = people.filter((p) => p.vecs?.length).map((p) => ({ i, key: p.key, score: Math.max(...p.vecs.map((v) => near(f.vec, v))) })).sort((a, b) => b.score - a.score);
    if (!l.length) return;
    pairs.push({ ...l[0], gap: l[0].score - (l[1]?.score ?? 0), h: f.h });
  });
  const out = faces.map(() => null), used = new Set();
  for (const p of pairs.sort((a, b) => b.score - a.score)) {
    if (p.score < maybe || p.gap < gap || used.has(p.key)) continue;
    used.add(p.key);
    out[p.i] = { key: p.key, score: p.score, gap: p.gap, sure: p.score >= sure && p.h >= SMALL };
  }
  return out;
}
