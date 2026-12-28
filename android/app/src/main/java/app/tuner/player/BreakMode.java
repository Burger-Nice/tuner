package app.tuner.player;

import android.animation.TimeInterpolator;
import android.graphics.Bitmap;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.PixelCopy;
import android.view.SurfaceView;
import android.view.View;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.getcapacitor.JSObject;

import org.json.JSONObject;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Break mode on the TV (design/ui-v1/break-mode/SPEC.md): a look at the player's own picture about once a second while a live
 * game is on; BreakWatch says when the ads start and when the game is back. Meanwhile the sound is down and the picture
 * small beside the game panel. The looks stay in memory, one at a time, and are never kept or sent.
 */
final class BreakMode {
    private static final int PW = BreakWatch.W * 2, PH = BreakWatch.H * 2;
    private static final TimeInterpolator EASE = new DecelerateInterpolator(1.8f);
    private final PlayerActivity a;
    private final View picture;       // the player's view
    private final Handler main = new Handler(Looper.getMainLooper());
    private HandlerThread thread;
    private Handler work;
    private final BreakWatch.Break brk = new BreakWatch.Break();
    private final Map<String, BreakWatch.Bar> bars = new LinkedHashMap<>();   // a few channels, so zapping back doesn't start over
    private BreakWatch.Bar bar;
    private String key = "", mode = "off";
    private Bitmap pic;
    private boolean busy, said;
    private int looks, refused, dark;
    private long grabMs, thinkMs;
    private GamePanel panel;          // up because of the break
    private LinearLayout note;
    private String noteNow = "";
    private Espn.Play why;            // the stop this break is about

    BreakMode(PlayerActivity a, View picture) { this.a = a; this.picture = picture; }

    String mode() { return mode; }
    boolean on() { return brk.on; }
    void mode(String m) {
        mode = "quiet".equals(m) || "silent".equals(m) ? m : "off";
        if ("off".equals(mode)) { drop(); key = ""; bar = null; main.removeCallbacks(tick); }
        else { if (brk.on) sound(level(), 300); start(); }
    }
    void start() { main.removeCallbacks(tick); if (!"off".equals(mode)) main.post(tick); }
    void stop() { main.removeCallbacks(tick); drop(); }
    void release() { main.removeCallbacksAndMessages(null); if (thread != null) { thread.quitSafely(); thread = null; } }

    /** Another channel, or the player is left: everything back at once. */
    void drop() {
        boolean was = brk.on;
        brk.reset();
        if (was) out(true);
    }
    /** The panel closed. In a break that is him taking the game back, unless he opened another in its place (the channels,
     *  Options): then the picture is whole under it, still quiet, and the stats come back after it. */
    void panelClosed(Overlay o) {
        if (o != panel) return;
        panel = null;
        if (brk.on) main.post(() -> {
            if (!brk.on || panel != null) return;
            if (a.panelOpen()) { hideNote(); move(false, false); }
            else { brk.wave(); out(false); state("waved"); }
        });
    }
    private void hideNote() { if (note != null) note.setVisibility(View.GONE); noteNow = ""; }

    private final Runnable tick = this::tick;
    private void tick() {
        main.removeCallbacks(tick);
        if ("off".equals(mode)) return;
        main.postDelayed(tick, brk.on ? 500 : 1000);
        String k = a.breakKey();   // the channel and its game, "" when there is nothing to watch over
        if (!k.equals(key)) {
            drop();
            key = k;
            bar = k.isEmpty() ? null : bars.remove(k);
            if (!k.isEmpty()) { if (bar == null) bar = new BreakWatch.Bar(); bars.put(k, bar); if (bars.size() > 3) bars.remove(bars.keySet().iterator().next()); }
        }
        if (bar == null || busy || !a.breakReady()) return;
        look();
    }

