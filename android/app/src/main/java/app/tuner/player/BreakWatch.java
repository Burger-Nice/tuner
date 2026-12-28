package app.tuner.player;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Break mode's rules (design/ui-v1/break-mode/SPEC.md), with nothing of Android in them (BreakWatchTest): is the
 * broadcaster's score bar on the picture, does ESPN say the game has stopped, and so is this a break. Windows has the same
 * in app/tv/js/breakwatch.js: a change here goes there too.
 */
final class BreakWatch {
    static final int W = 320, H = 180;             // a look: the picture's brightness at this size
    private static final int EDGE = 36;            // a difference across a point that makes it an edge
    private static final int STABLE = 30, CAP = 60; // looks it takes to trust an edge, and the most one is trusted
    private static final int CELL = 8, CW = W / CELL, CH = (H + CELL - 1) / CELL;
    private static final int MIN_PX = 110, MIN_W = 5, MAX_H = 9;   // the bar: enough edges, 40 px wide or more, 72 high or less
    static final double ON = 0.55, OFF = 0.3;
    static final int UNKNOWN = -1, GONE = 0, THERE = 1;

    /**
     * Finds the score bar without knowing any broadcaster's: it is the one wide thing whose edges stay put while everything
     * around them moves. Learned while the game is played; then each look says how much of it is there.
     */
    static final class Bar {
        private final byte[] dir = new byte[W * H], trust = new byte[W * H], now = new byte[W * H];
        private byte[] last;
        private int[] mask;
        private int n;
        volatile double share = -1;

        void reset() { Arrays.fill(dir, (byte) 0); Arrays.fill(trust, (byte) 0); last = null; mask = null; n = 0; share = -1; }
        boolean known() { return mask != null; }
        int points() { return mask == null ? 0 : mask.length; }

        /** The way each point's edge runs: 0 none, 1 to 4 (brighter right, left, below, above). */
        private static void edges(byte[] g, byte[] out) {
            Arrays.fill(out, (byte) 0);
            for (int y = 2; y < H - 2; y++) for (int x = 2, i = y * W + 2; x < W - 2; x++, i++) {
                int dx = (g[i + 1] & 255) - (g[i - 1] & 255), dy = (g[i + W] & 255) - (g[i - W] & 255), ax = Math.abs(dx), ay = Math.abs(dy);
                if (ax + ay >= EDGE) out[i] = (byte) (ax >= ay ? (dx > 0 ? 1 : 2) : dy > 0 ? 3 : 4);
            }
        }

