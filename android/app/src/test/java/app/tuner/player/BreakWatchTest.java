package app.tuner.player;

import static org.junit.Assert.*;

import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Break mode's rules on the same made-up broadcast as tests/breakwatch-test.js: a busy picture under a score bar whose digits change, replays without it, ads. */
public class BreakWatchTest {
    private static final int W = BreakWatch.W, H = BreakWatch.H;

    private static final class Rnd { int s; Rnd(int s) { this.s = s; } int next() { s = (s * 1103515245 + 12345) & 0x7fffffff; return s >> 8; } }
    private static void box(byte[] g, int x, int y, int w, int h, int v) { for (int j = y; j < y + h; j++) for (int i = x; i < x + w; i++) g[j * W + i] = (byte) v; }
    private static void text(byte[] g, int x, int y, int n, int seed, int v) { Rnd r = new Rnd(seed); for (int k = 0; k < n; k++) for (int j = 0; j < 7; j++) for (int i = 0; i < 4; i++) if (r.next() % 2 != 0) g[(y + j) * W + x + k * 6 + i] = (byte) v; }
    private static byte[] frame(char kind, int t) {   // g: the game, r: a replay, a: ads
        byte[] g = new byte[W * H];
        Rnd r = new Rnd(t * 7919 + 13);
        for (int k = 0; k < 90; k++) { int x = r.next() % (W - 60), y = r.next() % (H - 40), w = 10 + r.next() % 50, h = 6 + r.next() % 34; box(g, x, y, w, h, r.next() % 256); }
        if (kind == 'g') { box(g, 108, 148, 104, 18, 20); box(g, 108, 148, 104, 1, 210); box(g, 150, 149, 24, 16, 5); text(g, 112, 153, 3, 1, 235); text(g, 192, 153, 3, 2, 235); text(g, 134, 153, 2, 100 + (t >> 5), 235); text(g, 176, 153, 2, 200 + (t >> 5), 235); text(g, 152, 153, 3, 300 + t, 235); }
        if (kind == 'a') { box(g, 60, 120, 200, 40, 250); text(g, 70, 136, 24, 900 + (t >> 4), 20); }
        return g;
    }
    /** Seconds of each kind ("g60 a90"), a look a second, ESPN agreeing from `from` to `to`: the second of each thing that happened. */
    private static String run(String kinds, int from, int to, boolean synced, int wave, int resumed) {
        BreakWatch.Bar b = new BreakWatch.Bar();
        BreakWatch.Break k = new BreakWatch.Break();
        List<String> out = new ArrayList<>();
        int t = 0;
        for (String s : kinds.split(" ")) for (int i = Integer.parseInt(s.substring(1)); i > 0; i--, t++) {
            boolean stopped = t >= from && t < to;
            int seen = b.look(frame(s.charAt(0), t), !stopped);
            if (!b.known()) continue;
            int e = k.step(t * 1000L, seen, stopped, synced, t >= resumed);
            if (e != 0) out.add(new String[] { "", "in", "out", "lost" }[e] + "@" + t);
            if (e == BreakWatch.Break.LOST) b.reset();
            if (t == wave) k.wave();
        }
        return String.join(" ", out);
    }
    private static final int NO = Integer.MAX_VALUE;

    @Test public void quietAfterThreeSecondsAndBackAtOnce() { assertEquals("in@63 out@150", run("g60 a90 g30", 60, 150, true, -1, NO)); }
    @Test public void slowerWhenNotSynced() { assertEquals("in@68 out@150", run("g60 a90 g30", 60, 150, false, -1, NO)); }
    @Test public void replaysDuringPlayAreLeftAlone() { assertEquals("", run("g60 r9 g20 r25 g20", NO, NO, true, -1, NO)); }
    @Test public void withoutEspnOnlyALongAbsence() { assertEquals("in@100 out@150", run("g60 a90 g10", NO, NO, true, -1, NO)); }
    @Test public void takenBackByHimNotAgainInTheSameBreak() { assertEquals("in@63", run("g60 a90 g20", 60, 150, true, 70, NO)); }
    @Test public void theGameComesBackAnywayWhenPlayWentOn() { assertEquals("in@63 lost@130", run("g60 a90", 60, 100, true, -1, 130)); }
    @Test public void theSameBarAsOnWindows() {
        BreakWatch.Bar b = new BreakWatch.Bar();
        for (int t = 0; t < 60; t++) b.look(frame('g', t), true);
        assertEquals(409, b.points());   // (tests/breakwatch-test.js has the same number)
    }
    @Test public void nothingLearnedFromAStillPicture() {
        BreakWatch.Bar b = new BreakWatch.Bar();
        byte[] f = frame('g', 1);
        for (int i = 0; i < 120; i++) b.look(f, true);
        assertFalse(b.known());
    }