    private void look() {
        if (!(picture instanceof androidx.media3.ui.PlayerView) || !(((androidx.media3.ui.PlayerView) picture).getVideoSurfaceView() instanceof SurfaceView)) return;
        SurfaceView v = (SurfaceView) ((androidx.media3.ui.PlayerView) picture).getVideoSurfaceView();
        if (thread == null) { thread = new HandlerThread("breaks", android.os.Process.THREAD_PRIORITY_BACKGROUND); thread.start(); work = new Handler(thread.getLooper()); }
        if (pic == null) pic = Bitmap.createBitmap(PW, PH, Bitmap.Config.ARGB_8888);
        final BreakWatch.Bar b = bar;
        final String k = key;
        final long t0 = SystemClock.elapsedRealtime();
        final boolean learn = a.breakLive() && a.breakAt().stop == null;
        busy = true;
        try {
            PixelCopy.request(v, pic, (code) -> {   // (on the worker's thread)
                long t1 = SystemClock.elapsedRealtime();
                int seen = BreakWatch.UNKNOWN;
                boolean flat = false;
                if (code == PixelCopy.SUCCESS) {
                    flat = ClockTest.flat(pic);
                    if (!flat) seen = b.look(gray(pic), learn);
                }
                final int s = seen;
                final boolean f = flat;
                final long t2 = SystemClock.elapsedRealtime();
                main.post(() -> { busy = false; looks++; grabMs += t1 - t0; thinkMs += t2 - t1; if (code != PixelCopy.SUCCESS) refused++; else if (f) dark++; seen(k, b, s); });
            }, work);
        } catch (IllegalArgumentException e) { busy = false; }   // (no surface yet, or it has just gone)
    }
    /** Brightness at the size the rules work with: each point the middle of four. */
    private static byte[] gray(Bitmap b) {
        int[] px = new int[PW * PH];
        b.getPixels(px, 0, PW, 0, 0, PW, PH);
        byte[] g = new byte[BreakWatch.W * BreakWatch.H];
        for (int y = 0, k = 0; y < PH; y += 2) for (int x = 0, i = y * PW; x < PW; x += 2, i += 2, k++)
            g[k] = (byte) (light(px[i]) + light(px[i + 1]) + light(px[i + PW]) + light(px[i + PW + 1]) >> 10);
        return g;
    }
    private static int light(int p) { return (p >> 16 & 255) * 77 + (p >> 8 & 255) * 150 + (p & 255) * 29; }

    private void seen(String k, BreakWatch.Bar b, int seen) {
        if (!k.equals(key) || "off".equals(mode) || !a.breakReady()) return;   // (zapped, paused or turned off meanwhile)
        if (!said && looks == 30 && refused + dark >= 28) { said = true; a.showText("Break mode can't work here: this TV keeps the channel's picture to itself", 6000); state("blind"); }
        if (!b.known()) return;
        BreakWatch.At at = a.breakAt();
        int r = brk.step(SystemClock.elapsedRealtime(), seen, at.stop != null, a.breakSynced(), at.resumed(a.breakMoment(), a.breakSlack()));
        if (r == BreakWatch.Break.IN) in();
        else if (r == BreakWatch.Break.OUT) { out(false); state("out"); }
        else if (r == BreakWatch.Break.LOST) { b.reset(); out(false); state("lost"); }
        else if (brk.on) { shrink(); if (panel != null) write(); if (vol == volTo) a.volume(vol); }   // (ESPN's word can come later than the break; a panel he had open can close; a reconnect can be a new player)
    }

    private float level() { return "silent".equals(mode) ? 0 : 0.1f; }
    private void in() {
        why = null;
        sound(level(), 700);
        shrink();
        state("in");
    }
    /** The picture beside the game panel, unless he has a panel of his own open. */
    private void shrink() {
        if (panel != null || a.panelOpen()) return;
        panel = new GamePanel(a, 0);
        a.show(panel);
        move(true, false);
        write();
        note.setVisibility(View.VISIBLE);
    }
    private void out(boolean now) {
        sound(1, now ? 0 : 300);
        hideNote();
        GamePanel p = panel;
        panel = null;
        if (p != null && a.isOpen(p)) a.closeOverlay();
        move(false, now);
    }

