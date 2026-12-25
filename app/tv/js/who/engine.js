// Who is that? the face engine (design/ui-v1/who/SPEC.md): finds the faces in a picture (YuNet) and turns each into 128
// numbers that are close for the same person (SFace). Plain maths over RGBA pixels, so the same file runs in the Windows
// app's helper process and in the tests. The TV has the same steps in Java (FaceMath.java): change both together.
// Models: OpenCV's face_detection_yunet_2023mar (MIT) and face_recognition_sface_2021dec (Apache 2.0).
const SIDE = 640, STRIDES = [8, 16, 32];
export const FACE = 112;
// where the eyes, the nose and the corners of the mouth go in the 112 px picture SFace was trained on
const SPOTS = [38.2946, 51.6963, 73.5318, 51.5014, 56.0252, 71.7366, 41.5493, 92.3655, 70.7299, 92.2041];

// a picture shrunk to fit the detector's square (each output pixel is the mean of what it covers), blue first
export function fit({ data, width, height }) {
  const k = Math.min(1, SIDE / Math.max(width, height)), w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k));
  const out = new Float32Array(3 * SIDE * SIDE), n = SIDE * SIDE;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * height / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * height / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * width / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * width / w));
      let r = 0, g = 0, b = 0;
      for (let j = y0; j < y1; j++) for (let i = (j * width + x0) * 4, e = (j * width + x1) * 4; i < e; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
      const c = (y1 - y0) * (x1 - x0), at = y * SIDE + x;
      out[at] = b / c; out[n + at] = g / c; out[2 * n + at] = r / c;
    }
  }
  return { input: out, kx: width / w, ky: height / h };
}

const over = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h / (a.w * a.h + b.w * b.h - w * h) : 0;
};
// the detector's answers as faces in the picture's own pixels: { x, y, w, h, score, pts: [x, y] * 5 }, the surest first
export function facesOf(out, kx, ky, min = 0.7) {
  const all = [];
  for (const s of STRIDES) {
    const cls = out[`cls_${s}`], obj = out[`obj_${s}`], box = out[`bbox_${s}`], kps = out[`kps_${s}`], cols = SIDE / s;
    for (let i = 0; i < cls.length; i++) {
      const score = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * Math.min(1, Math.max(0, obj[i])));
      if (score < min) continue;
      const c = i % cols, r = Math.floor(i / cols);
      const w = Math.exp(box[4 * i + 2]) * s, h = Math.exp(box[4 * i + 3]) * s;
      const pts = [];
      for (let k = 0; k < 5; k++) pts.push((kps[10 * i + 2 * k] + c) * s * kx, (kps[10 * i + 2 * k + 1] + r) * s * ky);
      all.push({ x: ((box[4 * i] + c) * s - w / 2) * kx, y: ((box[4 * i + 1] + r) * s - h / 2) * ky, w: w * kx, h: h * ky, score, pts });
    }
  }
  all.sort((a, b) => b.score - a.score);
  const keep = [];
  for (const f of all) if (!keep.some((k) => over(k, f) > 0.3)) keep.push(f);
  return keep;
}

// the turn, size and place (no skew) that brings five points nearest to SPOTS: [a, b, tx, ty], x' = ax - by + tx, y' = bx + ay + ty
export function pose(pts) {
  let mx = 0, my = 0, ux = 0, uy = 0;
  for (let i = 0; i < 10; i += 2) { mx += pts[i] / 5; my += pts[i + 1] / 5; ux += SPOTS[i] / 5; uy += SPOTS[i + 1] / 5; }
  let a = 0, b = 0, d = 0;
  for (let i = 0; i < 10; i += 2) {
    const x = pts[i] - mx, y = pts[i + 1] - my, u = SPOTS[i] - ux, v = SPOTS[i + 1] - uy;
    a += x * u + y * v; b += x * v - y * u; d += x * x + y * y;
  }
  if (!d) return null;
  a /= d; b /= d;
  return [a, b, ux - a * mx + b * my, uy - b * mx - a * my];
}
// the face turned upright as SFace wants it: 112 px, red first. A face much larger than that is averaged, not skipped through.
export function upright({ data, width, height }, pts) {
  const m = pose(pts);
  if (!m) return null;
  const [a, b, tx, ty] = m, d = a * a + b * b;
  if (!d) return null;
  const n = Math.min(6, Math.max(1, Math.round(1 / Math.sqrt(d)))), out = new Float32Array(3 * FACE * FACE), N = FACE * FACE;
  const px = (x, y, c) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : data[(y * width + x) * 4 + c]);
  for (let v = 0; v < FACE; v++) for (let u = 0; u < FACE; u++) {
    const sum = [0, 0, 0];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const p = u + (i + 0.5) / n - 0.5 - tx, q = v + (j + 0.5) / n - 0.5 - ty;
      const x = (a * p + b * q) / d, y = (a * q - b * p) / d, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      for (let c = 0; c < 3; c++) sum[c] += (px(x0, y0, c) * (1 - fx) + px(x0 + 1, y0, c) * fx) * (1 - fy) + (px(x0, y0 + 1, c) * (1 - fx) + px(x0 + 1, y0 + 1, c) * fx) * fy;
    }
    for (let c = 0; c < 3; c++) out[c * N + v * FACE + u] = sum[c] / (n * n);
  }
  return out;
}
export function unit(v) {
  let s = 0;
  for (const x of v) s += x * x;
  s = Math.sqrt(s) || 1;
  return Float32Array.from(v, (x) => x / s);
}

/** ort: onnxruntime's module; yunet and sface: the models' bytes. */
export async function engine(ort, yunet, sface) {
  const o = { executionProviders: ['wasm'], logSeverityLevel: 3 };
  const det = await ort.InferenceSession.create(yunet, o), rec = await ort.InferenceSession.create(sface, o);
  const inName = rec.inputNames.includes('data') ? 'data' : rec.inputNames[0];
  async function find(pic) {
    const { input, kx, ky } = fit(pic);
    const r = await det.run({ [det.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIDE, SIDE]) });
    return facesOf(Object.fromEntries(Object.entries(r).map(([k, t]) => [k, t.data])), kx, ky);
  }
  async function vector(pic, face) {
    const input = upright(pic, face.pts);
    if (!input) return null;
    const r = await rec.run({ [inName]: new ort.Tensor('float32', input, [1, 3, FACE, FACE]) });
    return unit(r[rec.outputNames[0]].data);
  }
  return {
    // every face of a picture, with its numbers; the largest first, at most `max`
    async look(pic, max = 12) {
      const l = (await find(pic)).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, max);
      for (const f of l) f.vec = await vector(pic, f);
      return l.filter((f) => f.vec);
    },
  };
}
