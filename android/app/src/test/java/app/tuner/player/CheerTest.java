package app.tuner.player;

import static org.junit.Assert.*;

import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** When your team scores (design/ui-v1/score-lights/SPEC.md): never before the picture shows it, once each, and not after a jump. */
public class CheerTest {
    private static Espn.Play play(String id, String team, int points, long at) {
        Espn.Play p = new Espn.Play();
        p.id = id; p.team = team; p.points = points; p.at = at; p.scoring = points > 0;
        return p;
    }
    private static final long T = 1_800_000_000_000L;
    /** Every quarter second from `a` to `b`: [ms from T, points] of each flash. */
    private static List<String> run(Cheer c, List<Espn.Play> ps, long a, long b) {
        List<String> out = new ArrayList<>();
        for (long t = a; t <= b; t += 250) { int n = c.due("MEM", ps, T + t); if (n > 0) out.add(t + ":" + n); }
        return out;
    }

    @Test public void eachBasketOnceAndNeverEarly() {
        List<Espn.Play> ps = Arrays.asList(play("1", "MEM", 2, T + 5000), play("2", "GS", 3, T + 9000), play("3", "MEM", 0, T + 12000), play("4", "MEM", 3, T + 20000), play("5", "MEM", 1, T + 40000));
        assertEquals(Arrays.asList("6500:2", "21500:3", "41500:1"), run(new Cheer(), ps, 0, 60000));
    }
    @Test public void nothingFromBeforeTheChannelWasOpened() {
        assertTrue(run(new Cheer(), Arrays.asList(play("1", "MEM", 2, T - 3000)), 0, 10000).isEmpty());
    }
    @Test public void aLateAnswerCountsForAWhile() {
        Cheer c = new Cheer();
        assertTrue(run(c, new ArrayList<>(), 0, 10000).isEmpty());
        assertEquals(Arrays.asList("10250:2"), run(c, Arrays.asList(play("1", "MEM", 2, T + 5000)), 10250, 12000));
        Cheer d = new Cheer();
        run(d, new ArrayList<>(), 0, 20000);
        assertTrue(run(d, Arrays.asList(play("1", "MEM", 2, T + 5000)), 20250, 30000).isEmpty());
    }
    @Test public void aSkipIsQuietAndARewindFlashesAgain() {
        List<Espn.Play> ps = Arrays.asList(play("1", "MEM", 2, T + 5000), play("2", "MEM", 3, T + 58000));
        Cheer c = new Cheer();
        assertEquals(Arrays.asList("6500:2"), run(c, ps, 0, 8000));
        assertTrue(run(c, ps, 60000, 70000).isEmpty());
        assertEquals(Arrays.asList("6500:2"), run(c, ps, 3000, 9000));
    }
    @Test public void aSmallStepBackDoesNotRepeat() {
        Cheer c = new Cheer();
        List<Espn.Play> ps = Arrays.asList(play("1", "MEM", 2, T + 5000));
        run(c, ps, 0, 7000);
        assertTrue(run(c, ps, 6250, 9000).isEmpty());
    }
    @Test public void coloursForALamp() {
        assertEquals("#286EFF", Cheer.hex(Cheer.lamp(0x5D76A9)));   // Memphis' blue stays blue, with the grey taken out
        assertEquals("#FFFFFF", Cheer.hex(Cheer.lamp(0x000000)));   // Brooklyn's black: a lamp can only be white
        assertEquals(0x5D76A9, Cheer.parse("#5D76A9", 0));
        assertEquals(7, Cheer.parse("blue", 7));
    }
    @Test public void underThreePulsesASecond() {
        int pulses = 0; float was = 0;
        for (long t = 0; t < 2000; t += 5) { float x = Cheer.level(t, 3); if (x >= 0.5f && was < 0.5f) pulses++; was = x; }
        assertEquals(3, pulses);
        assertTrue(Cheer.PULSE > 334);
        assertEquals(0, Cheer.level(1500, 3), 0);
    }
}
