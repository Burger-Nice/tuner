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
    private long busyAt;
    private int looks, refused, dark;
    private long grabMs, thinkMs;
    private GamePanel panel;          // up because of the break
    private LinearLayout note;
    private String noteNow = "";
    private Espn.Play why;            // the stop this break is about

    BreakMode(PlayerActivity a, View picture) { this.a = a; this.picture = picture; }

    String mode() { return mode; }
    boolean on() { return brk.on; }
    /** The stats that came by themselves: the channel keys and Options still work over them. */
    boolean mine(Overlay o) { return brk.on && o != null && o == panel; }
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
        if (busy && SystemClock.elapsedRealtime() - busyAt > 5000) { busy = false; pic = null; }   // (an answer that never came, as when the picture went away in the middle of a look)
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
        busyAt = t0;
        final Bitmap pic = this.pic;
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
        if (!a.breakLive()) { drop(); return; }   // (the game is over: what follows it is not a break)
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

    // ---------- the picture's place: whole, or 368 dp wide beside the panel (their tops in line) ----------
    private static final int X = 48, Y = 27, BW = 368, BH = 207;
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
        picture.setForeground(at <= 0 ? null : new android.graphics.drawable.ColorDrawable(Math.round(0x73 * at) << 24));   // (the ads a little darker than the stats; the looks are taken under it)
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
            lp.setMargins(Ui.dp(X), Ui.dp(Y + BH + 7), 0, 0);
            ((FrameLayout) picture.getParent()).addView(note, ((FrameLayout) picture.getParent()).indexOfChild(picture) + 1, lp);
        }
        Espn.Play now = a.breakAt().stop;
        if (now != null) why = now;   // (kept to the end of the break)
        Espn.Play stop = why;
        List<Espn.Play> plays = a.breakPlays();
        JSONObject g = a.game;
        JSONObject aw = g == null ? null : g.optJSONObject("away"), hm = g == null ? null : g.optJSONObject("home");
        boolean shown = aw != null && hm != null && !g.optBoolean("hidden");
        int[] r = shown ? BreakWatch.runBefore(plays, stop) : null;
        BreakWatch.Lead lead = shown ? BreakWatch.leadBefore(plays, stop) : null;
        String name = BreakWatch.name(stop), all = mode + name + java.util.Arrays.toString(r) + (lead == null ? "" : lead.pts.size() + " " + lead.end);
        if (all.equals(noteNow)) return;
        noteNow = all;
        note.removeAllViews();
        int[] c = shown ? tellApart(aw, hm) : null;
        // the stop's name, and under it why it is quiet and that nothing has to be done
        note.addView(high(Ui.line(a, name, name.length() > 22 ? 23 : 28, Ui.T1, Ui.outfit700)), new LinearLayout.LayoutParams(-1, Ui.dp(34)));
        LinearLayout quiet = row();
        boolean silent = "silent".equals(mode);
        quiet.addView(Ui.iconView(a, silent ? "mute" : "audioDown", Ui.T1, 19));
        TextView why = Ui.line(a, silent ? "Sound off for the ads" : "Quiet for the ads", 15, Ui.T1, Ui.inter600);
        why.setPadding(Ui.dp(7), 0, 0, 0);
        quiet.addView(why);
        quiet.addView(Ui.line(a, "  ·  Game returns by itself", 15, Ui.T2, Ui.inter500));
        LinearLayout.LayoutParams qp = new LinearLayout.LayoutParams(-1, Ui.dp(22));
        qp.topMargin = Ui.dp(4);
        note.addView(quiet, qp);
        LinearLayout back = row();
        TextView cap = Ui.kbd(a, "Back");   // (the one key to know: brighter than the others)
        cap.setTextSize(14);
        cap.setTextColor(Ui.T1);
        cap.setBackground(Ui.round(Ui.S3, 6));
        back.addView(cap, new LinearLayout.LayoutParams(-2, Ui.dp(24)));
        TextView whole = Ui.line(a, "Full picture and sound", 15, Ui.T1, Ui.inter650);
        whole.setPadding(Ui.dp(8), 0, 0, 0);
        back.addView(whole);
        LinearLayout.LayoutParams wp = new LinearLayout.LayoutParams(-1, Ui.dp(24));
        wp.topMargin = Ui.dp(7);
        note.addView(back, wp);
        // what each side scored since the stop before, then the biggest leads over the graph of the lead: two rows alike
        if (r != null && r[0] + r[1] > 0) both(r[2] == 1 ? "So far" : r[2] == 2 ? "This quarter" : "Since the last timeout", aw, r[0], hm, r[1], c, 22);
        if (lead != null) {
            String A = aw.optString("abbr"), H = hm.optString("abbr");
            LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(-1, Ui.dp(24));
            tp.topMargin = Ui.dp(5);
            note.addView(high(Ui.line(a, "Lead through the game", 16, Ui.T2, Ui.inter600)), tp);
            note.addView(new Graph(a, lead, c[0], c[1], lead.now() > 0 ? A : H, A, H), new LinearLayout.LayoutParams(-1, Ui.dp(100)));
        }
    }
    /** A row for the two teams: what it is, then each one's letters in its colour of the graph and its number. */
    private void both(String what, JSONObject aw, int x, JSONObject hm, int y, int[] c, int above) {
        LinearLayout l = row();
        l.addView(Ui.line(a, what, 16, Ui.T2, Ui.inter600), new LinearLayout.LayoutParams(0, -2, 1));
        for (int i = 0; i < 2; i++) {
            String abbr = (i == 0 ? aw : hm).optString("abbr");
            android.text.SpannableString s = new android.text.SpannableString(abbr + " " + (i == 0 ? x : y));
            s.setSpan(new android.text.style.ForegroundColorSpan(c[i]), 0, abbr.length(), 0);
            TextView t = Ui.line(a, "", 19, Ui.T1, Ui.inter700);
            t.setText(s);
            t.setGravity(Gravity.END);
            l.addView(t, new LinearLayout.LayoutParams(Ui.dp(82), -2));
        }
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, Ui.dp(27));
        lp.topMargin = Ui.dp(above);
        note.addView(l, lp);
    }
    private LinearLayout row() { LinearLayout l = new LinearLayout(a); l.setGravity(Gravity.CENTER_VERTICAL); l.setBaselineAligned(true); return l; }
    private static TextView high(TextView t) { t.setGravity(Gravity.CENTER_VERTICAL); return t; }
    /** The lead from the tip-off to now: the away team above the line, the home team below, the quarters marked. */
    private static final class Graph extends View {
        private final android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final BreakWatch.Lead l; private final int up, down;
        private final String ahead;
        private final String most, least;
        Graph(android.content.Context c, BreakWatch.Lead l, int up, int down, String who, String away, String home) { super(c); this.l = l; this.up = up; this.down = down; ahead = l.now() == 0 ? "" : who + " +" + Math.abs(l.now()); most = l.away > 0 ? away + " +" + l.away : ""; least = l.home > 0 ? home + " +" + l.home : ""; }
        /** The room kept to the right of now, for who leads and by how much. */
        private float now() { p.setTypeface(Ui.inter700); p.setTextSize(Ui.dp(15)); return ahead.isEmpty() ? Ui.dp(12) : p.measureText(ahead) + Ui.dp(16); }
        @Override protected void onDraw(android.graphics.Canvas cv) {
            float full = getWidth(), end = Math.max(1, l.end), whole = Math.max(BreakWatch.endOf(4), end), w = Math.min(full * end / whole, full - now()), h = getHeight() - Ui.dp(18), room = Ui.dp(19), one = (h - 2 * room) / (Math.max(l.away, 3) + Math.max(l.home, 3)), zero = room + one * Math.max(l.away, 3);   // (the whole game across, so it shows how much is left)
            android.graphics.Path clip = new android.graphics.Path();
            clip.addRoundRect(0, 0, full, h, Ui.dp(6), Ui.dp(6), android.graphics.Path.Direction.CW);
            cv.save();
            cv.clipPath(clip);
            p.setColor(0x10FFFFFF);
            cv.drawRect(0, 0, full, h, p);
            for (int i = 0; i < l.pts.size(); i++) {
                int d = l.pts.get(i)[1];
                float x0 = l.pts.get(i)[0] / end * w, x1 = i + 1 < l.pts.size() ? l.pts.get(i + 1)[0] / end * w : w, y = zero - d * one;
                if (d == 0) continue;
                p.setAntiAlias(false);   // (no seams between one lead and the next)
                p.setColor(d > 0 ? up : down);
                cv.drawRect(x0, Math.min(y, zero), x1, Math.max(y, zero), p);
            }
            p.setAntiAlias(true);
            float now = zero - l.now() * one, by = Math.max(Ui.dp(15), Math.min(h - Ui.dp(4), now + Ui.dp(5.5f))), until = w + now();
            boolean across = !ahead.isEmpty() && zero > by - Ui.dp(15) && zero < by + Ui.dp(4);   // (a small lead: the words beside now sit on the line)
            p.setColor(0xC0FFFFFF);
            cv.drawRect(0, zero, across ? w : full, zero + Math.max(1, Ui.dp(.5f)), p);
            if (across) cv.drawRect(until, zero, full, zero + Math.max(1, Ui.dp(.5f)), p);
            p.setColor(0x40FFFFFF);
            for (int n = 1; BreakWatch.endOf(n) < whole; n++) {   // (the quarters as marks along the foot, out of the words' way)
                float x = BreakWatch.endOf(n) / end * w, x1 = x + Math.max(1, Ui.dp(.5f));
                cv.drawRect(x, h - Ui.dp(7), x1, h, p);
            }
            cv.restore();
            p.setColor(Ui.T1);   // (now)
            cv.drawCircle(w, now, Ui.dp(4), p);
            p.setTextSize(Ui.dp(15));
            p.setTypeface(Ui.inter700);
            if (l.now() != 0) { p.setColor(l.now() > 0 ? up : down); cv.drawText(ahead, w + Ui.dp(8), by, p); }
            // each one's biggest lead, by its peak (not where now's words are: then those say it)
            for (int side = 1; side >= -1; side -= 2) {
                String says = side > 0 ? most : least;
                int peak = side > 0 ? l.away : -l.home;
                if (says.isEmpty() || peak == l.now()) continue;
                float from = 0, to = w;
                for (int i = 0; i < l.pts.size(); i++) if (l.pts.get(i)[1] == peak) { from = l.pts.get(i)[0] / end * w; to = i + 1 < l.pts.size() ? l.pts.get(i + 1)[0] / end * w : w; break; }
                float wide = p.measureText(says), x = Math.max(Ui.dp(4), Math.min(full - wide - Ui.dp(4), (from + to - wide) / 2)), y = side > 0 ? zero - peak * one - Ui.dp(4) : zero - peak * one + Ui.dp(15);
                for (int n = 1; BreakWatch.endOf(n) < whole; n++) {   // (beside a quarter's line, not over it)
                    float line = BreakWatch.endOf(n) / end * w;
                    if (line > x - Ui.dp(3) && line < x + wide + Ui.dp(3)) x = line - x > wide / 2 ? line - wide - Ui.dp(4) : line + Ui.dp(4);
                }
                if (!ahead.isEmpty() && x + wide > w - Ui.dp(6) && Math.abs(y - by) < Ui.dp(15)) x = Math.max(Ui.dp(4), w - Ui.dp(10) - wide);
                p.setColor(side > 0 ? up : down);
                cv.drawText(says, x, y, p);
            }
            p.setColor(Ui.T2); p.setTypeface(Ui.inter600);
            for (int n = 0; BreakWatch.endOf(n) < whole; n++) {   // (each under the middle of its quarter)
                String q = n < 4 ? "Q" + (n + 1) : n < 5 ? "OT" : (n - 3) + "OT";
                float x0 = BreakWatch.endOf(n) / end * w, x1 = Math.min(full, BreakWatch.endOf(n + 1) / end * w), wide = p.measureText(q);
                if (x1 - x0 > wide) cv.drawText(q, (x0 + x1 - wide) / 2, getHeight() - Ui.dp(2), p);
            }
        }
    }
    /** One colour each that can be told apart on the dark, bright enough for a thin line (as app/desktop/player.js). */
    static int[] tellApart(JSONObject aw, JSONObject hm) {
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
    static double apart(int x, int y) { int r = (x >> 16 & 255) - (y >> 16 & 255), g = (x >> 8 & 255) - (y >> 8 & 255), b = (x & 255) - (y & 255); return Math.sqrt(r * r + g * g + b * b); }
    private static int lift(int c) { int o = 0xFF; for (int s = 16; s >= 0; s -= 8) { int v = c >> s & 255; o = o << 8 | Math.min(255, Math.round(v * 1.1f + 4)); } return o; }

    void state(String what) {   // (the emulator test reads it)
        JSObject e = a.event("break-state");
        e.put("state", what); e.put("mode", mode); e.put("looks", looks); e.put("refused", refused); e.put("dark", dark); e.put("known", bar != null && bar.known());
        e.put("share", bar == null ? -1 : bar.share); e.put("small", at > 0); e.put("volume", vol);
        BreakWatch.At now = a.breakAt();
        e.put("held", held); e.put("stopped", now.stop != null); e.put("resumed", now.resumed(a.breakMoment(), a.breakSlack())); e.put("live", a.breakLive()); e.put("panel", panel != null);
        e.put("busy", busy); e.put("ready", a.breakReady()); e.put("game", !a.breakKey().isEmpty());
        e.put("grabMs", looks > 0 ? grabMs / looks : -1); e.put("thinkMs", looks > 0 ? thinkMs / looks : -1);
        TunerPlayerPlugin.emit(e);
    }
}
