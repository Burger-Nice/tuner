package app.tuner.player;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.drawable.GradientDrawable;
import android.text.SpannableStringBuilder;
import android.text.style.ForegroundColorSpan;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * What stands beside the small picture in a break of Break mode (design/ui-v1/break-mode/SPEC.md): the score, the tabs, and
 * under them always one card (the top scorer, the shooting, the last basket) and four rows. GamePanel keeps the tab, the
 * place in the list and the keys; this draws them.
 */
final class BreakView {
    static final int WIDE = 464, TALL = 486, ROWS = 4;
    private static final int LINE = 0x14FFFFFF, SOFT = 0xFFD2CEDF, LESS = 0xFFABA6BB;   // SOFT: every word and number that isn't the first to read
    private static final String[][] PAGES = { { "PTS", "REB", "AST", "FG" }, { "MIN", "PF", "3PT", "+/-" }, { "FT", "STL", "BLK", "TO" }, { "OREB", "DREB" } };
    private static final Map<String, String> WORDS = new HashMap<>();
    static { String[] w = { "PTS", "Points", "REB", "Rebounds", "MIN", "Minutes", "PF", "Fouls", "FT", "Free throws", "STL", "Steals", "OREB", "Offensive rebounds" }; for (int i = 0; i < w.length; i += 2) WORDS.put(w[i], w[i + 1]); }

    private final PlayerActivity c;
    private final LinearLayout box;
    private JSONObject d, away, home;
    private int[] own;
    private boolean hidden;
    private int shown = ROWS;
    private int more;            // rows below the ones shown
    private String one = "";     // what a row is
    int most;                    // how far the list goes down
    private String next = "";    // what OK shows

    BreakView(PlayerActivity c, LinearLayout box) { this.c = c; this.box = box; }

    /** Returns the place in the list, kept inside it. */
    int draw(JSONObject d, List<String> tabs, int tab, int page, int scroll, boolean tipoff, int at) {
        this.d = d;
        hidden = d.optBoolean("hidden");
        shown = hidden ? ROWS + 2 : ROWS;   // (with the scores hidden no card, whose words would give it away: more rows)
        away = d.optJSONObject("away"); home = d.optJSONObject("home");
        if (away == null) away = new JSONObject();
        if (home == null) home = new JSONObject();
        own = BreakMode.tellApart(away, home);
        most = 0; more = 0; one = ""; next = "";
        score();
        tabs(tabs, tab, at > 0);
        String t = tab < tabs.size() ? tabs.get(tab) : "";
        if ("team".equals(t)) scroll = team(scroll);
        else if ("plays".equals(t)) scroll = scoring(scroll);
        else scroll = players(t, page, scroll);
        foot(tipoff, at);
        return scroll;
    }

