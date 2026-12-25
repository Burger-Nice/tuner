package app.tuner.player;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The clock test's rules, with nothing of Android in them (ClockReadTest): the game clock found among the words read off
 * the picture, and how far behind the real game the picture is, from the clocks read and the wallclock times of ESPN's plays.
 */
final class ClockRead {
    /** A line of text on the picture and where it is. */
    static final class Piece {
        final String text; final int l, t, r, b;
        Piece(String text, int l, int t, int r, int b) { this.text = text; this.l = l; this.t = t; this.r = r; this.b = b; }
    }
    /** A game clock: the period (0: not seen on the picture) and the seconds left in it. */
    static final class Clock {
        final int period; final double left;
        Clock(int period, double left) { this.period = period; this.left = left; }
        String label() {
            int s = (int) left;
            String c = left < 60 && left != s ? String.format(java.util.Locale.ROOT, "%.1f", left) : s / 60 + ":" + (s % 60 < 10 ? "0" : "") + s % 60;
            return (period > 0 ? ordinal(period) + " " : "") + c;
        }
    }
    // (as Espn.ordinal, which a unit test can't call: its class needs Android's main looper)
    private static String ordinal(int n) { return n <= 4 ? "Q" + n : n == 5 ? "OT" : (n - 4) + "OT"; }
    /** One look at the picture: when, and the clock on it (null: none found). */
    static final class Look {
        final long at; final Clock clock;
        Look(long at, Clock clock) { this.at = at; this.clock = clock; }
    }
    /** An ESPN play: its period, the seconds left and when it happened. */
    static final class Mark {
        final int period; final double left; final long at;
        Mark(int period, double left, long at) { this.period = period; this.left = left; this.at = at; }
    }
    /** How far behind: the middle of the answers, how many there were and how far apart (n = 0: no answer). */
    static final class Behind { double sec; int n; double spread; }

    // (a clock read with a letter for a digit, "4:I2" or "1O:05", or ; for the colon; not part of a longer number)
    // (Android's regex engine reads "[:" and ":]" as the ends of a named class: the colon never stands first or last)
    private static final Pattern CLOCK = Pattern.compile("(?<![0-9:.A-Za-z])([0-9OoIlS]{1,2})\\s?(?:;|:)\\s?([0-9OoIlSB]{2})(?![0-9:A-Za-z]|\\.[0-9])");
    private static final Pattern TENTHS = Pattern.compile("(?<![0-9:.+A-Za-z\\-])([0-5]?[0-9])\\.([0-9])(?![0-9A-Za-z%.])");
    private static final Pattern PERIOD = Pattern.compile("(?i)(?<![0-9A-Z])(?:([1Il])ST|(2)ND|(3)RD|(4)TH|Q([1-4])|([1-4])Q|([2-9])?OT([1-9])?)(?![0-9A-Z])");
    // (a time of day in a ticker or a "next game" line)
    private static final Pattern DAYTIME = Pattern.compile("(?i)^\\s*(?:[AP]\\.?M\\b|ET\\b|PT\\b|CT\\b|[AP]\\b)");

    private static String digits(String s) { return s.replace('O', '0').replace('o', '0').replace('I', '1').replace('l', '1').replace('S', '5').replace('B', '8'); }

    private static int period(Matcher m) {
        for (int g = 1; g <= 6; g++) if (m.group(g) != null) { String d = digits(m.group(g)); return d.charAt(0) - '0'; }
        String n = m.group(7) != null ? m.group(7) : m.group(8);
        return n == null ? 5 : 4 + Integer.parseInt(n);
    }

