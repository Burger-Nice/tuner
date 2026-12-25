package app.tuner.player;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.SystemClock;
import android.view.PixelCopy;
import android.view.SurfaceView;

import java.util.ArrayList;
import java.util.List;

/**
 * Options > Clock test: can this TV's player see its own picture, and can the game clock be read off it? A look every two
 * seconds: the video plane is copied (PixelCopy; the overlays aren't in it), the words on it are read on the device
 * (ClockReader, in a process of its own: the reader's library can crash on some devices, and must not take the picture
 * down with it) and ClockRead looks for the clock. The pictures stay in memory, one at a time, and are never kept or sent.
 * A test only: it changes no setting and nothing else uses it.
 */
final class ClockTest {
    interface Told { void starting(); void look(Result r); void done(Result r); }
    static final class Result {
        int looks, wanted, seen, black, refused, unread, read, code;   // seen: pictures that came; code: the last refusal's
        int w, h;
        long grabMs, readMs;         // summed over the pictures seen
        long startMs = -1;           // how long the reader took to get ready (-1: it didn't)
        String last = "", words = "", trouble = "";
        final List<ClockRead.Look> list = new ArrayList<>();
    }

    private static final int W = 1920, H = 1080;
    private static final long EVERY = 2000, READY = 60000, SLOW = 15000;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Context app;
    private final SurfaceView view;
    private final Told told;
    private final Result res = new Result();
    private Messenger reader;   // null: not there yet, or gone
    private boolean gone;       // it crashed, never came or can't start: the looks go on, to tell whether the picture can be seen
    private Bitmap pic;
    private boolean over, busy;
    private boolean ready, looking;
    private long from;
    private int asked;          // the look waiting for its words (0: none)
    private int owed;           // the look the reader is still busy with: `asked`, or one the test went on without
    private long askedAt, askedFrom, askedT0;
    // Too slow: the test goes on, and the words still count when they come. No new picture is sent until then. (One late
    // answer used to end the reading for the whole test.)
    private final Runnable late = () -> { if (asked > 0) { asked = 0; res.unread++; res.trouble = "no answer"; next(askedAt, null, askedT0); } };
    private final Messenger answers = new Messenger(new Handler(Looper.getMainLooper(), (m) -> { answer(m); return true; }));
    private final ServiceConnection link = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName n, IBinder b) { if (!over && !gone) { reader = new Messenger(b); warm(); } }
        @Override public void onServiceDisconnected(ComponentName n) { lost("it crashed on this TV"); }
    };

    ClockTest(Context c, SurfaceView view, int looks, Told told) {
        app = c.getApplicationContext();
        this.view = view;
        this.told = told;
        res.wanted = looks;
        pic = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
    }

    void start() {
        from = SystemClock.elapsedRealtime();
        if (!app.bindService(new Intent(app, ClockReader.class), link, Context.BIND_AUTO_CREATE)) lost("it can't start");
        else waiting();
    }
    /** The first picture costs the reader far more than the rest (its library and models are loaded: 16 s on the slow test
     *  emulator, then 5 s a picture; a 15 s limit passed or failed by luck), so it reads one of its
     *  own first, and the looks start when it has. Without an answer they start anyway: the picture is half of the test. */
    private void warm() {
        Message m = Message.obtain(null, ClockReader.WARM);
        m.replyTo = answers;
        try { reader.send(m); } catch (android.os.RemoteException e) { lost("it crashed on this TV"); }
    }
    private void waiting() {
        if (over || looking) return;
        if (SystemClock.elapsedRealtime() - from > READY) { begin(); return; }
        told.starting();
        if (!over) main.postDelayed(this::waiting, 3000);
    }
    private void begin() { if (over || looking) return; looking = true; look(); }
    /** The reader is gone: the look that waited for it ends without a clock, and no more are read. */
    private void lost(String why) {
        if (over || gone) return;
        gone = true; reader = null;
        res.trouble = why;
        main.removeCallbacks(late);
        owed = 0;
        if (!looking) main.post(this::begin);
        else if (asked > 0) { asked = 0; res.unread++; next(askedAt, null, askedT0); }
    }

    /** Stops without a result. */
    void stop() {
        over = true;
        main.removeCallbacksAndMessages(null);
        if (!busy) free();   // (a copy still under way ends first: it is writing to the picture)
    }
    private boolean let;
    private void free() {
        reader = null;
        if (!let) { let = true; try { app.unbindService(link); } catch (IllegalArgumentException ignored) {} }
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
        busy = false;
        if (reader == null || !ready || owed > 0) { res.unread++; if (!gone && owed == 0) res.trouble = "still starting"; next(at, null, t0); return; }
        asked = owed = res.looks + 1; askedAt = at; askedT0 = t0; askedFrom = SystemClock.elapsedRealtime();
        Message m = Message.obtain(null, asked);
        Bundle d = new Bundle();
        d.putParcelable("pic", pic);   // (a picture this size travels as shared memory)
        m.setData(d);
        m.replyTo = answers;
        main.postDelayed(late, SLOW);
        try { reader.send(m); } catch (android.os.RemoteException e) { lost("it crashed on this TV"); }
    }
    private void answer(Message m) {
        if (over || gone) return;
        Bundle d = m.getData();
        if (m.what == ClockReader.WARM) {
            ready = true;
            res.startMs = SystemClock.elapsedRealtime() - from;
            res.trouble = d.getString("trouble", "");
            begin();
            return;
        }
        if (m.what != owed) return;
        boolean waited = asked == owed;
        int which = owed - 1;
        main.removeCallbacks(late);
        asked = owed = 0;
        res.trouble = "";
        ClockRead.Clock c = null;
        String[] words = d.getStringArray("words");
        int[] boxes = d.getIntArray("boxes");
        if (words != null && boxes != null) {
            res.readMs += SystemClock.elapsedRealtime() - askedFrom;
            res.read++;
            List<ClockRead.Piece> ps = new ArrayList<>();
            StringBuilder all = new StringBuilder();
            for (int i = 0; i < words.length; i++) {
                ps.add(new ClockRead.Piece(words[i], boxes[4 * i], boxes[4 * i + 1], boxes[4 * i + 2], boxes[4 * i + 3]));
                if (all.length() < 160) all.append(all.length() > 0 ? " · " : "").append(words[i]);
            }
            res.words = all.toString();
            try { c = ClockRead.find(ps); } catch (Throwable e) { res.trouble = e.getClass().getSimpleName(); }   // (a test never takes the player down)
        } else { res.unread++; res.trouble = d.getString("trouble", ""); }
        if (waited) { next(askedAt, c, askedT0); return; }
        // (the look it belongs to is over: its clock goes where it was seen)
        if (words != null) res.unread--;
        if (c != null) { res.list.set(which, new ClockRead.Look(askedAt, c)); res.last = c.label(); }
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