    // ---------- the score, and the tabs ----------
    private void score() {
        JSONArray sc = d.optJSONArray("score");
        boolean wide = sc != null && (sc.optString(0).length() > 2 || sc.optString(1).length() > 2);   // (both a little smaller, so they match)
        LinearLayout row = row();
        half(row, away, hidden ? "" : sc == null ? "–" : sc.optString(0), true, wide);
        String now = c.breaks.clock(d.optString("clock"));
        LinearLayout ck = new LinearLayout(c);
        ck.setOrientation(LinearLayout.VERTICAL);
        ck.setGravity(Gravity.CENTER);
        String[] two = now.split(" ", 2);
        boolean time = two.length == 2 && two[1].matches("[\\d:.]+");
        if (time) ck.addView(Ui.text(c, two[0], 16, SOFT, Ui.inter600), hug());
        TextView b = Ui.line(c, time ? two[1] : now, time ? 27 : 18, Ui.T1, Ui.inter700);
        Ui.tabular(b);
        ck.addView(b, hug());
        if (hidden) ck.addView(Ui.text(c, "Score hidden", 15, SOFT, Ui.inter600), hug());
        row.addView(ck, new LinearLayout.LayoutParams(Ui.dp(hidden ? 120 : wide ? 84 : 90), -1));
        half(row, home, hidden ? "" : sc == null ? "–" : sc.optString(1), false, wide);
        box.addView(row, new LinearLayout.LayoutParams(-1, Ui.dp(76)));
        LinearLayout out = row();
        for (String side : new String[] { "away", "home" }) {
            TextView l = Ui.text(c, counts(side), 16, SOFT, Ui.inter600);
            l.setGravity("away".equals(side) ? Gravity.START : Gravity.END);
            out.addView(l, new LinearLayout.LayoutParams(Ui.dp(204), -2));
            if ("away".equals(side)) out.addView(new View(c), new LinearLayout.LayoutParams(0, 1, 1));
        }
        put(out, 20, 1);
    }
    private void half(LinearLayout row, JSONObject t, String score, boolean left, boolean wide) {
        FrameLayout who = new FrameLayout(c);
        who.setClipChildren(false);
        row.setClipChildren(false);
        TextView ab = Ui.text(c, t.optString("abbr"), 24, Ui.T1, Ui.outfit700);   // (until the crest is there)
        ab.setGravity(Gravity.CENTER);
        who.addView(ab, new FrameLayout.LayoutParams(-1, -1));
        ImageView crest = face(t.optString("logo"), 152, ab);
        crest.setScaleType(left ? ImageView.ScaleType.FIT_START : ImageView.ScaleType.FIT_END);
        crest.setTranslationX(Ui.dp(left ? -3 : 3));   // (the crests have a little air of their own: their ink at the edges)
        who.addView(crest, new FrameLayout.LayoutParams(-1, -1));
        View s = new Num(c, score, wide ? 62 : 78);
        LinearLayout.LayoutParams wp = new LinearLayout.LayoutParams(Ui.dp(wide ? 76 : 84), Ui.dp(76)), sp = new LinearLayout.LayoutParams(-2, -2);
        View gap = new View(c);
        if (left) { row.addView(who, wp); sp.setMarginStart(Ui.dp(wide ? 10 : 14)); row.addView(s, sp); row.addView(gap, new LinearLayout.LayoutParams(0, 1, 1)); }
        else { row.addView(gap, new LinearLayout.LayoutParams(0, 1, 1)); sp.setMarginEnd(Ui.dp(wide ? 10 : 14)); row.addView(s, sp); row.addView(who, wp); }
    }
    private String counts(String side) {
        String n = stat("timeoutsLeft", side), f = stat("teamFouls", side);
        String left = n.matches("\\d+") ? n + ("1".equals(n) ? " timeout" : " timeouts") : "";
        String fouls = "Yes".equalsIgnoreCase(stat("inBonus", side)) ? "Bonus" : f.matches("\\d+") ? f + ("1".equals(f) ? " team foul" : " team fouls") : "";
        return left + (left.isEmpty() || fouls.isEmpty() ? "" : " · ") + fouls;
    }
    private String stat(String key, String side) {
        JSONArray ts = d.optJSONArray("teamStats");
        for (int i = 0; ts != null && i < ts.length(); i++) { JSONObject x = ts.optJSONObject(i); if (x != null && key.equals(x.optString("key"))) return x.optString(side); }
        return "";
    }
    private void tabs(List<String> tabs, int tab, boolean below) {
        LinearLayout row = row();
        List<String> names = new ArrayList<>();
        for (String k : tabs) names.add("away".equals(k) ? name(away) : "home".equals(k) ? name(home) : "team".equals(k) ? "Team stats" : "Scoring");
        float size = 16.5f, wide;
        Paint p = Ui.text(c, "", 16, 0, Ui.inter650).getPaint();
        do { size -= .5f; p.setTextSize(Ui.dp(1) * size); wide = 0; for (String n : names) wide += p.measureText(n) + Ui.dp(24); } while (wide > Ui.dp(WIDE - 56) && size > 12);
        row.addView(mark(tab > 0, Gravity.START));
        for (int i = 0; i < names.size(); i++) {
            TextView t = Ui.line(c, names.get(i), size, i == tab && !below ? Ui.INK : i == tab ? Ui.T1 : SOFT, Ui.inter650);
            t.setGravity(Gravity.CENTER);
            if (i == tab) t.setBackground(Ui.round(below ? Ui.S2 : Ui.T1, 999));
            row.addView(t, new LinearLayout.LayoutParams(Math.round(p.measureText(names.get(i))) + Ui.dp(24), -1, 1));
        }
        row.addView(mark(tab < names.size() - 1, Gravity.END));
        put(row, 34, 14);
    }
    private static String name(JSONObject t) { return t.has("name") && !t.optString("name").isEmpty() ? t.optString("name") : t.optString("abbr"); }
    private View mark(boolean on, int side) {
        ImageView t = new ImageView(c);
        t.setImageDrawable(Ui.icon(side == Gravity.START ? "chevL" : "chevR", on ? Ui.T1 : 0x38FFFFFF, 22));
        t.setTranslationX(Ui.dp(side == Gravity.START ? -6 : 6));   // (its ink at the edge)
        t.setLayoutParams(new LinearLayout.LayoutParams(Ui.dp(26), Ui.dp(22)));
        return t;
    }

