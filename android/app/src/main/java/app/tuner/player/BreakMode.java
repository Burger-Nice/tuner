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

import org.json.JSONArray;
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
        held = false;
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
            else { brk.wave(); held = true; out(false); a.showText("Full picture and sound until the next break", 3500); state("waved"); }
        });
    }
    private boolean held;             // he took the game back, and the ads are still on
    /** ▶ in a break he took the game back from: the ads quiet once more. False when there is nothing to quiet. */
    boolean again() {
        if (!held || !brk.again(SystemClock.elapsedRealtime())) return false;
        held = false;
        sound(level(), 700);
        shrink();
        state("again");
        return true;
    }
    /** The clock when play stopped, or the one the panel has. */
    String clock(String now) { return why != null && BreakWatch.name(why).endsWith("imeout") ? why.label() : now; }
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
        if (seen == BreakWatch.THERE) held = false;
        if (r == BreakWatch.Break.IN) in();
        else if (r == BreakWatch.Break.OUT) { out(false); a.showText("The game is back", 2200); state("out"); }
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
        Espn.Play now = a.breakAt().stop;
        if (now != null) why = now;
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
        String name = BreakWatch.name(stop) + ("silent".equals(mode) ? " · ads silent" : " · ads quiet");
        JSONArray stats = g == null || g.optBoolean("hidden") ? null : g.optJSONArray("teamStats");
        String all = name + run + who + stats;
        if (all.equals(noteNow)) return;
        noteNow = all;
        note.removeAllViews();
        if (run.isEmpty()) note.addView(Ui.line(a, name, 26, Ui.T1, Ui.outfit700));
        else {
            note.addView(Ui.line(a, name, 16, Ui.T2, Ui.outfit700));
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("^(.*?\\d–\\d+) (.*)$").matcher(run);
            LinearLayout top = new LinearLayout(a);
            top.setPadding(0, Ui.dp(2), 0, 0);
            boolean two = m.matches();
            top.addView(Ui.line(a, two ? m.group(1) : run, 32, Ui.T1, Ui.outfit700));
            TextView c = Ui.line(a, two ? m.group(2) : "", 17, Ui.T2, Ui.inter600);
            c.setPadding(Ui.dp(10), 0, 0, 0);
            top.addView(c);
            note.addView(top);
        }
        if (!who.isEmpty()) { TextView w = Ui.line(a, who, 17, Ui.T1, Ui.inter600); Ui.tabular(w); w.setPadding(0, Ui.dp(4), 0, 0); note.addView(w); }
        if (stats != null && aw != null && hm != null) compare(stats, aw, hm);
    }
    /** The teams side by side: counts as pips, shooting as a bar to 100, growing from the middle in the teams' colours. */
    private static final String[][] LINES = { { "timeoutsLeft", "7", "Timeouts left" }, { "teamFouls", "5", "Team fouls" }, { "fieldGoalPct", "100", "Field goal %" } };
    private void compare(JSONArray stats, JSONObject aw, JSONObject hm) {
        int[] c = tellApart(aw, hm);
        boolean first = true;
        for (String[] l : LINES) for (int i = 0; i < stats.length(); i++) {
            JSONObject x = stats.optJSONObject(i);
            if (x == null || !l[0].equals(x.optString("key"))) continue;
            LinearLayout r = new LinearLayout(a);
            r.setGravity(Gravity.CENTER_VERTICAL);
            int full = Integer.parseInt(l[1]);
            r.addView(side(first ? aw.optString("abbr") : "", x.optString("away"), false));
            r.addView(new Meter(a, x.optString("away"), full, c[0], true), new LinearLayout.LayoutParams(0, Ui.dp(6), 1));
            TextView n = Ui.line(a, l[2], 15, Ui.T2, Ui.inter600);
            n.setGravity(Gravity.CENTER);
            r.addView(n, new LinearLayout.LayoutParams(Ui.dp(118), -2));
            r.addView(new Meter(a, x.optString("home"), full, c[1], false), new LinearLayout.LayoutParams(0, Ui.dp(6), 1));
            r.addView(side(first ? hm.optString("abbr") : "", x.optString("home"), true));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, Ui.dp(26));
            if (first) lp.topMargin = Ui.dp(8);
            note.addView(r, lp);
            first = false;
        }
    }
    private View side(String abbr, String v, boolean right) {
        LinearLayout l = new LinearLayout(a);
        l.setGravity(Gravity.CENTER_VERTICAL);
        TextView t = Ui.text(a, abbr, 14, Ui.T2, Ui.inter700), n = Ui.text(a, v, 18, Ui.T1, Ui.inter700);
        Ui.tabular(n);
        n.setGravity(Gravity.CENTER);
        t.setGravity(right ? Gravity.END : Gravity.START);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(Ui.dp(42), -2), np = new LinearLayout.LayoutParams(Ui.dp(36), -2);
        l.addView(right ? n : t, right ? np : tp);
        l.addView(right ? t : n, right ? tp : np);
        return l;
    }
    private static final class Meter extends View {
        private final android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final int full, color; private final boolean left; private float v;
        Meter(android.content.Context c, String v, int full, int color, boolean left) {
            super(c);
            try { this.v = Math.max(0, Math.min(full, Float.parseFloat(v))); } catch (NumberFormatException e) { this.v = 0; }
            this.full = full; this.color = color; this.left = left;
        }
        @Override protected void onDraw(android.graphics.Canvas cv) {
            float w = getWidth(), h = getHeight(), r = h / 2;
            if (full > 10) {
                p.setColor(Ui.S3); cv.drawRoundRect(0, 0, w, h, r, r, p);
                p.setColor(color); float x = w * v / full; cv.drawRoundRect(left ? w - x : 0, 0, left ? w : x, h, r, r, p);
                return;
            }
            float gap = Ui.dp(3), one = (w - gap * (full - 1)) / full;
            for (int i = 0; i < full; i++) { float x = i * (one + gap); if (left) x = w - x - one; p.setColor(i < v ? color : Ui.S3); cv.drawRoundRect(x, 0, x + one, h, r, r, p); }
        }
    }
    /** One colour each that can be told apart on the dark, bright enough for a thin line (as app/desktop/player.js). */
    private static int[] tellApart(JSONObject aw, JSONObject hm) {
        int[] best = null;
        double far = -1;
        for (String i : new String[] { "p", "a" }) for (String j : new String[] { "p", "a" }) {
            int x = Ui.parse(aw.optString(i), 0xFF918BA7), y = Ui.parse(hm.optString(j), 0xFF918BA7);
            if (apart(x, 0xFF1C1926) < 95 || apart(y, 0xFF1C1926) < 95) continue;
            double f = Math.min(160, apart(x, y));
            if (f > far) { far = f; best = new int[] { x, y }; }
        }
        if (best == null) best = new int[] { 0xFF918BA7, Ui.T1 };
        for (int k = 0; k < 2; k++) while (apart(best[k], 0xFF1C1926) < 190) best[k] = lift(best[k]);
        return best;
    }
    private static double apart(int x, int y) { int r = (x >> 16 & 255) - (y >> 16 & 255), g = (x >> 8 & 255) - (y >> 8 & 255), b = (x & 255) - (y & 255); return Math.sqrt(r * r + g * g + b * b); }
    private static int lift(int c) { int o = 0xFF; for (int s = 16; s >= 0; s -= 8) { int v = c >> s & 255; o = o << 8 | Math.min(255, Math.round(v * 1.1f + 4)); } return o; }

    void state(String what) {   // (the emulator test reads it)
        JSObject e = a.event("break-state");
        e.put("state", what); e.put("looks", looks); e.put("refused", refused); e.put("dark", dark); e.put("known", bar != null && bar.known());
        e.put("share", bar == null ? -1 : bar.share); e.put("small", at > 0); e.put("volume", vol);
        e.put("grabMs", looks > 0 ? grabMs / looks : -1); e.put("thinkMs", looks > 0 ? thinkMs / looks : -1);
        TunerPlayerPlugin.emit(e);
    }
}
