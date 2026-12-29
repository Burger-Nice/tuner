package app.tuner.player;

import static org.junit.Assert.*;

import org.junit.Test;

/** Signing in to a Philips TV's lights, the parts with no network: checked against RFC 7616's own example and ha-philipsjs 3.3.1. */
public class AmbilightTest {
    @Test public void digestAsInTheStandard() {
        for (String[] x : new String[][] { { "MD5", "8ca523f5e9506fed4657c9700eebdbec" }, { "SHA-256", "753927fa0e85d155564e2e272a28d1802ca10daf4496794697cf8db5856cb6c1" } }) {
            Ambilight.Challenge c = Ambilight.Challenge.from("Digest realm=\"http-auth@example.org\", qop=\"auth, auth-int\", algorithm=" + x[0] + ", nonce=\"7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v\", opaque=\"FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS\"");
            String a = c.answer("Mufasa", "Circle of Life", "GET", "/dir/index.html", "f2/wE4q74E6zIJEtWaHKaf5wv/H5QzzpXusqGemxURZJ", 1);
            assertTrue(a, a.contains("response=\"" + x[1] + "\""));
        }
        assertNull(Ambilight.Challenge.from("Basic realm=\"x\""));
        assertNull(Ambilight.Challenge.from(null));
    }
    @Test public void theCodeIsSigned() throws Exception {
        assertEquals("Bs0zppuQ1CYNberfL801tznnqhY=", Ambilight.signature("1766600000", "2468"));
    }
    @Test public void aColourAsTheTvsOwnStyle() throws Exception {
        assertArrayEquals(new int[] { 0, 255, 255 }, Ambilight.hsv(0xFF0000));
        assertArrayEquals(new int[] { 85, 255, 255 }, Ambilight.hsv(0x00FF00));
        assertArrayEquals(new int[] { 170, 255, 255 }, Ambilight.hsv(0x0000FF));
        assertArrayEquals(new int[] { 0, 0, 255 }, Ambilight.hsv(0xFFFFFF));
    }
}