    // ---------- a team's players: the top scorer on the card, then the most points first ----------
    private int players(String side, int page, int scroll) {
        JSONObject t = d.optJSONObject("box") == null ? null : d.optJSONObject("box").optJSONObject(side), who = "home".equals(side) ? home : away;
        JSONArray rows = t == null ? null : t.optJSONArray("rows"), cols = t == null ? null : t.optJSONArray("cols");
        if (rows == null || cols == null || rows.length() == 0) { say(d.optBoolean("loading") ? "Loading the box score…" : "The box score isn’t here yet."); return 0; }
        List<JSONArray> l = new ArrayList<>();
        for (int i = 0; i < rows.length(); i++) if (rows.optJSONArray(i) != null) l.add(rows.optJSONArray(i));
        int pts = at(cols, "PTS");
        if (pts > 0) l.sort((x, y) -> y.optInt(pts) - x.optInt(pts));
        JSONObject faces = t.optJSONObject("faces");
        if (faces == null) faces = new JSONObject();
        if (!hidden) top(who, l.remove(0), cols, faces, pts);
        List<int[]> pages = pages(cols);
        int[] at = pages.get(Math.floorMod(page, pages.size()));
        if (pages.size() > 1) next = words(cols, pages.get(Math.floorMod(page + 1, pages.size())));
        LinearLayout head = row();
        head.addView(new View(c), new LinearLayout.LayoutParams(0, 1, 1));
        for (int i = 0; i < at.length; i++) head.addView(cell("FG".equals(cols.optString(at[i])) ? "SHOTS" : cols.optString(at[i]), 16, Ui.T3, i == at.length - 1, Ui.inter650));
        put(head, 26, 12);
        scroll = keep(l.size(), scroll, "player");
        for (int i = scroll; i < Math.min(l.size(), scroll + shown); i++) {
            JSONArray p = l.get(i);
            LinearLayout r = row();
            r.setBackground(line());
            JSONObject f = faces.optJSONObject(p.optString(0));
            r.addView(round(f == null ? "" : f.optString("photo"), p.optString(0), own["home".equals(side) ? 1 : 0]), new LinearLayout.LayoutParams(Ui.dp(32), Ui.dp(32)));
            TextView n = Ui.line(c, p.optString(0), 20, Ui.T1, Ui.inter500);
            n.setPadding(Ui.dp(12), 0, Ui.dp(6), 0);
            int pf = at(cols, "PF") > 0 ? p.optInt(at(cols, "PF")) : 0;
            String fouls = pf >= 6 ? "fouled out" : pf >= 4 ? pf + " fouls" : "";   // (in trouble: said beside the name, not kept behind OK)
            int wide = WIDE - 32 - 18 - 64 * at.length - 10;
            fit(n, 20, 14, wide);
            if (!fouls.isEmpty() && n.getPaint().measureText(p.optString(0)) + Ui.dp(fouls.length() * 8 + 8) < Ui.dp(wide)) {
                SpannableStringBuilder t2 = new SpannableStringBuilder(p.optString(0)).append("  ").append(fouls);
                int from = p.optString(0).length();
                t2.setSpan(new ForegroundColorSpan(Ui.LIVE_TEXT), from, t2.length(), 0);
                t2.setSpan(new android.text.style.AbsoluteSizeSpan(Ui.dp(16)), from, t2.length(), 0);
                n.setText(t2);
            }
            r.addView(n, new LinearLayout.LayoutParams(0, -2, 1));
            for (int k = 0; k < at.length; k++) {
                boolean big = "PTS".equals(cols.optString(at[k]));
                String v = p.optString(at[k] + 1), col = cols.optString(at[k]);
                r.addView(cell("FG".equals(col) || "3PT".equals(col) || "FT".equals(col) ? v.replace('-', '/') : v, big ? 24 : 20, big ? Ui.T1 : SOFT, k == at.length - 1, big ? Ui.inter700 : Ui.inter500));
            }
            put(r, 38, 0);
        }
        return scroll;
    }
    private void top(JSONObject who, JSONArray top, JSONArray cols, JSONObject faces, int pts) {
        List<String> line = new ArrayList<>();
        for (String[] k : new String[][] { { "FG", " shots" }, { "AST", " ast" }, { "REB", " reb" } }) { int at = at(cols, k[0]); if (at > 0 && !top.optString(at).isEmpty()) line.add(top.optString(at).replace('-', '/') + k[1]); }
        JSONObject f = faces.optJSONObject(top.optString(0));
        hero(who, f == null ? "" : f.optString("photo"), "Top scorer" + c.breaks.hot(f == null ? top.optString(0) : f.optString("name", top.optString(0))), f == null ? top.optString(0) : f.optString("name", top.optString(0)), android.text.TextUtils.join(" · ", line), pts > 0 ? top.optString(pts) : "", "points");
    }
    /** The place of a column in a row (the name is first), or 0. */
    private static int at(JSONArray cols, String k) { for (int i = 0; i < cols.length(); i++) if (k.equals(cols.optString(i))) return i + 1; return 0; }
    private View cell(String s, float size, int color, boolean last, android.graphics.Typeface tf) {
        TextView t = Ui.line(c, s, size, color, tf);
        Ui.tabular(t);
        t.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        t.setLayoutParams(new LinearLayout.LayoutParams(Ui.dp(last ? 80 : 62), -1));
        return t;
    }
    /** The column sets on this table: indexes into its cols, each set with at least one column the app sent. */
    static List<int[]> pages(JSONArray cols) {
        List<int[]> out = new ArrayList<>();
        List<Integer> rest = new ArrayList<>();
        for (int i = 0; i < cols.length(); i++) rest.add(i);
        for (String[] p : PAGES) {
            List<Integer> at = new ArrayList<>();
            for (String k : p) { int i = at(cols, k) - 1; if (i >= 0) { at.add(i); rest.remove((Integer) i); } }
            if (!at.isEmpty()) out.add(ints(at));
        }
        for (int i = 0; i < rest.size(); i += 4) out.add(ints(rest.subList(i, Math.min(rest.size(), i + 4))));   // (any other column ESPN adds)
        return out;
    }
    private static int[] ints(List<Integer> l) { int[] r = new int[l.size()]; for (int i = 0; i < r.length; i++) r[i] = l.get(i); return r; }
    private static String words(JSONArray cols, int[] at) {
        String s = "";
        for (int i = 0; i < Math.min(2, at.length); i++) { String w = WORDS.get(cols.optString(at[i])); if (w == null) continue; s += s.isEmpty() ? w : ", " + w.toLowerCase(java.util.Locale.ROOT); }
        return s.isEmpty() ? "More stats" : s;
    }