    private static Espn.Play play(String text, int period, long at, int away, int home) {
        Espn.Play p = new Espn.Play();
        p.scoring = text.contains(" makes "); p.text = text; p.period = period; p.at = at; p.away = "" + away; p.home = "" + home;
        return p;
    }
    private static final long T = 1_800_000_000_000L;
    @Test public void espnsStops() {
        Espn.Play to = play("Warriors Full timeout", 1, T + 100000, 10, 8);
        List<Espn.Play> ps = Arrays.asList(play("Curry makes 3", 1, T, 10, 6), play("Morant makes layup", 1, T + 90000, 10, 8), to,
                play("Melton enters the game for Curry", 1, T + 130000, 10, 8), play("Bane makes 3", 1, T + 260000, 10, 11), play("End of the 2nd Quarter", 2, T + 600000, 20, 31));
        long s = BreakWatch.SYNCED;
        assertNull(BreakWatch.stopAt(ps, T + 50000, s).stop);
        assertSame(to, BreakWatch.stopAt(ps, T + 180000, s).stop);
        assertNull(BreakWatch.stopAt(ps, T + 300000, s).stop);
        assertFalse(BreakWatch.stopAt(ps, T + 300000, s).resumed(T + 300000, s));
        assertTrue(BreakWatch.stopAt(ps, T + 330000, s).resumed(T + 330000, s));
        assertEquals("Warriors timeout", BreakWatch.name(to));
        assertEquals("Timeout", BreakWatch.name(play("Official Timeout", 1, T, 1, 1)));
        assertEquals("Halftime", BreakWatch.name(BreakWatch.stopAt(ps, T + 900000, s).stop));
        assertNull(BreakWatch.stopAt(Arrays.asList(play("End of the 4th Quarter", 4, T, 101, 99)), T + 5000, s).stop);
        assertEquals("End of Q4", BreakWatch.name(BreakWatch.stopAt(Arrays.asList(play("End of the 4th Quarter", 4, T, 101, 101)), T + 5000, s).stop));
    }

    /** What each side scored in the last three minutes of the game, from the score at each play. */
    @Test public void latelyCountsTheLastMinutes() {
        java.util.List<Espn.Play> l = new java.util.ArrayList<>();
        String[][] all = { { "12:00", "0", "0", "" }, { "9:00", "6", "4", "" }, { "6:10", "10", "9", "" }, { "6:00", "12", "9", "Al makes layup" }, { "5:00", "12", "12", "Bo makes 25-foot three pointer (Cy assists)" },
                { "4:30", "15", "12", "Al makes 25-foot three pointer" }, { "4:00", "18", "12", "Al makes 26-foot three pointer" }, { "3:30", "20", "12", "Dee makes free throw 2 of 2" }, { "3:00", "", "", "Timeout" }, { "2:00", "30", "30", "Bo makes layup" } };
        for (String[] x : all) { Espn.Play p = new Espn.Play(); p.period = 1; p.clock = x[0]; p.away = x[1]; p.home = x[2]; p.text = x[3]; l.add(p); }
        BreakWatch.Late t = BreakWatch.lately(l, l.get(8), 180);   // (the stop at 3:00: what came after 6:00)
        assertEquals("8 3, run 8 true, Al 6, false", t.away + " " + t.home + ", run " + t.run + " " + t.runAway + ", " + t.who + " " + t.most + ", " + t.young);
        org.junit.Assert.assertTrue(BreakWatch.lately(l, l.get(1), 200).young);
        // ESPN read again: the same stop is another object, and what came after it still doesn't count
        for (int i = 0; i < l.size(); i++) l.get(i).id = "p" + i;
        Espn.Play old = new Espn.Play(); old.id = "p8"; old.period = 1; old.clock = "3:00";
        assertEquals(8, BreakWatch.lately(l, old, 180).away);
        assertEquals(8, BreakWatch.leadBefore(l, old).now());
    }
}
