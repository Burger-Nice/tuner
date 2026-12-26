package app.tuner.player;

import static org.junit.Assert.*;

import org.junit.Test;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Who is that? (design/ui-v1/who/SPEC.md): the TV's sums give what app/tv/js/who/engine.js gives (tests/who/engine-test.js wrote the file). */
public class FaceMathTest {
    private static final int W = 1000, H = 700;
    private static final double[] PTS = { 401.5, 300.25, 498, 320, 440, 372, 395, 410.5, 470, 426 }, SMALL = { 100, 100, 122, 98, 111, 112, 103, 121, 120, 120 };

    private static Map<String, double[]> file() throws Exception {
        File f = new File("../../tests/who/face-math.txt");
        if (!f.exists()) f = new File("tests/who/face-math.txt");
        Map<String, double[]> m = new HashMap<>();
        for (String line : Files.readAllLines(f.toPath())) {
            String[] p = line.trim().split(" ");
            double[] v = new double[p.length - 1];
            for (int i = 0; i < v.length; i++) v[i] = Double.parseDouble(p[i + 1]);
            m.put(p[0], v);
        }
        return m;
    }
    private static int[] picture() {
        int[] px = new int[W * H];
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) px[y * W + x] = 0xFF000000 | ((x * 7 + y * 3) % 256) << 16 | ((x + y * 5) % 256) << 8 | (x * y) % 256;
        return px;
    }
    private static void put(Map<String, float[]> out, int s, int i, float c, float w, float h) {
        out.get("cls_" + s)[i] = c; out.get("obj_" + s)[i] = 1;
        float[] b = { 0.5f, 0.25f, w, h };
        System.arraycopy(b, 0, out.get("bbox_" + s), 4 * i, 4);
        for (int k = 0; k < 10; k++) out.get("kps_" + s)[10 * i + k] = k / 4f - 1;
    }
    private static double[] some(float[] a) { double[] l = new double[60]; for (int i = 0; i < 60; i++) l[i] = a[(int) ((long) i * 7919 % a.length)]; return l; }
    private static double[] moved() { double[] p = PTS.clone(); for (int i = 0; i < 10; i++) p[i] -= i % 2 == 1 ? 300 : 400; return p; }

    @Test public void sameAsThePage() throws Exception {
        Map<String, double[]> want = file();
        int[] px = picture();
        FaceMath.Fit fit = FaceMath.fit(px, W, H);
        assertArrayEquals(want.get("scale"), new double[] { fit.kx, fit.ky }, 1e-3);
        float[] seen = new float[3 * 640 * 448];
        for (int c = 0; c < 3; c++) System.arraycopy(fit.input, c * 409600, seen, c * 640 * 448, 640 * 448);
        assertArrayEquals(want.get("fit"), some(seen), 1e-3);

        Map<String, float[]> out = new HashMap<>();
        for (int s : new int[] { 8, 16, 32 }) { int n = (640 / s) * (640 / s); out.put("cls_" + s, new float[n]); out.put("obj_" + s, new float[n]); out.put("bbox_" + s, new float[4 * n]); out.put("kps_" + s, new float[10 * n]); }
        put(out, 16, 410, 0.9f, 1.5f, 1.75f); put(out, 16, 411, 0.8f, 1.5f, 1.75f); put(out, 32, 50, 0.7f, 1, 1.25f); put(out, 8, 100, 0.2f, 1, 1);
        List<Double> l = new ArrayList<>();
        for (FaceMath.Face f : FaceMath.faces(out, fit.kx, fit.ky, 0.7)) { l.add(f.x); l.add(f.y); l.add(f.w); l.add(f.h); l.add(f.score); for (double p : f.pts) l.add(p); }
        assertArrayEquals(want.get("faces"), l.stream().mapToDouble(Double::doubleValue).toArray(), 1e-3);

        assertArrayEquals(want.get("pose"), FaceMath.pose(PTS), 1e-3);
        assertArrayEquals(want.get("large"), some(FaceMath.upright(px, W, H, PTS)), 1e-2);
        assertArrayEquals(want.get("small"), some(FaceMath.upright(px, W, H, SMALL)), 1e-2);
        assertArrayEquals(want.get("edge"), some(FaceMath.upright(px, W, H, moved())), 1e-2);
        float[] v = new float[128];
        for (int i = 0; i < 128; i++) v[i] = i - 60;
        float[] u = FaceMath.unit(v);
        double[] d = new double[128];
        for (int i = 0; i < 128; i++) d[i] = u[i];
        assertArrayEquals(want.get("unit"), d, 1e-5);
    }
    @Test public void nothingToTurn() { assertNull(FaceMath.pose(new double[10])); }
}