    // ---------- the two teams: the shooting on the card, then what a fan asks for first ----------
    private static final List<String> FIRST = Arrays.asList("threePointFieldGoalPct", "totalRebounds", "assists", "totalTurnovers");
    private int team(int scroll) {
        JSONArray ts = d.optJSONArray("teamStats");
        if (ts == null || ts.length() == 0) { say(d.optBoolean("loading") ? "Loading the team stats…" : "The team stats aren’t here yet."); return 0; }
        List<JSONObject> l = new ArrayList<>();
        for (String k : FIRST) for (int i = 0; i < ts.length(); i++) if (ts.optJSONObject(i) != null && k.equals(ts.optJSONObject(i).optString("key"))) l.add(ts.optJSONObject(i));
        for (int i = 0; i < ts.length(); i++) {
            JSONObject s = ts.optJSONObject(i);
            String k = s == null ? "" : s.optString("key");
            if (s == null || FIRST.contains(k) || "timeoutsLeft".equals(k) || "largestLead".equals(k) || "leadChanges".equals(k) || "fieldGoalPct".equals(k)) continue;   // (on the screen already)
            if ("inBonus".equals(k) && "No".equals(s.optString("away")) && "No".equals(s.optString("home"))) continue;
            l.add(s);
        }
        if (!hidden) shooting();
        scroll = keep(l.size(), scroll, "stat");
        for (int i = scroll; i < Math.min(l.size(), scroll + shown); i++) {
            JSONObject s = l.get(i);
            String k = s.optString("key"), x = s.optString("away"), y = s.optString("home"), what = s.optString("label");
            if ("turnoverPoints".equals(k)) { String was = x; x = y; y = was; what = "Points off turnovers"; }   // (ESPN counts what a team gave up)
            if ("threePointFieldGoalPct".equals(k)) what = "3-point shooting";
            if ("freeThrowPct".equals(k)) what = "Free throws";
            if ("fouls".equals(k)) what = "Fouls, whole game";
            if ("totalTurnovers".equals(k)) what = "Turnovers, fewer is better";
            boolean less = "totalTurnovers".equals(k) || "fouls".equals(k) || "teamFouls".equals(k);
            if (k.endsWith("Pct")) { x = pct(x); y = pct(y); }
            double a = num(x), b = num(y);
            int better = a < 0 || b < 0 || a == b ? 0 : (a > b) != less ? -1 : 1;
            String shots = "threePointFieldGoalPct".equals(k) ? "3PT" : "freeThrowPct".equals(k) ? "FT" : "";
            LinearLayout r = row();
            if (i > scroll) r.setBackground(line());
            r.addView(value(x, better == 0 ? Ui.T1 : better < 0 ? reads(own[0], 0xFF0F0D15, 8) : LESS, tries("away", shots), true), new LinearLayout.LayoutParams(Ui.dp(128), -1));
            LinearLayout m = new LinearLayout(c);
            m.setOrientation(LinearLayout.VERTICAL);
            m.setGravity(Gravity.CENTER);
            TextView n = Ui.line(c, what, 17, 0xFFE4E0EC, Ui.inter600);
            fit(n, 17, 13, WIDE - 256);
            n.setGravity(Gravity.CENTER);
            m.addView(n, new LinearLayout.LayoutParams(-1, Ui.dp(22)));
            if (a >= 0 && b >= 0 && a + b > 0) {   // (of 100: a percentage as it is, a count as the team's share of both)
                LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1, Ui.dp(5));
                bp.setMargins(Ui.dp(6), Ui.dp(3), Ui.dp(6), 0);
                double of = k.endsWith("Pct") ? 1 : 100 / (a + b);
                m.addView(new Bars(c, a * of, b * of, own), bp);
            }
            r.addView(m, new LinearLayout.LayoutParams(0, -1, 1));
            r.addView(value(y, better == 0 ? Ui.T1 : better > 0 ? reads(own[1], 0xFF0F0D15, 8) : LESS, tries("home", shots), false), new LinearLayout.LayoutParams(Ui.dp(128), -1));
            put(r, 46, i == scroll ? 10 : 0);
        }
        return scroll;
    }
    private static String pct(String s) { return s.matches("[\\d.]+") ? s + "%" : s; }
    private static double num(String s) { try { return Double.parseDouble(s.replace("%", "")); } catch (NumberFormatException e) { return -1; } }
    /** A team's number: the better one in the team's colour. A percentage has its shots beside it. */
    private View value(String s, int color, String shots, boolean left) {
        LinearLayout l = row();
        View n = new Num(c, s, 36, color);
        TextView t = Ui.line(c, shots, 16, SOFT, Ui.inter500);
        Ui.tabular(t);
        l.setGravity((left ? Gravity.START : Gravity.END) | Gravity.CENTER_VERTICAL);
        t.setPadding(Ui.dp(left ? 8 : 0), 0, Ui.dp(left ? 0 : 8), 0);
        l.addView(left ? n : t, hug());
        l.addView(left ? t : n, hug());
        return l;
    }
    private void shooting() {
        String x = pct(stat("fieldGoalPct", "away")), y = pct(stat("fieldGoalPct", "home"));
        double a = num(x), b = num(y);
        FrameLayout card = card(new int[] { deep(Ui.parse(away.optString("p"), Ui.S2), .035), 0xFF1A1724, 0xFF1A1724, deep(Ui.parse(home.optString("p"), Ui.S2), .035) });
        LinearLayout l = row();
        l.setPadding(Ui.dp(20), 0, Ui.dp(20), 0);
        for (boolean left : new boolean[] { true, false }) {   // (whose number it is: the crest, faint, behind it)
            ImageView mark = face((left ? away : home).optString("logo"), 380, null);
            mark.setAlpha(.1f);
            FrameLayout.LayoutParams mk = new FrameLayout.LayoutParams(Ui.dp(140), Ui.dp(140), (left ? Gravity.START : Gravity.END) | Gravity.CENTER_VERTICAL);
            card.addView(mark, mk);
        }
        l.addView(big(x, made("away", "FG"), a == b ? Ui.T1 : a > b ? reads(own[0], deep(Ui.parse(away.optString("p"), Ui.S2), .035), 7) : LESS));
        LinearLayout m = new LinearLayout(c);
        m.setOrientation(LinearLayout.VERTICAL);
        m.setGravity(Gravity.CENTER);
        m.addView(Ui.text(c, "Shooting", 22, Ui.T1, Ui.outfit700), hug());
        if (a >= 0 && b >= 0 && a + b > 0) { LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1, Ui.dp(10)); bp.topMargin = Ui.dp(10); m.addView(new Bars(c, a, b, own), bp); }
        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(0, -1, 1);
        mp.setMargins(Ui.dp(18), 0, Ui.dp(18), 0);
        l.addView(m, mp);
        l.addView(big(y, made("home", "FG"), a == b ? Ui.T1 : b > a ? reads(own[1], deep(Ui.parse(home.optString("p"), Ui.S2), .035), 7) : LESS));
        card.addView(l, new FrameLayout.LayoutParams(-1, -1));
        edge(card, 0, true);
        edge(card, 1, false);
        put(card, 98, 14);
    }
    /** The team's colour of the graph and the bars, along the card's side. */
    private void edge(FrameLayout card, int team, boolean left) {
        View e = new View(c);
        int on = deep(Ui.parse((team == 0 ? away : home).optString("p"), Ui.S2), .19);
        e.setBackgroundColor((light(own[team]) + .05) / (light(on) + .05) < 2 ? mix(own[team], 0xFFFFFFFF, .5f) : own[team]);
        card.addView(e, new FrameLayout.LayoutParams(Ui.dp(8), -1, left ? Gravity.START : Gravity.END));
    }
    private String tries(String side, String col) { return col.isEmpty() ? "" : made(side, col).replace(" of ", "/"); }
    /** "32 of 54", added up from the players' shots. */
    private String made(String side, String col) {
        JSONObject t = d.optJSONObject("box") == null ? null : d.optJSONObject("box").optJSONObject(side);
        JSONArray rows = t == null ? null : t.optJSONArray("rows"), cols = t == null ? null : t.optJSONArray("cols");
        int fg = cols == null ? 0 : at(cols, col), m = 0, n = 0;
        for (int i = 0; fg > 0 && rows != null && i < rows.length(); i++) {
            String[] v = rows.optJSONArray(i) == null ? new String[0] : rows.optJSONArray(i).optString(fg).split("-");
            if (v.length == 2) try { m += Integer.parseInt(v[0]); n += Integer.parseInt(v[1]); } catch (NumberFormatException e) { return ""; }
        }
        return n > 0 ? m + " of " + n : "";
    }
    private View big(String s, String under, int color) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.addView(new Num(c, s, 58, color), hug());
        if (!under.isEmpty()) l.addView(small(under));
        l.setLayoutParams(new LinearLayout.LayoutParams(-2, -1));
        return l;
    }
    /** Two percentages from the middle out, each on a track that is 100 long, in the teams' colours. */
    private static final class Bars extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final double a, b; private final int[] own;
        Bars(Context c, double a, double b, int[] own) { super(c); this.a = a; this.b = b; this.own = own; }
        @Override protected void onDraw(Canvas cv) {
            float w = getWidth(), h = getHeight(), r = h / 2, half = (w - Ui.dp(4)) / 2;
            p.setColor(0x24FFFFFF);
            cv.drawRoundRect(0, 0, half, h, r, r, p);
            cv.drawRoundRect(w - half, 0, w, h, r, r, p);
            p.setColor(own[0]);
            if (a > 0) cv.drawRoundRect(half - Math.max(h, (float) a / 100 * half), 0, half, h, r, r, p);
            p.setColor(own[1]);
            if (b > 0) cv.drawRoundRect(w - half, 0, w - half + Math.max(h, (float) b / 100 * half), h, r, r, p);
        }
    }

    // ---------- the scoring: the last basket on the card, then the ones before it ----------
    private int scoring(int scroll) {
        List<Basket> l = baskets(d.optJSONArray("plays"));
        if (l.isEmpty()) { say(d.optBoolean("loading") ? "Loading the scoring…" : "No points yet."); return 0; }
        Basket b = l.remove(0);
        JSONObject t = b.team.equals(home.optString("abbr")) ? home : away;
        JSONObject f = face(b.who);
        hero(t, f == null ? "" : f.optString("photo"), (b.free ? "Last points" : "Last basket") + " · " + b.clock, b.who, b.what + (b.score.isEmpty() ? "" : " · " + b.score), "+" + b.points, b.points == 1 ? "point" : "points");
        scroll = keep(l.size(), scroll, "");
        String in = b.clock.split(" ")[0];
        for (int i = scroll; i < Math.min(l.size(), scroll + shown); i++) {
            Basket p = l.get(i);
            LinearLayout r = row();
            if (i > scroll) r.setBackground(line());
            r.addView(face((p.team.equals(home.optString("abbr")) ? home : away).optString("logo"), 60, null), new LinearLayout.LayoutParams(Ui.dp(30), Ui.dp(30)));
            TextView at = Ui.line(c, p.clock.startsWith(in + " ") ? p.clock.substring(in.length() + 1) : p.clock, 17, SOFT, Ui.inter600);   // (from the quarter before: "Q2 0:31")
            Ui.tabular(at);
            at.setPadding(Ui.dp(12), 0, Ui.dp(12), 0);
            r.addView(at, new LinearLayout.LayoutParams(p.clock.startsWith(in + " ") ? Ui.dp(78) : -2, -2));
            SpannableStringBuilder s = new SpannableStringBuilder(shortName(p.who));
            int from = s.length();
            s.append("  ").append(p.what);
            TextView tx = Ui.line(c, "", 18, Ui.T1, Ui.inter650);
            s.setSpan(new ForegroundColorSpan(SOFT), from, s.length(), 0);
            s.setSpan(new Lighter(), from, s.length(), 0);
            tx.setText(s);
            r.addView(tx, new LinearLayout.LayoutParams(0, -2, 1));
            TextView worth = Ui.line(c, "+" + p.points, 20, reads(own[p.team.equals(home.optString("abbr")) ? 1 : 0], 0xFF0F0D15, 8), Ui.inter700);
            Ui.tabular(worth);
            worth.setGravity(Gravity.END);
            r.addView(worth, new LinearLayout.LayoutParams(Ui.dp(34), -2));
            TextView sc = Ui.line(c, "", 18, Ui.T1, Ui.inter600);
            SpannableStringBuilder two = new SpannableStringBuilder(p.score);   // (whose number moved: the bright one)
            int dash = p.score.indexOf('–');
            if (dash > 0) two.setSpan(new ForegroundColorSpan(0xFFB4AFC6), p.team.equals(home.optString("abbr")) ? 0 : dash, p.team.equals(home.optString("abbr")) ? dash + 1 : p.score.length(), 0);
            sc.setText(two);
            Ui.tabular(sc);
            sc.setGravity(Gravity.END);
            r.addView(sc, new LinearLayout.LayoutParams(Ui.dp(p.score.length() > 5 ? 86 : 72), -2));
            put(r, 46, i == scroll ? 10 : 0);
        }
        return scroll;
    }
    static final class Basket { String clock = "", team = "", who = "", what = "", score = ""; int points; boolean free; }
    private static final Pattern FREE = Pattern.compile("(.+?) (makes|misses) free throw (\\d) of (\\d)"), MADE = Pattern.compile("(.+?) makes (.+?)(?: \\(.*\\))?");
    /** What scored, the newest first: each basket, and a trip to the line told once ("2 of 2 free throws"). */
    static List<Basket> baskets(JSONArray ps) {
        List<Basket> out = new ArrayList<>();
        for (int i = 0; ps != null && i < ps.length(); i++) {
            JSONObject p = ps.optJSONObject(i);
            if (p == null) continue;
            Matcher m = FREE.matcher(p.optString("text"));
            Basket b = new Basket();
            b.clock = p.optString("clock"); b.team = p.optString("team"); b.score = p.optString("score");
            if (m.matches()) {
                int made = 0, n = 0;
                String score = "", of = m.group(4);
                boolean ends = false;
                for (int k = i, want = Integer.parseInt(m.group(3)); k < ps.length() && want > 0; k++) {   // (between two of them: a substitution, a rebound of the first)
                    JSONObject q = ps.optJSONObject(k);
                    if (q == null || !q.optString("clock").equals(b.clock)) break;
                    Matcher t = FREE.matcher(q.optString("text"));
                    if (!t.matches() || !t.group(1).equals(m.group(1)) || !t.group(4).equals(of) || !t.group(3).equals(String.valueOf(want))) continue;
                    if ("makes".equals(t.group(2))) { made++; if (score.isEmpty()) score = q.optString("score"); }
                    n++; want--;
                    if (want == 0) ends = true;
                }
                if (seen(out, m.group(1), b.clock, of, m.group(3))) continue;   // (told already, with the ones after it)
                if (made == 0) continue;
                b.who = m.group(1); b.free = true; b.points = made; b.score = score;
                b.what = "1".equals(of) ? "free throw" : ends && m.group(3).equals(of) ? made + " of " + of + " free throws" : made == 1 ? "free throw" : made + " free throws";
                out.add(b);
                continue;
            }
            if (!p.optBoolean("scoring")) continue;
            m = MADE.matcher(p.optString("text"));
            b.free = p.optString("text").contains("free throw");
            int worth = total(b.score);   // (the score says it best: ESPN can call a three a "29-foot jump shot")
            for (int k = i + 1; worth > 0 && k <= ps.length(); k++) {
                JSONObject q = ps.optJSONObject(k);
                if (q == null || q.optBoolean("scoring")) { worth = q == null || total(q.optString("score")) < 0 ? 0 : worth - total(q.optString("score")); break; }
            }
            boolean three = worth == 3 || worth != 2 && p.optString("text").contains("three point");
            b.points = b.free ? 1 : three ? 3 : 2;
            if (m.matches()) { b.who = m.group(1); b.what = b.free ? "free throw" : shot(m.group(2), three); }
            else b.what = p.optString("text");
            out.add(b);
        }
        return out;
    }
    private static int total(String score) { Matcher m = Pattern.compile("(\\d+)\\D+(\\d+)").matcher(score); return m.matches() ? Integer.parseInt(m.group(1)) + Integer.parseInt(m.group(2)) : -1; }
    private static boolean seen(List<Basket> out, String who, String clock, String of, String n) {
        if (n.equals(of) || out.isEmpty()) return false;
        for (int i = out.size() - 1; i >= 0 && out.get(i).clock.equals(clock); i--) if (out.get(i).free && out.get(i).who.equals(who)) return true;
        return false;
    }
    /** ESPN's "11-foot driving floating jump shot" in the words a row has room for: "11-foot floater". */
    static String shot(String s, boolean three) {
        Matcher m = Pattern.compile("(\\d+-foot) .*").matcher(s);
        String far = m.matches() ? m.group(1) + " " : "";
        if (three) return far + "3-pointer";
        if (s.contains("alley oop")) return "alley-oop";
        if (s.contains("dunk")) return "dunk";
        if (s.contains("layup")) return "layup";
        if (s.contains("tip")) return "tip-in";
        if (s.contains("hook")) return far + "hook shot";
        if (s.contains("floating")) return far + "floater";
        if (s.contains("jump")) return far + "jumper";
        return far.isEmpty() ? "2-pointer" : far + "shot";
    }
    private JSONObject face(String name) {   // (by the whole name, as the plays have it)
        for (String side : new String[] { "away", "home" }) {
            JSONObject t = d.optJSONObject("box") == null ? null : d.optJSONObject("box").optJSONObject(side), f = t == null ? null : t.optJSONObject("faces");
            if (f == null) continue;
            for (java.util.Iterator<String> it = f.keys(); it.hasNext(); ) { JSONObject x = f.optJSONObject(it.next()); if (x != null && name.equals(x.optString("name"))) return x; }
        }
        return null;
    }
    private String shortName(String name) {
        for (String side : new String[] { "away", "home" }) {
            JSONObject t = d.optJSONObject("box") == null ? null : d.optJSONObject("box").optJSONObject(side), f = t == null ? null : t.optJSONObject("faces");
            if (f == null) continue;
            for (java.util.Iterator<String> it = f.keys(); it.hasNext(); ) { String k = it.next(); JSONObject x = f.optJSONObject(k); if (x != null && name.equals(x.optString("name"))) return k; }
        }
        return name;
    }

    // ---------- the card ----------
    private void hero(JSONObject t, String photo, String over, String name, String under, String num, String unit) {
        int one = deep(Ui.parse(t.optString("p"), Ui.S2), .19), end = Ui.parse(t.optString("panel"), one);
        if (light(end) > .03) end = deep(end, .025);
        FrameLayout card = card(new int[] { one, mix(one, end, .62f), end });
        ImageView mark = face(t.optString("logo"), 380, null);   // (the crest, faint, behind the words)
        mark.setAlpha(.12f);
        FrameLayout.LayoutParams mp = new FrameLayout.LayoutParams(Ui.dp(190), Ui.dp(190), Gravity.END | Gravity.CENTER_VERTICAL);
        mp.setMarginEnd(Ui.dp(6));
        card.addView(mark, mp);
        ImageView crest = face(t.optString("logo"), 152, null);   // (where there is no photo)
        FrameLayout.LayoutParams cp = new FrameLayout.LayoutParams(Ui.dp(72), Ui.dp(72), Gravity.CENTER_VERTICAL);
        cp.setMarginStart(Ui.dp(32));
        card.addView(crest, cp);
        ImageView him = face(photo, 320, crest);
        FrameLayout.LayoutParams hp = new FrameLayout.LayoutParams(Ui.dp(160), Ui.dp(117));
        hp.setMargins(Ui.dp(-12), Ui.dp(3), 0, 0);
        card.addView(him, hp);
        LinearLayout l = row(), w = new LinearLayout(c);
        l.setPadding(Ui.dp(134), 0, Ui.dp(18), 0);
        w.setOrientation(LinearLayout.VERTICAL);
        w.setGravity(Gravity.CENTER_VERTICAL);
        w.addView(Ui.line(c, over, 15, Ui.T1, Ui.inter600), new LinearLayout.LayoutParams(-1, -2));
        TextView n = Ui.line(c, name, 26, Ui.T1, Ui.outfit700);
        fit(n, 26, 17, WIDE - 134 - 18 - 8 - 66);
        w.addView(n, new LinearLayout.LayoutParams(-1, Ui.dp(33)));
        n.setGravity(Gravity.CENTER_VERTICAL);
        TextView says = Ui.line(c, "", 16, SOFT, Ui.inter500);
        SpannableStringBuilder u = new SpannableStringBuilder(under);
        for (Matcher m = Pattern.compile("(^|· )([\\d/]+(?= )|\\d+–\\d+)").matcher(under); m.find(); ) { u.setSpan(new ForegroundColorSpan(Ui.T1), m.start(2), m.end(2), 0); u.setSpan(new android.text.style.StyleSpan(android.graphics.Typeface.BOLD), m.start(2), m.end(2), 0); }
        says.setText(u);
        w.addView(says, new LinearLayout.LayoutParams(-1, -2));
        l.addView(w, new LinearLayout.LayoutParams(0, -1, 1));
        if (!num.isEmpty()) {
            LinearLayout b = new LinearLayout(c);
            b.setOrientation(LinearLayout.VERTICAL);
            b.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
            View big = new Num(c, num, 62, reads(own[t == home ? 1 : 0], end));
            big.setTranslationX(Ui.dp(3));   // (leaning: its foot over the word's end)
            b.addView(big, hug());
            if (!unit.isEmpty()) b.addView(small(unit), hug());
            LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-2, -1);
            bp.setMarginStart(Ui.dp(8));
            l.addView(b, bp);
        }
        card.addView(l, new FrameLayout.LayoutParams(-1, -1));
        edge(card, t == home ? 1 : 0, true);
        put(card, 98, 14);
    }
    private FrameLayout card(int[] colors) {
        FrameLayout f = new FrameLayout(c);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, colors);
        g.setCornerRadius(Ui.dp(16));
        f.setBackground(g);
        f.setClipToOutline(true);
        return f;
    }
    /** A picture from the web in its place, and what stood there until it came. */
    private ImageView face(String url, int px, View until) {
        ImageView v = new ImageView(c) {
            @Override public void setImageBitmap(Bitmap b) { if (b != null) b.setHasMipMap(true); super.setImageBitmap(b); if (b != null && until != null) until.setVisibility(View.INVISIBLE); }
        };
        v.setScaleType(ImageView.ScaleType.FIT_CENTER);
        // (a crest is kept once, big enough for the card's, apart from the small ones the other panels keep by its plain address)
        boolean mark = until == null || px < 200;
        if (!url.isEmpty()) Images.load(mark ? url + "#card" : url, v, Ui.dp(mark ? 190 : 160));
        return v;
    }
    private View round(String photo, String name, int color) {
        FrameLayout f = new FrameLayout(c);
        f.setBackground(Ui.circle(0xFF2A2735));
        f.setClipToOutline(true);
        String[] w = name.split("[ .]+");
        TextView in = Ui.text(c, w.length > 1 && !w[0].isEmpty() ? w[0].substring(0, 1) + w[1].substring(0, 1) : name.isEmpty() ? "" : name.substring(0, 1), 13, Ui.T1, Ui.inter650);
        in.setGravity(Gravity.CENTER);
        f.addView(in, new FrameLayout.LayoutParams(-1, -1));
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(Ui.dp(72), Ui.dp(53), Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        lp.topMargin = Ui.dp(-3);
        f.addView(face(photo, 320, in), lp);   // (the same picture as the card's)
        View ring = new View(c);   // (in the team's colour of the graph)
        GradientDrawable g = Ui.circle(0);
        g.setStroke(Ui.dp(2), color);
        ring.setBackground(g);
        f.addView(ring, new FrameLayout.LayoutParams(-1, -1));
        return f;
    }

    // ---------- the foot ----------
    private void foot(boolean tipoff, int at) {
        box.addView(new View(c), new LinearLayout.LayoutParams(-1, 0, 1));
        LinearLayout l = row();
        if (hidden) pill(l, "Reveal score", at == 1);
        if (tipoff) pill(l, "From tip-off", at == 2);
        l.addView(new View(c), new LinearLayout.LayoutParams(0, 1, 1));
        if (at > 0) key(l, "OK", at == 1 ? "Show it" : "Watch from the start");
        else {
            if (!next.isEmpty()) key(l, "OK", tipoff || hidden ? next : "Show " + next.toLowerCase(java.util.Locale.ROOT));   // (with a button on the row there is no room for more)
            if (hidden) { if (!tipoff || next.isEmpty()) key(l, "▼", "Reveal"); }
            else if (most > 0) key(l, more > 0 ? "▼" : "▲", more == 0 ? "Back up" : one.isEmpty() ? "Earlier scores" : more + " more" + (tipoff ? "" : " " + one + (more == 1 ? "" : "s")));
        }
        box.addView(l, new LinearLayout.LayoutParams(-1, Ui.dp(24)));
    }
    private void pill(LinearLayout l, String s, boolean on) {
        TextView t = Ui.line(c, s, 15, on ? Ui.INK : Ui.T1, Ui.inter650);
        t.setGravity(Gravity.CENTER);
        t.setPadding(Ui.dp(12), 0, Ui.dp(12), 0);
        t.setBackground(Ui.round(on ? Ui.T1 : Ui.S2, 999));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -1);
        lp.setMarginEnd(Ui.dp(8));
        l.addView(t, lp);
    }
    private void key(LinearLayout l, String cap, String says) {
        TextView k = Ui.kbd(c, cap);
        k.setTextColor(Ui.T1);
        k.setBackground(Ui.round(Ui.S3, 6));
        LinearLayout.LayoutParams kp = new LinearLayout.LayoutParams(-2, -1);
        kp.setMarginStart(Ui.dp(20));
        l.addView(k, kp);
        TextView t = Ui.text(c, says, 15, SOFT, Ui.inter500);
        t.setPadding(Ui.dp(8), 0, 0, 0);
        l.addView(t);
    }

    // ---------- small things ----------
    /** A big number, exactly as tall as its digits (a line of this font is far taller than what it shows). */
    private static final class Num extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        private final String s; private final int tall;
        Num(Context c, String s, float size) { this(c, s, size, Ui.T1); }
        Num(Context c, String s, float size, int color) {
            super(c);
            this.s = s;
            p.setTypeface(Ui.barlow); p.setTextSize(Ui.dp(1) * size); p.setColor(color); p.setFontFeatureSettings("tnum");
            android.graphics.Rect r = new android.graphics.Rect();
            p.getTextBounds("0", 0, 1, r);
            tall = r.height();
            setContentDescription(s);
        }
        @Override protected void onMeasure(int w, int h) { setMeasuredDimension((int) Math.ceil(p.measureText(s)) + Ui.dp(4), tall + Ui.dp(2)); }
        @Override protected void onDraw(Canvas cv) { cv.drawText(s, Ui.dp(1), tall, p); }
    }
    /** What he did, lighter than his name (a TypefaceSpan takes a font of ours only from Android 9). */
    private static final class Lighter extends android.text.style.MetricAffectingSpan {
        @Override public void updateDrawState(android.text.TextPaint p) { p.setTypeface(Ui.inter500); }
        @Override public void updateMeasureState(android.text.TextPaint p) { p.setTypeface(Ui.inter500); }
    }
    private View small(String s) {
        TextView u = Ui.text(c, s, 15, Ui.T1, Ui.inter600);
        u.setGravity(Gravity.CENTER);
        u.setPadding(0, Ui.dp(6), 0, 0);
        return u;
    }
    private int keep(int n, int scroll, String one) {
        most = Math.max(0, n - shown);
        scroll = Math.max(0, Math.min(scroll, most));
        more = most - scroll;
        this.one = one;
        return scroll;
    }
    /** Smaller words where a long name wouldn't fit (Shai Gilgeous-Alexander). */
    static void fit(TextView t, float size, float least, int wide) {
        for (; size > least; size -= .5f) { t.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, size); if (t.getPaint().measureText(t.getText().toString()) <= Ui.dp(wide)) return; }
        t.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, least);
    }
    private void say(String s) { TextView t = Ui.text(c, s, 18, SOFT, Ui.inter500); put(t, 60, 24); }
    private static LinearLayout.LayoutParams hug() { return new LinearLayout.LayoutParams(-2, -2); }   // (a column makes its children as wide as itself otherwise)
    private LinearLayout row() { LinearLayout l = new LinearLayout(c); l.setGravity(Gravity.CENTER_VERTICAL); l.setBaselineAligned(false); return l; }
    private void put(View v, int tall, int above) { LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, Ui.dp(tall)); lp.topMargin = Ui.dp(above); box.addView(v, lp); }
    private static android.graphics.drawable.Drawable line() {
        return new android.graphics.drawable.ShapeDrawable(new android.graphics.drawable.shapes.Shape() {
            final Paint p = new Paint();
            @Override public void draw(Canvas cv, Paint paint) { p.setColor(LINE); cv.drawRect(0, 0, getWidth(), Math.max(1, Ui.dp(1)), p); }
        });
    }
    /** The team's colour, paler until it stands out on the card. */
    private static int reads(int c, int on) { return reads(c, on, 10); }
    private static int reads(int c, int on, double much) { for (int k = 0; k < 40 && (light(c) + .05) / (light(on) + .05) < much; k++) c = mix(c, 0xFFFFFFFF, .06f); return c; }
    static double light(int c) { return .2126 * lin(Color.red(c)) + .7152 * lin(Color.green(c)) + .0722 * lin(Color.blue(c)); }
    private static double lin(int v) { double x = v / 255.0; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }
    /** The colour, darker until light words read on it. */
    static int deep(int c, double most) { for (int k = 0; k < 60 && light(c) > most; k++) c = mix(c, 0xFF000000, .06f); return c; }
    static int mix(int a, int b, float t) { return Color.rgb(Math.round(Color.red(a) + (Color.red(b) - Color.red(a)) * t), Math.round(Color.green(a) + (Color.green(b) - Color.green(a)) * t), Math.round(Color.blue(a) + (Color.blue(b) - Color.blue(a)) * t)); }
}