    /** The game clock on a picture, or null. The one nearest its period ("3RD", "Q3"); without a period anywhere near, a
     * lone m:ss counts only when it is the only one on the picture. */
    static Clock find(List<Piece> pieces) {
        Clock best = null, bare = null;
        double bestFar = Double.MAX_VALUE;
        int bares = 0;
        for (Piece p : pieces) {
            for (int kind = 0; kind < 2; kind++) {
                Matcher m = (kind == 0 ? CLOCK : TENTHS).matcher(p.text);
                while (m.find()) {
                    double left;
                    if (kind == 0) {
                        int mm = Integer.parseInt(digits(m.group(1))), ss = Integer.parseInt(digits(m.group(2)));
                        if (ss > 59 || mm > 12 || (mm == 12 && ss > 0) || DAYTIME.matcher(p.text.substring(m.end())).find()) continue;
                        left = mm * 60 + ss;
                    } else left = Integer.parseInt(m.group(1)) + Integer.parseInt(m.group(2)) / 10.0;
                    double h = Math.max(1, p.b - p.t), cw = (double) (p.r - p.l) / Math.max(1, p.text.length());
                    double x0 = p.l + m.start() * cw, x1 = p.l + m.end() * cw;
                    double far = Double.MAX_VALUE; int per = 0;
                    for (Piece q : pieces) {
                        Matcher k = PERIOD.matcher(q.text);
                        double qw = (double) (q.r - q.l) / Math.max(1, q.text.length());
                        while (k.find()) {
                            double a = q.l + k.start() * qw, z = q.l + k.end() * qw;
                            double dx = Math.max(0, Math.max(a - x1, x0 - z)), dy = Math.max(0, Math.max(q.t - p.b, p.t - q.b));
                            if (dx > 6 * h || dy > 2 * h) continue;
                            if (dx + dy < far) { far = dx + dy; per = period(k); }
                        }
                    }
                    if (per > 0) {
                        if (per > 4 && left > 300) continue;   // (overtime is five minutes)
                        if (far < bestFar) { bestFar = far; best = new Clock(per, left); }
                    } else if (kind == 0) { bares++; bare = new Clock(0, left); }
                }
            }
        }
        return best != null ? best : bares == 1 ? bare : null;
    }

    /** Is the clock running at look i: it went down as much as the time that passed since the look before it with a clock. */
    static boolean running(List<Look> looks, int i) {
        Look b = looks.get(i);
        if (b.clock == null) return false;
        for (int k = i - 1; k >= 0; k--) {
            Look a = looks.get(k);
            if (b.at - a.at > 10000) return false;
            if (a.clock == null) continue;
            if (a.clock.period != b.clock.period && a.clock.period != 0 && b.clock.period != 0) return false;
            double down = a.clock.left - b.clock.left, passed = (b.at - a.at) / 1000.0;
            return down >= 1 && Math.abs(down - passed) <= 1.6;
        }
        return false;
    }

    /** How far behind the real game the picture is. Only looks at a running clock count (a stopped one shows the same time
     * for minutes), placed between the two plays around them where the real clock ran too. */
    static Behind behind(List<Look> looks, List<Mark> plays) {
        List<Double> got = new ArrayList<>();
        for (int i = 0; i < looks.size(); i++) {
            if (!running(looks, i)) continue;
            Look k = looks.get(i);
            Double one = null;
            for (int j = 1; j < plays.size(); j++) {
                Mark a = plays.get(j - 1), b = plays.get(j);
                if (a.at <= 0 || b.at <= 0 || a.period != b.period || (k.clock.period != 0 && k.clock.period != a.period)) continue;
                double c = k.clock.left;
                if (a.left <= b.left || c > a.left || c < b.left) continue;
                double ran = a.left - b.left, took = (b.at - a.at) / 1000.0;
                if (Math.abs(took - ran) > 8) continue;   // (ESPN's times are typed in by people: a few seconds either way)
                double d = (k.at - (a.at + (b.at - a.at) * (a.left - c) / ran)) / 1000.0;
                if (d >= -5 && d <= 600 && (one == null || d < one)) one = d;
            }
            if (one != null) got.add(one);
        }
        Behind r = new Behind();
        r.n = got.size();
        if (r.n == 0) return r;
        Collections.sort(got);
        r.sec = r.n % 2 == 1 ? got.get(r.n / 2) : (got.get(r.n / 2 - 1) + got.get(r.n / 2)) / 2;
        r.spread = got.get(r.n - 1) - got.get(0);
        return r;
    }

    /** "4:12" or "42.3" as ESPN writes it, in seconds; -1 when it is neither. */
    static double seconds(String clock) {
        try {
            int c = clock.indexOf(':');
            return c < 0 ? Double.parseDouble(clock) : Integer.parseInt(clock.substring(0, c)) * 60 + Double.parseDouble(clock.substring(c + 1));
        } catch (Exception e) { return -1; }
    }

    private ClockRead() {}
}
