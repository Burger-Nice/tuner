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
    /** He starts the game from its tip-off instead: the break is over without a word. */
    void left() { if (!brk.on) return; brk.wave(); held = false; out(false); state("left"); }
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
    /** The clock when play stopped, or the one the panel has ("Live": with the score hidden, overtime isn't told). */
    String clock(String now) { return !"Live".equals(now) && why != null && BreakWatch.name(why).endsWith("imeout") ? why.label() : now; }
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
        if (at > 0 && root instanceof FrameLayout) light((FrameLayout) root);
        if (room != null) { room.setVisibility(at <= 0 ? View.GONE : View.VISIBLE); room.setAlpha(at); }
        picture.setForeground(at <= 0 ? null : new Over(at));   // (the looks are taken under it)
        if (x < 1) picture.postOnAnimation(moving);
    }

    // ---------- the room behind it all: dark, with each team's colour behind its score ----------
    private View room;
    private String roomOf = "";
    private void light(FrameLayout root) {
        JSONObject g = a.game, aw = g == null ? null : g.optJSONObject("away"), hm = g == null ? null : g.optJSONObject("home");
        if (room == null) { room = new View(a); root.addView(room, root.indexOfChild(picture), new FrameLayout.LayoutParams(-1, -1)); }
        String of = aw == null || hm == null ? "none" : aw.optString("abbr") + hm.optString("abbr");
        if (of.equals(roomOf)) return;
        roomOf = of;
        int[] c = "none".equals(of) ? new int[] { 0, 0 } : new int[] { glow(tellApart(aw, hm)[0]), glow(tellApart(aw, hm)[1]) };
        lights = c;
        room.setBackground(new android.graphics.drawable.ShapeDrawable(new android.graphics.drawable.shapes.RectShape()) {
            @Override public void draw(android.graphics.Canvas cv) {
                android.graphics.Path all = new android.graphics.Path();
                all.addRect(0, 0, cv.getWidth(), cv.getHeight(), android.graphics.Path.Direction.CW);
                wall(cv, all);
            }
        });
    }
    private int[] lights = { 0, 0 };
    private final android.graphics.Paint wallPaint = new android.graphics.Paint(android.graphics.Paint.DITHER_FLAG | android.graphics.Paint.ANTI_ALIAS_FLAG);
    private void wall(android.graphics.Canvas cv, android.graphics.Path where) {
        wallPaint.setShader(null);
        wallPaint.setColor(0xFF0C0A12);
        cv.drawPath(where, wallPaint);
        for (int i = 0; i < 2; i++) {
            if (lights[i] == 0) continue;
            android.graphics.RadialGradient g = new android.graphics.RadialGradient(0, 0, Ui.dp(270), new int[] { lights[i], lights[i] & 0xFFFFFF }, new float[] { 0, .8f }, android.graphics.Shader.TileMode.CLAMP);
            android.graphics.Matrix m = new android.graphics.Matrix();
            m.setScale(1, .85f);
            m.postTranslate(Ui.dp(i == 0 ? 520 : 874), Ui.dp(66));
            g.setLocalMatrix(m);
            wallPaint.setShader(g);
            cv.drawPath(where, wallPaint);
        }
    }
    /** Over the small picture: the ads a little darker than the stats, and its corners round (the wall drawn over them: a video's own can't be cut). */
    private final class Over extends android.graphics.drawable.ShapeDrawable {
        private final float at;
        Over(float at) { super(new android.graphics.drawable.shapes.RectShape()); this.at = at; }
        @Override public void draw(android.graphics.Canvas cv) {
            float w = getBounds().width(), h = getBounds().height(), x = Ui.dp(X) * at, y = Ui.dp(Y) * at, r = Ui.dp(12) * at;
            cv.drawColor(Math.round(0x8C * at) << 24);
            android.graphics.Path p = new android.graphics.Path();
            p.setFillType(android.graphics.Path.FillType.EVEN_ODD);
            p.addRect(x, y, x + w, y + h, android.graphics.Path.Direction.CW);
            p.addRoundRect(x, y, x + w, y + h, r, r, android.graphics.Path.Direction.CW);
            cv.save();
            cv.translate(-x, -y);
            wall(cv, p);
            cv.restore();
        }
    }
    /** A team's colour as light on the wall: a bright one much fainter than a dark one. */
    private static int glow(int c) { double l = BreakView.light(c); return (int) (255 * (l > .3 ? .17 : l > .12 ? .4 : .55)) << 24 | c & 0xFFFFFF; }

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
            lp.setMargins(Ui.dp(X), Ui.dp(Y + BH + 9), 0, 0);
            ((FrameLayout) picture.getParent()).addView(note, ((FrameLayout) picture.getParent()).indexOfChild(picture) + 1, lp);
        }
        Espn.Play now = a.breakAt().stop;
        if (now != null) why = now;   // (kept to the end of the break)
        Espn.Play stop = why;
        List<Espn.Play> plays = a.breakPlays();
        JSONObject g = a.game;
        JSONObject aw = g == null ? null : g.optJSONObject("away"), hm = g == null ? null : g.optJSONObject("home");
        boolean shown = aw != null && hm != null && !g.optBoolean("hidden");
        BreakWatch.Lead lead = shown ? BreakWatch.leadBefore(plays, stop) : null;
        String name = BreakWatch.name(stop);
        if (g != null && g.optBoolean("hidden") && stop != null && stop.period >= 4 && name.startsWith("End of")) name = "Break";   // (it only goes on after that when it is tied)
        String all = mode + shown + name + (lead == null ? "" : lead.pts.size() + " " + lead.end);
        if (all.equals(noteNow)) return;
        noteNow = all;
        note.removeAllViews();
        int[] c = shown ? tellApart(aw, hm) : null;
        // the stop's name and the way back, and under them what happened to the sound and that nothing has to be done
        LinearLayout head = new LinearLayout(a);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = Ui.line(a, name, 24, Ui.T1, Ui.outfit700);
        BreakView.fit(title, 24, 16, BW - 144);
        head.addView(high(title), new LinearLayout.LayoutParams(0, -1, 1));
        TextView cap = Ui.kbd(a, "Back");
        cap.setTextColor(Ui.T1);
        cap.setBackground(Ui.round(Ui.S3, 6));
        head.addView(cap, new LinearLayout.LayoutParams(-2, Ui.dp(24)));
        TextView whole = Ui.line(a, "Full screen", 15, Ui.T2, Ui.inter500);
        whole.setPadding(Ui.dp(8), 0, 0, 0);
        head.addView(whole);
        note.addView(head, new LinearLayout.LayoutParams(-1, Ui.dp(28)));
        LinearLayout quiet = new LinearLayout(a);
        quiet.setGravity(Gravity.CENTER_VERTICAL);
        boolean silent = "silent".equals(mode);
        android.widget.ImageView ic = new android.widget.ImageView(a);
        ic.setImageDrawable(Ui.icon(silent ? "mute" : "audioDown", Ui.T2, 20));
        quiet.addView(ic, new LinearLayout.LayoutParams(Ui.dp(20), Ui.dp(20)));
        String says = "Sound " + (silent ? "off" : "lowered") + ". The game returns by itself.";
        TextView down = Ui.line(a, says, 16, Ui.T2, Ui.inter500);
        down.setPadding(Ui.dp(8), 0, 0, 0);
        quiet.addView(down);
        note.addView(quiet, under(24, 3));
        if (lead != null) {
            String A = aw.optString("name", aw.optString("abbr")), H = hm.optString("name", hm.optString("abbr"));
            BreakWatch.Late l = BreakWatch.lately(plays, stop, 180);
            TextView over = Ui.line(a, l.run >= 7 ? (l.runAway ? A : H) + " on a " + l.run + "–0 run" : "Lead through the game", 17, Ui.T1, Ui.outfit700);   // (a run is the graph's own news)
            BreakView.fit(over, 17, 14, BW);
            note.addView(high(over), under(26, 16));
            note.addView(new Graph(a, lead, c, new String[] { A, H }), under(167, 6));
        }
    }
    /** " · 9 in last 3 min", when this player is the one who has just been scoring; else nothing. */
    String hot(String who) {
        if (why == null) return "";   // (no stop to count from: the newest plays can be ahead of the picture)
        BreakWatch.Late l = BreakWatch.lately(a.breakPlays(), why, 180);
        return l.most >= 6 && who.equals(l.who) ? " · " + l.most + " in last 3 min" : "";
    }
    private static LinearLayout.LayoutParams under(int tall, int gap) { LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, Ui.dp(tall)); lp.topMargin = Ui.dp(gap); return lp; }
    private static TextView high(TextView t) { t.setGravity(Gravity.CENTER_VERTICAL); return t; }
    /** The lead from the tip-off to now, the whole game across: the away team above the line, the home team below. */
    private static final class Graph extends View {
        private final android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final BreakWatch.Lead l; private final int[] own; private final String[] who;   // (away, home)
        Graph(android.content.Context c, BreakWatch.Lead l, int[] own, String[] who) { super(c); this.l = l; this.own = own; this.who = who; }
        private float x(float t, float w) { return t / Math.max(1, l.end) * w; }
        @Override protected void onDraw(android.graphics.Canvas cv) {
            int lead = l.now();
            float full = getWidth(), whole = Math.max(BreakWatch.endOf(4), l.end), left = full - full * l.end / whole;
            p.setTextSize(Ui.dp(16)); p.setTypeface(Ui.inter700);
            String now = lead == 0 ? "Tied" : "Up " + Math.abs(lead);
            p.setTypeface(Ui.barlow); p.setTextSize(Ui.dp(30));
            float big = p.measureText(now);
            p.setTypeface(Ui.inter700); p.setTextSize(Ui.dp(16));
            float w = Math.min(full - left, full - big - Ui.dp(14)), foot = getHeight() - Ui.dp(28), top = Ui.dp(21), thin = Math.max(1, Ui.dp(1));
            float below = l.home > 0 ? Ui.dp(19) : 0, one = (foot - below - top) / (Math.max(l.away, 3) + Math.max(l.home, 3)), zero = top + one * Math.max(l.away, 3);
            p.setColor(0x20FFFFFF);
            for (int n = 1; BreakWatch.endOf(n) < whole; n++) {   // (between the quarters; not through the lead's own words)
                float x = x(BreakWatch.endOf(n), w);
                if (x < full) cv.drawRect(x, x > w && x < w + big + Ui.dp(18) ? Math.max(top, Math.min(foot, zero - lead * one + Ui.dp(18))) : top, x + thin, getHeight() - Ui.dp(5), p);
            }
            p.setAntiAlias(false);   // (no seams between one lead and the next)
            for (int i = 0; i < l.pts.size(); i++) {   // (every basket: the scoring beside it shows the same leads)
                int d = l.pts.get(i)[1];
                if (d == 0) continue;
                float x0 = x(l.pts.get(i)[0], w), x1 = i + 1 < l.pts.size() ? x(l.pts.get(i + 1)[0], w) : w, y = zero - d * one;
                if (i == l.pts.size() - 1) x0 = Math.max(0, Math.min(x0, w - Ui.dp(4)));   // (the last basket can be seconds old: still seen)
                p.setColor(own[d > 0 ? 0 : 1]);
                cv.drawRect(x0, Math.min(y, zero), x1, Math.max(y, zero), p);
            }
            p.setAntiAlias(true);
            p.setColor(0x80FFFFFF);
            cv.drawRect(0, zero, w, zero + thin, p);
            p.setColor(0x40FFFFFF);
            for (float x = w + Ui.dp(8); x < full; x += Ui.dp(8)) cv.drawRect(x, zero, Math.min(full, x + Ui.dp(4)), zero + thin, p);   // (still to play)
            float at = zero - lead * one, by = Math.max(Ui.dp(26), Math.min(foot - Ui.dp(3), at + Ui.dp(10.5f)));
            p.setColor(0xFF0F0D15);
            cv.drawCircle(w, at, Ui.dp(6), p);
            p.setColor(Ui.T1);
            cv.drawCircle(w, at, Ui.dp(5), p);
            p.setTypeface(Ui.barlow); p.setTextSize(Ui.dp(30));
            say(cv, now, w + Ui.dp(12), by, lead == 0 ? Ui.T1 : own[lead > 0 ? 0 : 1]);
            p.setTypeface(Ui.inter700); p.setTextSize(Ui.dp(16));
            for (int s = 0; s < 2; s++) {   // (each one's biggest lead, by its peak)
                int peak = s == 0 ? l.away : -l.home;
                if (peak == 0 || peak == lead) continue;
                float from = 0, to = w;
                for (int k = 0; k < l.pts.size(); k++) if (l.pts.get(k)[1] == peak) { from = x(l.pts.get(k)[0], w); to = k + 1 < l.pts.size() ? x(l.pts.get(k + 1)[0], w) : w; break; }
                String says = who[s] + " up " + Math.abs(peak);
                float wide = p.measureText(says), x = Math.max(Ui.dp(1), Math.min(full - wide - Ui.dp(1), (from + to - wide) / 2)), y = s == 0 ? zero - peak * one - Ui.dp(7) : zero - peak * one + Ui.dp(16);
                if (x + wide > w && y > by - Ui.dp(40) && y < by + Ui.dp(17)) x = Math.max(Ui.dp(1), w - Ui.dp(8) - wide);   // (beside now's words, not on them)
                say(cv, says, x, y, own[s]);
            }
            p.setColor(Ui.T3); p.setTypeface(Ui.inter600);
            for (int n = 0; BreakWatch.endOf(n) < whole; n++) {   // (each under the middle of its quarter)
                String q = n < 4 ? "Q" + (n + 1) : n < 5 ? "OT" : (n - 3) + "OT";
                float x0 = x(BreakWatch.endOf(n), w), x1 = Math.min(full, x(BreakWatch.endOf(n + 1), w)), wide = p.measureText(q);
                if (x1 - x0 > wide) cv.drawText(q, (x0 + x1 - wide) / 2, getHeight() - Ui.dp(4), p);
            }
        }
        /** Words with dark around them, so a line or a bar behind never runs through a letter. */
        private void say(android.graphics.Canvas cv, String s, float x, float y, int color) {
            p.setStyle(android.graphics.Paint.Style.STROKE); p.setStrokeWidth(Ui.dp(5)); p.setStrokeJoin(android.graphics.Paint.Join.ROUND); p.setColor(0xFF0F0D15);
            cv.drawText(s, x, y, p);
            p.setStyle(android.graphics.Paint.Style.FILL); p.setColor(color);
            cv.drawText(s, x, y, p);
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