    // ---------- the picture's place: whole, or 500 dp wide beside the panel (their tops in line) ----------
    private static final int X = 48, Y = 27, BW = 500, BH = 281;
    private float at;   // 0 whole, 1 small
    private long movedAt;
    private float from, to;
    private final Runnable moving = this::moving;
    private void move(boolean small, boolean now) {
        main.removeCallbacks(moving);
        from = at; to = small ? 1 : 0;
        movedAt = now ? 0 : SystemClock.uptimeMillis();
        moving();
    }
    private void moving() {   // (its own clock, not an Animator: those jump to the end where the TV's animations are switched off)
        float x = Math.min(1, (SystemClock.uptimeMillis() - movedAt) / 380f);
        at = from + (to - from) * EASE.getInterpolation(x);
        View root = (View) picture.getParent();
        int w = root == null ? 0 : root.getWidth(), h = root == null ? 0 : root.getHeight();
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) picture.getLayoutParams();
        if (at <= 0 || w == 0) { lp.width = -1; lp.height = -1; lp.setMargins(0, 0, 0, 0); }
        else {
            lp.width = Math.round(w + (Ui.dp(BW) - w) * at);
            lp.height = Math.round(h + (Ui.dp(BH) - h) * at);
            lp.gravity = Gravity.TOP | Gravity.LEFT;
            lp.setMargins(Math.round(Ui.dp(X) * at), Math.round(Ui.dp(Y) * at), 0, 0);
        }
        picture.setLayoutParams(lp);
        if (x < 1) picture.postOnAnimation(moving);
    }

    // ---------- the sound ----------
    private float vol = 1, volTo = 1;
    private void sound(float level, int ms) {
        main.removeCallbacks(fading);
        volTo = level;
        volStep = ms <= 0 ? 1 : 40f / ms;
        fading();
    }
    private float volStep = 1;
    private final Runnable fading = this::fading;
    private void fading() {
        vol = volTo > vol ? Math.min(volTo, vol + volStep) : Math.max(volTo, vol - volStep);
        a.volume(vol);
        if (vol != volTo) main.postDelayed(fading, 40);
    }

    // ---------- under the picture: why it's quiet, the run since the last stop, and the way back ----------
    private void write() {
        if (note == null) {
            note = new LinearLayout(a);
            note.setOrientation(LinearLayout.VERTICAL);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(Ui.dp(BW), -2, Gravity.TOP | Gravity.LEFT);
            lp.setMargins(Ui.dp(X), Ui.dp(Y + BH + 14), 0, 0);
            ((FrameLayout) picture.getParent()).addView(note, ((FrameLayout) picture.getParent()).indexOfChild(picture) + 1, lp);
        }
        Espn.Play now = a.breakAt().stop;
        if (now != null) why = now;   // (kept to the end of the break)
        Espn.Play stop = why;
        List<Espn.Play> plays = a.breakPlays();
        JSONObject g = a.game;
        JSONObject aw = g == null ? null : g.optJSONObject("away"), hm = g == null ? null : g.optJSONObject("home");
        String run = aw == null || hm == null || g.optBoolean("hidden") ? "" : BreakWatch.runText(BreakWatch.runBefore(plays, stop), aw.optString("name"), hm.optString("name"));
        String who = run.isEmpty() ? "" : String.join("    ", BreakWatch.scorersBefore(plays, stop));
        String name = BreakWatch.name(stop), at = name.endsWith("imeout") ? stop.label() : "", quiet = ("silent".equals(mode) ? "The ads are silent" : "The ads are playing softly") + ". The game comes back by itself.";
        String all = name + at + run + who + quiet;
        if (all.equals(noteNow)) return;
        noteNow = all;
        note.removeAllViews();
        LinearLayout top = new LinearLayout(a);
        top.addView(Ui.text(a, name, 26, Ui.T1, Ui.outfit700));
        TextView c = Ui.text(a, at, 16, Ui.T2, Ui.inter600);
        c.setPadding(Ui.dp(10), 0, 0, 0);
        top.addView(c);
        note.addView(top);
        if (!run.isEmpty()) { TextView t = Ui.line(a, run, 21, Ui.T1, Ui.outfit700); t.setPadding(0, Ui.dp(8), 0, 0); note.addView(t); }
        if (!who.isEmpty()) { TextView w = Ui.line(a, who, 16, Ui.T2, Ui.inter600); Ui.tabular(w); w.setPadding(0, Ui.dp(4), 0, 0); note.addView(w); }
        TextView q = Ui.text(a, quiet, 16, Ui.T2, Ui.inter500);
        q.setPadding(0, Ui.dp(10), 0, 0);
        note.addView(q);
    }

    void state(String what) {   // (the emulator test reads it)
        JSObject e = a.event("break-state");
        e.put("state", what); e.put("looks", looks); e.put("refused", refused); e.put("dark", dark); e.put("known", bar != null && bar.known());
        e.put("share", bar == null ? -1 : bar.share); e.put("small", at > 0); e.put("volume", vol);
        e.put("grabMs", looks > 0 ? grabMs / looks : -1); e.put("thinkMs", looks > 0 ? thinkMs / looks : -1);
        TunerPlayerPlugin.emit(e);
    }
}
