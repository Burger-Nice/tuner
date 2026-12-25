package app.tuner.player;

import static org.junit.Assert.*;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** Which of the file's own subtitles go on before a download (the same cases as tests/hostkit-test.js). */
public class OwnSubTest {
    private static final List<String> HIS = Arrays.asList("en", "is");
    private static OwnSub t(String lang, String title) { return new OwnSub(lang, title, false, false, null, 0); }
    private static OwnSub first(OwnSub... l) { return OwnSub.first(Arrays.asList(l), HIS, false); }

    @Test public void englishThenHisOthers() {
        OwnSub is = t("is", null), en = t("en", null);
        assertSame(en, first(is, en));
        assertSame(is, first(t("fr", null), is));
        assertNull(first(t("fr", null)));
        assertNull(OwnSub.first(Collections.emptyList(), HIS, false));
    }
    @Test public void aRegionIsTheSameLanguage() {
        OwnSub us = t("en-us", null), br = t("pt-br", null), pt = t("pt", null);
        assertSame(us, first(us));
        assertSame(br, OwnSub.in(Arrays.asList(pt, br), "pt-br", false));
        assertSame(pt, OwnSub.in(Arrays.asList(pt, br), "pt", false));
        assertSame(us, OwnSub.in(Collections.singletonList(us), "en", false));
        assertEquals("no", t("nb", null).lang);
    }
    @Test public void aTrackThatDoesntSay() {
        OwnSub und = t("und", null), none = t(null, "Subtitles"), named = t("und", "English SDH"), french = t("", "Français");
        assertSame(und, first(und));
        assertSame(none, first(none));
        assertSame(named, first(und, named));
        assertNull(first(french));
        OwnSub is = t("is", null);
        assertSame(is, first(und, is));
    }
    @Test public void forcedAndSounds() {
        OwnSub forced = new OwnSub("en", null, true, false, null, 0), byTitle = t("en", "Forced"), sdh = t("en", "SDH"), plain = t("en", null);
        assertNull(first(forced, byTitle));
        assertSame(plain, first(forced, sdh, plain));
        assertSame(sdh, first(forced, sdh));
        assertSame(sdh, OwnSub.first(Arrays.asList(plain, sdh), HIS, true));
    }
}