        /** A look: THERE, GONE, or UNKNOWN when it can't say. learn: the game is on, as far as anyone knows. g is kept. */
        int look(byte[] g, boolean learn) {
            byte[] e = now;
            edges(g, e);
            double s = -1;
            if (mask != null) { int hit = 0; for (int i : mask) if (e[i] == dir[i]) hit++; s = (double) hit / mask.length; }
            share = s;
            // (learned only from a picture that moves: a still one is all edges that stay. Once known, only while it's there,
            // or a long break would wear it away)
            if (learn && (s < 0 || s >= ON) && moved(g)) {
                for (int i = 0; i < e.length; i++) {
                    if (e[i] != 0 && e[i] == dir[i]) { if (trust[i] < CAP) trust[i]++; }
                    else if (trust[i] > 1) trust[i] -= 2;
                    else { trust[i] = (byte) (e[i] != 0 ? 1 : 0); dir[i] = e[i]; }
                }
                if (++n % 5 == 0 && (mask == null || n % 60 == 0)) { int[] f = find(); if (f != null) mask = f; }
            }
            return s < 0 ? UNKNOWN : s >= ON ? THERE : s <= OFF ? GONE : UNKNOWN;
        }
        private boolean moved(byte[] g) {
            byte[] l = last;
            int k = 0, all = 0;
            if (l != null) for (int i = 0; i < g.length; i += 7) { all++; if (Math.abs((g[i] & 255) - (l[i] & 255)) > 12) k++; }
            if (l != null && k < all * 0.08) return false;
            last = g;
            return l != null;
        }
        /** The trusted edges, grouped where they touch; the biggest group with a score bar's shape. */
        private int[] find() {
            int[] cells = new int[CW * CH], group = new int[CW * CH], todo = new int[CW * CH];
            Arrays.fill(group, -1);
            for (int i = 0; i < trust.length; i++) if (trust[i] >= STABLE) cells[i / W / CELL * CW + i % W / CELL]++;
            int best = -1, most = 0, id = 0;
            for (int c = 0; c < cells.length; c++) {
                if (cells[c] < 3 || group[c] >= 0) continue;
                int px = 0, x0 = CW, x1 = 0, y0 = CH, y1 = 0, left = 0;
                todo[left++] = c;
                group[c] = id;
                while (left > 0) {
                    int k = todo[--left], x = k % CW, y = k / CW;
                    px += cells[k]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
                    for (int v = Math.max(0, y - 1); v <= Math.min(CH - 1, y + 1); v++) for (int u = Math.max(0, x - 1); u <= Math.min(CW - 1, x + 1); u++) {
                        int q = v * CW + u;
                        if (cells[q] >= 3 && group[q] < 0) { group[q] = id; todo[left++] = q; }
                    }
                }
                if (px >= MIN_PX && x1 - x0 + 1 >= MIN_W && y1 - y0 + 1 <= MAX_H && px > most) { most = px; best = id; }
                id++;
            }
            if (best < 0) return null;
            int[] out = new int[most];
            int k = 0;
            for (int i = 0; i < trust.length; i++) if (trust[i] >= STABLE && group[i / W / CELL * CW + i % W / CELL] == best) out[k++] = i;
            return out;
        }
    }

    // ---------- ESPN's side ----------
    private static final Pattern STOP = Pattern.compile("timeout|^end of|end of the .*(quarter|half|overtime|period)", Pattern.CASE_INSENSITIVE);
    private static final Pattern NOTHING = Pattern.compile("enters the game|challenge|review|delay of game|ejected", Pattern.CASE_INSENSITIVE);   // (typed in while the clock stands)
    private static boolean isStop(Espn.Play p) { return STOP.matcher(p.text).find() && !NOTHING.matcher(p.text).find() && !ended(p); }
    /** The final buzzer: no play comes after it. */
    private static boolean ended(Espn.Play p) { return p.period >= 4 && p.text.regionMatches(true, 0, "end", 0, 3) && !p.away.isEmpty() && !p.away.equals(p.home); }

    static final long SYNCED = 15000, GUESS = 75000;   // how unsure the moment on the picture is

