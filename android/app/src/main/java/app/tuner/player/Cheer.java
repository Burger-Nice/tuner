package app.tuner.player;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * When your team scores (design/ui-v1/score-lights/SPEC.md): which basket the picture is showing right now. Every play has
 * the moment it really happened (ESPN's wallclock) and Sync knows which moment is on screen, so a basket is due when the
 * picture reaches it, and never before: a flash that comes early gives the shot away. No screen or network here.
 */
final class Cheer {
    /** Sync matches whole seconds and a scorer's hand on the button: this much after the moment, so it's never before. */
    static final long AFTER = 1500;
    /** A basket that ESPN sends after the picture has shown it still counts this long; later it would only confuse. */
    static final long LATE = 8000;

    private String team = "";
    private long from = -1, last = -1;
    private final Set<String> done = new HashSet<>();

    /** Another game, another team, or a jump: only what happens from here on. */
    void reset() { from = -1; last = -1; done.clear(); }

    /**
     * The points to celebrate now (1 to 3), or 0. wall: the real moment on screen; plays: in any order, with later
     * answers replacing earlier ones (a play keeps its id).
     */
    int due(String team, List<Espn.Play> plays, long wall) {
        if (!team.equals(this.team)) { reset(); this.team = team; }
        if (team.isEmpty() || wall <= 0) return 0;
        // the first look, a rewind, a skip: from here on. (A few seconds back is Sync set again, or a stall's rounding.)
        if (last < 0 || wall < last - 1000 || wall > last + 10000) { reset(); from = wall; }
        last = Math.max(wall, last);
        int points = 0;
        for (Espn.Play p : plays) {
            if (!p.scoring || p.at <= 0 || !team.equals(p.team)) continue;
            long at = p.at + AFTER;
            if (at > wall || at <= from || wall - at > LATE || !done.add(p.id)) continue;
            points = Math.max(points, Math.max(1, Math.min(3, p.points)));
        }
        return points;
    }

    /** "#RRGGBB" as a number, or `or`. */
    static int parse(String hex, int or) {
        try { return hex != null && hex.matches("#[0-9A-Fa-f]{6}") ? Integer.parseInt(hex.substring(1), 16) : or; } catch (Exception e) { return or; }
    }
    /**
     * A team colour as a lamp has to make it: the same hue at full strength. A lamp can't show grey, only a paler light, so
     * Memphis' blue (#5D76A9) straight from the jersey would come out near white. White, black and greys give white.
     */
    static int lamp(int rgb) {
        double r = rgb >> 16 & 255, g = rgb >> 8 & 255, b = rgb & 255;
        double lo = Math.min(r, Math.min(g, b)), hi = Math.max(r, Math.max(g, b));
        if (hi - lo < 24) return 0xFFFFFF;
        double cut = lo * 0.85, k = 255 / (hi - cut);
        return (int) Math.round((r - cut) * k) << 16 | (int) Math.round((g - cut) * k) << 8 | (int) Math.round((b - cut) * k);
    }
    static int dim(int rgb, double k) {
        return (int) ((rgb >> 16 & 255) * k) << 16 | (int) ((rgb >> 8 & 255) * k) << 8 | (int) ((rgb & 255) * k);
    }

    /** One pulse for each point, in the team's two colours in turn. Two a second: under the three a second that can harm. */
    static final long PULSE = 500;
    static long length(int points) { return points * PULSE; }
    /** How bright the glow is `ms` into the flash, 0 to 1. */
    static float level(long ms, int points) {
        if (ms < 0 || ms >= length(points)) return 0;
        float x = (ms % PULSE) / (float) PULSE;
        return x < 0.16f ? x / 0.16f : 1 - (x - 0.16f) / 0.84f;
    }

    static String hex(int rgb) { return String.format(Locale.ROOT, "#%06X", rgb & 0xFFFFFF); }
}
