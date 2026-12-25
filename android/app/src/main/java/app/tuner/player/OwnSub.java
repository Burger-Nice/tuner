package app.tuner.player;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * One subtitle track of the file's own, and which of them to show (the owner's rule, 25 Dec 2026: the file's own before
 * any download, because they were made for its sound). app/tv/js/hostkit.js fileSub() is the same rule for Windows and
 * the iPhone. Plain Java, tested by OwnSubTest.
 */
final class OwnSub {
    /** The language as the file has it, normalised ("pt-br"), and without its region ("pt"); "" when it says none. */
    final String code, lang;
    final boolean forced, sounds;
    /** The title names a language although the track itself has none: that isn't "doesn't say". */
    private final boolean named;
    /** Where it is, for the player (a Tracks.Group and the track in it). */
    final Object group;
    final int index;

    OwnSub(String code, String title, boolean forced, boolean sounds, Object group, int index) {
        String c = code == null ? "" : code.trim().toLowerCase(Locale.ROOT);
        if (c.equals("und") || c.equals("unk") || c.equals("mis")) c = "";
        String t = title == null ? "" : title.toLowerCase(Locale.ROOT);
        this.code = c;
        this.named = c.isEmpty() && !titleLang(t).isEmpty();
        this.lang = c.isEmpty() ? titleLang(t) : base(c);
        this.forced = forced || has(t, "forced");
        this.sounds = sounds || has(t, "sdh") || has(t, "hi") || has(t, "cc") || t.contains("hearing");
        this.group = group;
        this.index = index;
    }

    /** "en-us" -> "en"; the two written Norwegians are Norwegian. */
    static String base(String code) {
        String b = code.split("[-_]")[0];
        return b.equals("nb") || b.equals("nn") ? "no" : b;
    }
    private static boolean has(String text, String word) {
        for (String w : text.split("[^\\p{L}]+")) if (w.equals(word)) return true;
        return false;
    }
    private static final Map<String, String> TITLES = new HashMap<>();
    static {
        for (String iso : Locale.getISOLanguages()) TITLES.put(new Locale(iso).getDisplayLanguage(Locale.ENGLISH).toLowerCase(Locale.ROOT), iso);
        String[] own = { "íslenska", "is", "español", "es", "castellano", "es", "português", "pt", "nederlands", "nl", "deutsch", "de",
                "français", "fr", "italiano", "it", "svenska", "sv", "norsk", "no", "dansk", "da", "suomi", "fi", "polski", "pl", "türkçe", "tr" };
        for (int i = 0; i < own.length; i += 2) TITLES.put(own[i], own[i + 1]);
    }
    /** The language a title names ("english sdh" -> "en"), or "". */
    static String titleLang(String title) {
        if (has(title, "english") || has(title, "eng")) return "en";
        for (String w : title.split("[^\\p{L}]+")) { String iso = w.length() < 4 ? null : TITLES.get(w); if (iso != null) return base(iso); }
        return "";
    }

    /** The full (not forced) track to show: the first of langs the file has, else one that doesn't say its language; null: none. */
    static OwnSub first(List<OwnSub> all, List<String> langs, boolean sounds) {
        for (String l : langs) { OwnSub hit = in(all, l, sounds); if (hit != null) return hit; }
        return best(all, sounds, o -> o.lang.isEmpty() && !o.named);
    }
    /** The full track in just that language (the exact region first), or null. */
    static OwnSub in(List<OwnSub> all, String lang, boolean sounds) {
        if (lang == null || lang.isEmpty()) return null;
        String l = lang.toLowerCase(Locale.ROOT);
        OwnSub exact = l.equals(base(l)) ? null : best(all, sounds, o -> o.code.equals(l));
        return exact != null ? exact : best(all, sounds, o -> o.lang.equals(base(l)));
    }
    private interface Test { boolean ok(OwnSub o); }
    private static OwnSub best(List<OwnSub> all, boolean sounds, Test t) {
        OwnSub any = null;
        for (OwnSub o : all) if (!o.forced && t.ok(o)) { if (o.sounds == sounds) return o; if (any == null) any = o; }
        return any;
    }
}