    /** stop: the one that covers the moment on the picture (null: none); next: the first play after the last stop. */
    static final class At {
        Espn.Play stop, next;
        /** ESPN has had the game going again for 45 s longer than any doubt about the moment on the picture. */
        boolean resumed(long at, long slack) { return stop == null && next != null && next.at < at - slack - 45000; }
    }
    /** Has the game stopped at that moment? Both ends are generous: the score bar has the other say. */
    static At stopAt(List<Espn.Play> plays, long at, long slack) {
        At r = new At();
        for (Espn.Play p : plays) {
            if (p.at <= 0) continue;
            if (isStop(p)) { if (p.at <= at + slack && (r.stop == null || p.at >= r.stop.at)) { r.stop = p; r.next = null; } }
            else if (r.stop != null && r.next == null && p.at > r.stop.at + 5000 && !NOTHING.matcher(p.text).find()) r.next = p;
        }
        if (r.stop != null && r.next != null && r.next.at < at - slack) r.stop = null;
        return r;
    }
    /** The points each side scored between the stop before and this one: { away, home, from: 0 a timeout, 1 the tip-off, 2 the end of a period }, or null. */
    static int[] runBefore(List<Espn.Play> plays, Espn.Play stop) {
        if (stop == null) return null;
        Espn.Play from = null, last = null;
        int was = 0;
        for (Espn.Play p : plays) {
            if (p == stop) break;
            if (isStop(p) && last != null) { from = last; was = p.text.toLowerCase(java.util.Locale.ROOT).contains("timeout") ? 0 : 2; }
            if (!p.away.isEmpty() && !p.home.isEmpty()) last = p;
        }
        if (last == null) return null;
        try {
            int a = Integer.parseInt(last.away) - (from == null ? 0 : Integer.parseInt(from.away)), h = Integer.parseInt(last.home) - (from == null ? 0 : Integer.parseInt(from.home));
            return a >= 0 && h >= 0 ? new int[] { a, h, from == null ? 1 : was } : null;
        } catch (NumberFormatException e) { return null; }
    }
    /** Who scored most in that run, up to three: { "T. Jerome", "7", "MEM" }. The names are the plays' own first words. */
    static List<String[]> scorersBefore(List<Espn.Play> plays, Espn.Play stop) {
        java.util.LinkedHashMap<String, Integer> run = new java.util.LinkedHashMap<>();
        Map<String, String> team = new java.util.HashMap<>();
        boolean next = false;
        int total = 0;
        for (Espn.Play p : plays) {
            if (p == stop) break;
            boolean scored = !p.away.isEmpty() && !p.home.isEmpty();
            if (isStop(p)) next = true;
            else if (next && scored) { run.clear(); next = false; }
            if (!scored) continue;
            int now;
            try { now = Integer.parseInt(p.away) + Integer.parseInt(p.home); } catch (NumberFormatException e) { continue; }
            int n = now - total, i = p.text.indexOf(" makes ");
            total = now;
            if (p.scoring && i > 0 && n > 0) { String who = p.text.substring(0, i); Integer had = run.get(who); run.put(who, (had == null ? 0 : had) + n); team.put(who, p.team); }
        }
        List<String[]> out = new java.util.ArrayList<>();
        if (stop == null) return out;
        List<Map.Entry<String, Integer>> l = new java.util.ArrayList<>(run.entrySet());
        l.sort((a, b) -> b.getValue() - a.getValue());
        for (int i = 0; i < Math.min(3, l.size()); i++) out.add(new String[] { l.get(i).getKey().replaceFirst("^(\\S)\\S*\\s+", "$1. "), String.valueOf(l.get(i).getValue()), team.get(l.get(i).getKey()) });
        return out;
    }
    /** The lead through the game until the stop: at second t[i] it became d[i] (away − home). away, home: the biggest leads. */
    static final class Lead {
        final List<int[]> pts = new java.util.ArrayList<>();
        int end, away, home;
        int now() { return pts.get(pts.size() - 1)[1]; }
    }
    static Lead leadBefore(List<Espn.Play> plays, Espn.Play stop) {
        Lead l = new Lead();
        l.pts.add(new int[] { 0, 0 });
        for (Espn.Play p : plays) {
            int t = second(p);
            if (t >= 0) l.end = Math.max(l.end, t);
            if (p == stop) break;
            if (t < 0 || p.away.isEmpty() || p.home.isEmpty()) continue;
            int d;
            try { d = Integer.parseInt(p.away) - Integer.parseInt(p.home); } catch (NumberFormatException e) { continue; }
            if (d != l.now()) l.pts.add(new int[] { l.end, d });
            l.away = Math.max(l.away, d); l.home = Math.max(l.home, -d);
        }
        return stop != null && l.pts.size() > 1 ? l : null;
    }
    /** The end of a period, in seconds of play from the tip-off. */
    static int endOf(int period) { return period < 5 ? period * 720 : 2880 + (period - 4) * 300; }
    private static int second(Espn.Play p) {
        java.util.regex.Matcher m = CLOCK.matcher(p.clock == null ? "" : p.clock);
        if (p.period <= 0 || !m.matches()) return -1;
        return (int) Math.round(endOf(p.period) - ((m.group(1) == null ? 0 : Integer.parseInt(m.group(1))) * 60 + Double.parseDouble(m.group(2))));
    }
    private static final Pattern CLOCK = Pattern.compile("(?:(\\d+):)?(\\d+(?:\\.\\d+)?)");
    private static final java.util.regex.Pattern WHOSE = java.util.regex.Pattern.compile("^(.+?)\\s+(?:full |short |regular |\\S*20\\S*(?: second| sec\\.?)? )?timeout", java.util.regex.Pattern.CASE_INSENSITIVE);
    /** The run in words: "Grizzlies 17–14 since the last timeout". "" when nobody scored. */
    static String runText(int[] r, String away, String home) {
        if (r == null || r[0] + r[1] == 0) return "";
        String n = Math.max(r[0], r[1]) + "–" + Math.min(r[0], r[1]);
        return (r[0] == r[1] ? n : (r[0] > r[1] ? away : home) + " " + n) + (r[2] == 1 ? " so far" : r[2] == 2 ? " this quarter" : " since the last timeout");
    }
    /** What kind of break it is: "Warriors timeout", "Halftime". */
    static String name(Espn.Play p) {
        if (p == null) return "Break";
        if (p.text.toLowerCase(java.util.Locale.ROOT).contains("timeout")) {
            java.util.regex.Matcher m = WHOSE.matcher(p.text);
            return m.find() && !m.group(1).toLowerCase(java.util.Locale.ROOT).matches(".*(official|tv|media|mandatory).*") ? m.group(1) + " timeout" : "Timeout";
        }
        if (!isStop(p)) return "Break";
        return p.period == 2 ? "Halftime" : p.period > 4 ? "End of overtime" : p.period > 0 ? "End of Q" + p.period : "Break";
    }

