package app.tuner.player;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.PixelCopy;
import android.view.SurfaceView;

import com.google.mlkit.common.MlKit;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.util.ArrayList;
import java.util.List;

/**
 * Options > Clock test: can this TV's player see its own picture, and can the game clock be read off it? A look every two
 * seconds: the video plane is copied (PixelCopy; the overlays aren't in it), the words on it are read on the device (ML Kit,
 * its model in the app) and ClockRead looks for the clock. The pictures stay in memory, one at a time, and are never kept
 * or sent. A test only: it changes no setting and nothing else uses it.
 */
final class ClockTest {
    interface Told { void look(Result r); void done(Result r); }
    static final class Result {
        int looks, wanted, seen, black, refused, unread, read, code;   // seen: pictures that came; code: the last refusal's
        int w, h;
        long grabMs, readMs;         // summed over the pictures seen
        String last = "", words = "", trouble = "";
        final List<ClockRead.Look> list = new ArrayList<>();
    }

    private static final int W = 1920, H = 1080;
    private static final long EVERY = 2000;
    private static boolean started;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final SurfaceView view;
    private final Told told;
    private final Result res = new Result();
    private TextRecognizer reader;
    private Bitmap pic;
    private boolean over, busy;

    ClockTest(Context c, SurfaceView view, int looks, Told told) {
        this.view = view;
        this.told = told;
        res.wanted = looks;
        // (its own start-up provider is taken out in the manifest: nothing of ML Kit runs until a test does)
        if (!started) { MlKit.initialize(c.getApplicationContext()); started = true; }
        reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        pic = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
    }

    void start() { main.post(this::look); }

    /** Stops without a result. */
    void stop() {
        over = true;
        main.removeCallbacksAndMessages(null);
        if (!busy) free();   // (a copy or a read still under way ends first: it is using the picture)
    }
    private void free() {
        if (reader != null) { reader.close(); reader = null; }
        if (pic != null) { pic.recycle(); pic = null; }
    }

    private void look() {
        if (over) return;
        final long at = System.currentTimeMillis(), t0 = SystemClock.elapsedRealtime();
        busy = true;
        try {
            Rect f = view.getHolder().getSurfaceFrame();
            res.w = f.width(); res.h = f.height();
            PixelCopy.request(view, pic, (code) -> {
                if (over) { busy = false; free(); return; }
                if (code != PixelCopy.SUCCESS) { res.refused++; res.code = code; next(at, null, t0); return; }
                res.grabMs += SystemClock.elapsedRealtime() - t0;
                res.seen++;
                if (flat(pic)) { res.black++; next(at, null, t0); return; }
                read(at, t0);
            }, main);
        } catch (IllegalArgumentException e) {   // (no surface yet, or it has just gone)
            res.refused++; res.trouble = "no picture yet";
            next(at, null, t0);
        }
    }

    private void read(long at, long t0) {
        final long t1 = SystemClock.elapsedRealtime();
        reader.process(InputImage.fromBitmap(pic, 0)).addOnCompleteListener((task) -> {
            if (over) { busy = false; free(); return; }
            ClockRead.Clock c = null;
            if (task.isSuccessful()) {
                res.readMs += SystemClock.elapsedRealtime() - t1;
                res.read++;
                List<ClockRead.Piece> ps = new ArrayList<>();
                StringBuilder all = new StringBuilder();
                for (Text.TextBlock b : task.getResult().getTextBlocks()) for (Text.Line l : b.getLines()) {
                    Rect r = l.getBoundingBox();
                    if (r == null) continue;
                    ps.add(new ClockRead.Piece(l.getText(), r.left, r.top, r.right, r.bottom));
                    if (all.length() < 160) all.append(all.length() > 0 ? " · " : "").append(l.getText());
                }
                res.words = all.toString();
                c = ClockRead.find(ps);
            } else {
                res.unread++;
                res.trouble = task.getException() == null ? "" : task.getException().getClass().getSimpleName();
            }
            next(at, c, t0);
        });
    }

    private void next(long at, ClockRead.Clock c, long t0) {
        busy = false;
        res.looks++;
        res.list.add(new ClockRead.Look(at, c));
        if (c != null) res.last = c.label();
        if (res.looks >= res.wanted) { over = true; free(); told.done(res); return; }
        told.look(res);
        if (!over) main.postDelayed(this::look, Math.max(100, EVERY - (SystemClock.elapsedRealtime() - t0)));
    }

    /** One colour all over: what a TV that keeps its picture to itself hands back (usually black). */
    private static boolean flat(Bitmap b) {
        int lo = 255, hi = 0;
        for (int y = H / 32; y < H; y += H / 16) for (int x = W / 64; x < W; x += W / 32) {
            int p = b.getPixel(x, y), g = (((p >> 16) & 255) * 3 + ((p >> 8) & 255) * 6 + (p & 255)) / 10;
            if (g < lo) lo = g;
            if (g > hi) hi = g;
        }
        return hi - lo < 6;
    }
}
