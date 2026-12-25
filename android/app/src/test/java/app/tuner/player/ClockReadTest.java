package app.tuner.player;

import static org.junit.Assert.*;

import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** The clock test's rules: the game clock among the words on a picture, and how far behind the picture is. */
public class ClockReadTest {
    static ClockRead.Piece at(String t, int x, int y) { return new ClockRead.Piece(t, x, y, x + t.length() * 16, y + 30); }
    static String find(ClockRead.Piece... p) { ClockRead.Clock c = ClockRead.find(Arrays.asList(p)); return c == null ? "" : c.label(); }

    @Test public void theUsualScoreBugs() {
        assertEquals("Q3 4:12", find(at("MEM 71 LAL 68 3RD 4:12 14", 400, 980)));
        assertEquals("Q3 4:12", find(at("MEM 71", 400, 980), at("Q3", 700, 980), at("4:12", 760, 980)));
        assertEquals("Q1 11:58", find(at("1ST", 700, 950), at("11:58", 700, 985)));   // the period above the clock
        assertEquals("OT 3:05", find(at("OT 3:05", 700, 980)));
        assertEquals("2OT 3:05", find(at("2OT 3:05", 700, 980)));
        assertEquals("Q4 42.3", find(at("4TH 42.3", 700, 980)));
    }
    @Test public void lettersReadForDigits() {
        assertEquals("Q3 4:12", find(at("3RD 4:I2", 700, 980)));
        assertEquals("Q2 10:05", find(at("2ND 1O;O5", 700, 980)));
        assertEquals("Q1 4:12", find(at("lST 4:12", 700, 980)));
    }
    @Test public void whatIsNoClock() {
        assertEquals("", find(at("NEXT: BOS at NYK 7:30 ET", 100, 1040)));
        assertEquals("", find(at("7:30 PM", 100, 1040), at("9:45", 900, 1040), at("8:15", 1200, 1040)));
        assertEquals("", find(at("MORANT 25.4 PPG", 100, 1040)));
        assertEquals("", find(at("3RD 14:12", 700, 980)));
        assertEquals("", find(at("OT 9:12", 700, 980)));
    }
    @Test public void theOneByItsPeriodWins() {
        assertEquals("Q3 4:12", find(at("NEXT 7:30", 100, 40), at("3RD 4:12", 700, 980)));
        assertEquals("4:12", find(at("4:12", 700, 980), at("4TH IN THE WEST", 100, 40)));   // too far away to be its period
    }

    static ClockRead.Look look(long at, int per, double left) { return new ClockRead.Look(at, new ClockRead.Clock(per, left)); }
    static List<ClockRead.Mark> plays() {   // Q3 from 5:00, the real clock running until 4:10, then stopped for a minute
        long t = 1_000_000_000L;
        return new ArrayList<>(Arrays.asList(new ClockRead.Mark(3, 300, t), new ClockRead.Mark(3, 280, t + 21000), new ClockRead.Mark(3, 262, t + 38000), new ClockRead.Mark(3, 250, t + 50000), new ClockRead.Mark(3, 250, t + 110000), new ClockRead.Mark(3, 235, t + 125000)));
    }
    @Test public void howFarBehind() {
        long t = 1_000_000_000L + 43000;
        List<ClockRead.Look> l = new ArrayList<>();
        for (int s = 10; s <= 40; s += 2) l.add(look(t + s * 1000L, 3, 300 - s));
        ClockRead.Behind b = ClockRead.behind(l, plays());
        assertTrue("n " + b.n, b.n >= 14);
        assertEquals(43, b.sec, 1.5);
    }
    @Test public void theSameWithoutThePeriod() {
        long t = 1_000_000_000L + 43000;
        List<ClockRead.Look> l = new ArrayList<>();
        for (int s = 10; s <= 40; s += 2) l.add(look(t + s * 1000L, 0, 300 - s));
        assertEquals(43, ClockRead.behind(l, plays()).sec, 1.5);
    }
    @Test public void aStoppedClockSaysNothing() {
        long t = 1_000_000_000L + 93000;
        List<ClockRead.Look> l = new ArrayList<>();
        for (int s = 0; s <= 40; s += 2) l.add(look(t + s * 1000L, 3, 250));
        assertEquals(0, ClockRead.behind(l, plays()).n);
    }
    @Test public void aMisreadOrALookWithoutAClockIsPassedOver() {
        long t = 1_000_000_000L + 43000;
        List<ClockRead.Look> l = new ArrayList<>();
        for (int s = 10; s <= 40; s += 2) l.add(s == 20 ? new ClockRead.Look(t + s * 1000L, null) : look(t + s * 1000L, 3, s == 30 ? 210 : 300 - s));
        assertEquals(43, ClockRead.behind(l, plays()).sec, 1.5);
    }
    /** Android's regex engine refuses, or misreads, a class that starts with "[:" or ends with ":]" (Java's own takes it). */
    @Test public void thePatternsWorkOnAndroid() throws Exception {
        for (java.lang.reflect.Field f : ClockRead.class.getDeclaredFields()) if (f.getType() == java.util.regex.Pattern.class) {
            f.setAccessible(true);
            String p = f.get(null).toString();
            assertFalse(f.getName(), p.contains("[:") || p.contains(":]"));
        }
    }
    @Test public void espnsClocks() {
        assertEquals(252, ClockRead.seconds("4:12"), 0);
        assertEquals(42.3, ClockRead.seconds("42.3"), 0.001);
        assertEquals(-1, ClockRead.seconds(""), 0);
    }
}