    /** When to go quiet and when to come back. Times are a clock in ms that only runs forward. */
    static final class Break {
        static final int NONE = 0, IN = 1, OUT = 2, LOST = 3;
        boolean on;
        private boolean waved;
        private long goneAt = -1, blindAt = -1, since, last;

        void reset() { on = false; waved = false; goneAt = -1; blindAt = -1; since = 0; }
        /** He took the game back himself: not again until the bar has been seen. */
        void wave() { on = false; waved = true; }
        /** He wants it quiet after all, with the bar still gone. */
        boolean again(long now) { if (on || !waved) return false; waved = false; on = true; since = now; blindAt = -1; return true; }
        /**
         * After each look. IN: the break starts; OUT: it ends; LOST: it ends because the bar should have been back (learn it
         * again). seen: Bar.look's answer; stopped: ESPN agrees; synced: its moment is matched, not guessed; resumed: ESPN has
         * had the game going again for a while.
         */
        int step(long now, int seen, boolean stopped, boolean synced, boolean resumed) {
            if (now - last > 5000) goneAt = -1;   // (no looks for a while, as when paused: how long the bar has been gone isn't known)
            last = now;
            if (seen == THERE) { boolean was = on; reset(); return was ? OUT : NONE; }
            if (on) {
                if (seen == UNKNOWN) { if (blindAt < 0) blindAt = now; if (now - blindAt > 20000) { wave(); return LOST; } } else blindAt = -1;
                if (resumed || now - since > 25 * 60000L) { wave(); return LOST; }
                return NONE;
            }
            if (seen == UNKNOWN) return NONE;
            if (goneAt < 0) goneAt = now;
            if (waved) return NONE;
            // a replay hides the bar too: ESPN's word makes it a break in seconds, without it only a long absence does
            if (now - goneAt < (stopped ? (synced ? 3000 : 8000) : 40000) || (resumed && !stopped)) return NONE;
            on = true; since = now; blindAt = -1;
            return IN;
        }
    }

    private BreakWatch() {}
}
