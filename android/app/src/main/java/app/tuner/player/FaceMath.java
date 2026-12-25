package app.tuner.player;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Who is that? the sums around the two face models (design/ui-v1/who/SPEC.md): the same steps as app/tv/js/who/engine.js,
 * which runs on Windows; change both together (tests/who/engine-test.js and FaceMathTest check them against one another).
 * A picture is ARGB pixels, row by row.
 */
final class FaceMath {
    private FaceMath() {}
    static final int SIDE = 640, FACE = 112;
    private static final int[] STRIDES = { 8, 16, 32 };
    private static final double[] SPOTS = { 38.2946, 51.6963, 73.5318, 51.5014, 56.0252, 71.7366, 41.5493, 92.3655, 70.7299, 92.2041 };

    static final class Face { double x, y, w, h, score; final double[] pts = new double[10]; float[] vec; }
    static final class Fit { float[] input; double kx, ky; }

    /** The picture shrunk into the detector's square, each pixel the mean of what it covers, blue first. */
    static Fit fit(int[] px, int width, int height) {
        double k = Math.min(1, (double) SIDE / Math.max(width, height));
        int w = Math.max(1, (int) Math.round(width * k)), h = Math.max(1, (int) Math.round(height * k)), n = SIDE * SIDE;
        float[] out = new float[3 * n];
        for (int y = 0; y < h; y++) {
            int y0 = (int) ((long) y * height / h), y1 = Math.max(y0 + 1, (int) ((long) (y + 1) * height / h));
            for (int x = 0; x < w; x++) {
                int x0 = (int) ((long) x * width / w), x1 = Math.max(x0 + 1, (int) ((long) (x + 1) * width / w));
                long r = 0, g = 0, b = 0;
                for (int j = y0; j < y1; j++) for (int i = j * width + x0, e = j * width + x1; i < e; i++) { int p = px[i]; r += (p >> 16) & 255; g += (p >> 8) & 255; b += p & 255; }
                float c = (y1 - y0) * (x1 - x0);
                int at = y * SIDE + x;
                out[at] = b / c; out[n + at] = g / c; out[2 * n + at] = r / c;
            }
        }
        Fit f = new Fit();
        f.input = out; f.kx = (double) width / w; f.ky = (double) height / h;
        return f;
    }

    private static double over(Face a, Face b) {
        double w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        return w > 0 && h > 0 ? w * h / (a.w * a.h + b.w * b.h - w * h) : 0;
    }
    /** The detector's answers (cls_8, obj_8, bbox_8, kps_8, …) as faces in the picture's own pixels, the surest first. */
    static List<Face> faces(Map<String, float[]> out, double kx, double ky, double min) {
        List<Face> all = new ArrayList<>(), keep = new ArrayList<>();
        for (int s : STRIDES) {
            float[] cls = out.get("cls_" + s), obj = out.get("obj_" + s), box = out.get("bbox_" + s), kps = out.get("kps_" + s);
            int cols = SIDE / s;
            for (int i = 0; i < cls.length; i++) {
                double score = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * (double) Math.min(1, Math.max(0, obj[i])));
                if (score < min) continue;
                int c = i % cols, r = i / cols;
                double w = Math.exp(box[4 * i + 2]) * s, h = Math.exp(box[4 * i + 3]) * s;
                Face f = new Face();
                for (int k = 0; k < 5; k++) { f.pts[2 * k] = (kps[10 * i + 2 * k] + c) * s * kx; f.pts[2 * k + 1] = (kps[10 * i + 2 * k + 1] + r) * s * ky; }
                f.x = ((box[4 * i] + c) * s - w / 2) * kx; f.y = ((box[4 * i + 1] + r) * s - h / 2) * ky; f.w = w * kx; f.h = h * ky; f.score = score;
                all.add(f);
            }
        }
        all.sort((a, b) -> Double.compare(b.score, a.score));
        for (Face f : all) { boolean hit = false; for (Face k : keep) if (over(k, f) > 0.3) { hit = true; break; } if (!hit) keep.add(f); }
        return keep;
    }

    /** The turn, size and place that brings the five points nearest to where SFace expects them: { a, b, tx, ty }, or null. */
    static double[] pose(double[] pts) {
        double mx = 0, my = 0, ux = 0, uy = 0, a = 0, b = 0, d = 0;
        for (int i = 0; i < 10; i += 2) { mx += pts[i] / 5; my += pts[i + 1] / 5; ux += SPOTS[i] / 5; uy += SPOTS[i + 1] / 5; }
        for (int i = 0; i < 10; i += 2) {
            double x = pts[i] - mx, y = pts[i + 1] - my, u = SPOTS[i] - ux, v = SPOTS[i + 1] - uy;
            a += x * u + y * v; b += x * v - y * u; d += x * x + y * y;
        }
        if (d == 0) return null;
        a /= d; b /= d;
        return new double[] { a, b, ux - a * mx + b * my, uy - b * mx - a * my };
    }
    /** The face turned upright, 112 px, red first; a larger face is averaged down. */
    static float[] upright(int[] px, int width, int height, double[] pts) {
        double[] m = pose(pts);
        if (m == null) return null;
        double a = m[0], b = m[1], d = a * a + b * b;
        if (d == 0) return null;
        int n = Math.min(6, Math.max(1, (int) Math.round(1 / Math.sqrt(d)))), N = FACE * FACE;
        float[] out = new float[3 * N];
        double[] sum = new double[3];
        for (int v = 0; v < FACE; v++) for (int u = 0; u < FACE; u++) {
            sum[0] = sum[1] = sum[2] = 0;
            for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) {
                double p = u + (i + 0.5) / n - 0.5 - m[2], q = v + (j + 0.5) / n - 0.5 - m[3];
                double x = (a * p + b * q) / d, y = (a * q - b * p) / d;
                int x0 = (int) Math.floor(x), y0 = (int) Math.floor(y);
                double fx = x - x0, fy = y - y0;
                int p00 = at(px, width, height, x0, y0), p10 = at(px, width, height, x0 + 1, y0), p01 = at(px, width, height, x0, y0 + 1), p11 = at(px, width, height, x0 + 1, y0 + 1);
                for (int c = 0; c < 3; c++) {
                    int s = 16 - 8 * c;
                    sum[c] += (((p00 >> s) & 255) * (1 - fx) + ((p10 >> s) & 255) * fx) * (1 - fy) + (((p01 >> s) & 255) * (1 - fx) + ((p11 >> s) & 255) * fx) * fy;
                }
            }
            for (int c = 0; c < 3; c++) out[c * N + v * FACE + u] = (float) (sum[c] / (n * n));
        }
        return out;
    }
    private static int at(int[] px, int w, int h, int x, int y) { return x < 0 || y < 0 || x >= w || y >= h ? 0 : px[y * w + x]; }

    static float[] unit(float[] v) {
        double s = 0;
        for (float x : v) s += (double) x * x;
        s = Math.sqrt(s);
        if (s == 0) s = 1;
        float[] out = new float[v.length];
        for (int i = 0; i < v.length; i++) out[i] = (float) (v[i] / s);
        return out;
    }
}
