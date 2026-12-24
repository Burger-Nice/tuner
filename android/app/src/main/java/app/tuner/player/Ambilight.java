package app.tuner.player;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * The lights behind a Philips TV, asked from an app on that same TV (design/ui-v1/score-lights/SPEC.md). The TV answers
 * Philips' own control protocol (JointSpace, version 6) on its home network address: over https on 1926 after a one-time
 * code, or on some sets over plain http on 1925 with none. It is what Home Assistant's Philips integration speaks; this
 * follows its library (ha-philipsjs 3.3.1). Only this device's own addresses are ever asked. Blocking: call it off the
 * main thread.
 */
final class Ambilight {
    /** In words for the screen: what went wrong. */
    static final class Failed extends Exception {
        final String code;   // none (nothing answers), pair (a code is needed), pin (a wrong code), refused (anything else)
        Failed(String code, String text) { super(text); this.code = code; }
    }

    // Philips' published key for signing the code (the same in every client: it proves nothing about the user)
    private static final String SHARED = "ZmVay1EQVFOaZhwQ4Kv81ypLAZNczV9sG4KkseXWn1NEk6cXmPKO/MCa9sryslvLCFMnNe4Z4CPXzToowvhHvA==";
    private static final int CONNECT = 1500, READ = 4000;

    private final List<String> hosts;
    private final int https, http;
    String base = "", user = "", key = "";
    private Challenge challenge;
    private JSONObject device;          // the pairing under way
    private String pairKey = "", pairStamp = "";

    Ambilight() { this(own(), 1926, 1925); }
    Ambilight(List<String> hosts, int https, int http) { this.hosts = hosts; this.https = https; this.http = http; }

    /** This device, by its own names: the loopback, then its address at home (a TV may listen on that one only). */
    static List<String> own() {
        List<String> out = new ArrayList<>();
        out.add("127.0.0.1");
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) out.add(a.getHostAddress());
            }
        } catch (Exception ignored) {}
        return out;
    }

    String save() {
        try { return new JSONObject().put("base", base).put("user", user).put("key", key).toString(); } catch (Exception e) { return ""; }
    }
    /** What save() gave, kept in the TV's secure store. false when there is nothing to go on. */
    boolean load(String s) {
        try {
            JSONObject o = new JSONObject(s);
            base = o.optString("base"); user = o.optString("user"); key = o.optString("key");
            return !base.isEmpty();
        } catch (Exception e) { return false; }
    }

    // ---------- finding and pairing ----------

    /** true: the lights can be used now. false: the TV answers, and wants its code first. Failed("none"): nothing answers. */
    boolean find() throws Failed {
        // (an address at home changes: look afresh, and keep the code)
        String was = base;
        boolean locked = false;
        String lockedAt = "";
        for (String h : hosts) for (String b : new String[] { "https://" + h + ":" + https + "/6", "http://" + h + ":" + http + "/6" }) {
            Answer a;
            base = b; challenge = null;
            try { a = send("GET", "ambilight/mode", null); } catch (IOException e) { continue; }
            if (a.code == 200 && a.json().has("current")) return true;
            // (the plain port can refuse for good where the other one pairs, so https is kept over http)
            if (a.code == 401 && !locked) { locked = true; lockedAt = b; }
        }
        base = locked ? lockedAt : was;
        if (locked) return false;
        throw new Failed("none", "This TV doesn't answer about its lights");
    }

    /** Asks the TV for a code, which it shows on its screen. */
    void pairStart() throws Failed {
        byte[] id = new byte[8];
        new SecureRandom().nextBytes(id);
        try {
            device = new JSONObject().put("device_name", "Rapt").put("device_os", "Android").put("type", "native").put("id", hexOf(id)).put("app_id", "app.tuner").put("app_name", "Rapt");
            JSONObject ask = new JSONObject().put("access", new JSONObject().put("scope", new JSONArray().put("read").put("write").put("control"))).put("device", device);
            user = ""; key = ""; challenge = null;
            Answer a = send("POST", "pair/request", ask);
            JSONObject o = a.json();
            if (!"SUCCESS".equals(o.optString("error_id"))) throw new Failed("refused", "The TV didn't give a code (" + (o.optString("error_id").isEmpty() ? a.code : o.optString("error_id")) + ")");
            pairKey = o.optString("auth_key");
            pairStamp = o.optString("timestamp");
        } catch (Failed e) { throw e; } catch (IOException e) { throw new Failed("none", "The TV didn't answer"); } catch (Exception e) { throw new Failed("refused", "The TV sent something unreadable"); }
    }
    /** The code from the screen. From here on `user` and `key` open the lights. */
    void pairCode(String pin) throws Failed {
        if (device == null) throw new Failed("refused", "Ask the TV for a new code");
        try {
            JSONObject auth = new JSONObject().put("auth_appId", "1").put("auth_timestamp", pairStamp).put("auth_signature", signature(pairStamp, pin)).put("pin", pin);
            user = device.optString("id"); key = pairKey; challenge = null;
            JSONObject o = send("POST", "pair/grant", new JSONObject().put("auth", auth).put("device", device)).json();
            if ("SUCCESS".equals(o.optString("error_id"))) { device = null; return; }
            user = ""; key = "";
            throw new Failed("pin", "That code didn't match");
        } catch (Failed e) { throw e; } catch (Exception e) { user = ""; key = ""; throw new Failed("none", "The TV didn't answer"); }
    }

    // ---------- the flash ----------

    interface Nap { void ms(long n) throws InterruptedException; }

    /** One pulse a point in two colours in turn, then the lights go back to what they were doing. */
    void flash(int points, int one, int two) throws Failed { flash(points, one, two, Thread::sleep); }
    void flash(int points, int one, int two, Nap nap) throws Failed {
        JSONObject before = null;
        boolean ours = false;
        try {
            Answer a = send("GET", "ambilight/currentconfiguration", null);
            if (a.code == 401) throw new Failed("pair", "The TV wants its code again");
            if (a.code == 200) before = a.json();
            for (int i = 0; i < points; i++) {
                int c = i % 2 == 0 ? one : two;
                long t = System.nanoTime();
                ours = true;   // (also when only the answer went missing)
                must(send("POST", "ambilight/cached", colour(c)));
                if (i == 0) must(send("POST", "ambilight/mode", new JSONObject().put("current", "manual")));
                rest(nap, Cheer.PULSE * 6 / 10, t);
                must(send("POST", "ambilight/cached", colour(Cheer.dim(c, 0.12))));
                rest(nap, Cheer.PULSE, t);
            }
        } catch (Failed e) { throw e;
        } catch (InterruptedException e) { Thread.currentThread().interrupt();
        } catch (IOException e) { throw new Failed("none", "The TV's lights didn't answer");
        } catch (Exception e) { throw new Failed("refused", "The TV sent something unreadable");
        } finally { if (ours) giveBack(before); }
    }
    private static void rest(Nap nap, long until, long since) throws InterruptedException {
        long left = until - (System.nanoTime() - since) / 1000000;
        if (left > 0) nap.ms(left);
    }
    private static void must(Answer a) throws Failed {
        if (a.code == 401) throw new Failed("pair", "The TV wants its code again");
        if (a.code != 200) throw new Failed("refused", "The TV refused (" + a.code + ")");
    }
    /** Android sets can ignore "internal" (follow the picture) and act on a mode they don't know (ha-philipsjs' finding). */
    private void giveBack(JSONObject before) {
        for (int go = 0; go < 2; go++) try {
            send("POST", "ambilight/mode", new JSONObject().put("current", "internal"));
            if (!"internal".equals(send("GET", "ambilight/mode", null).json().optString("current"))) send("POST", "ambilight/mode", new JSONObject().put("current", "internal_invalid"));
            // following the picture is what "internal" does; any other style he had (a lounge light, off) is set again
            String style = before == null ? "" : before.optString("styleName");
            if (!style.isEmpty() && !"FOLLOW_VIDEO".equals(style)) send("POST", "ambilight/currentconfiguration", before);
            return;
        } catch (Exception ignored) {}   // (once more: the lights must not stay in the team's colours)
    }
    private static JSONObject colour(int c) throws Exception { return new JSONObject().put("r", c >> 16 & 255).put("g", c >> 8 & 255).put("b", c & 255); }

    // ---------- one request ----------

    static final class Answer {
        final int code; final String text;
        Answer(int code, String text) { this.code = code; this.text = text; }
        JSONObject json() { try { return new JSONObject(text); } catch (Exception e) { return new JSONObject(); } }
    }
    private Answer send(String method, String path, JSONObject body) throws IOException {
        for (int go = 0; ; go++) {
            HttpURLConnection c = (HttpURLConnection) new URL(base + "/" + path).openConnection(java.net.Proxy.NO_PROXY);
            // the TV signs its own certificate, and the address is always this device itself (own())
            if (c instanceof HttpsURLConnection) { ((HttpsURLConnection) c).setSSLSocketFactory(Self.ssl().getSocketFactory()); ((HttpsURLConnection) c).setHostnameVerifier((h, s) -> true); }
            c.setRequestMethod(method);
            c.setConnectTimeout(CONNECT);
            c.setReadTimeout(READ);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            if (challenge != null && !user.isEmpty()) c.setRequestProperty("Authorization", challenge.answer(user, key, method, new URL(base + "/" + path).getPath()));
            if (body != null) {
                byte[] b = body.toString().getBytes(StandardCharsets.UTF_8);
                c.setRequestProperty("Content-Type", "application/json");
                c.setDoOutput(true);
                c.getOutputStream().write(b);
            }
            int code = c.getResponseCode();
            String text = "";
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in != null) try (InputStream i = in) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] buf = new byte[4096]; int n; while ((n = i.read(buf)) > 0) o.write(buf, 0, n); text = o.toString("UTF-8"); }
            if (code == 401 && go == 0 && !user.isEmpty()) {
                Challenge got = Challenge.from(c.getHeaderField("WWW-Authenticate"));
                if (got != null) { challenge = got; continue; }
            }
            return new Answer(code, text);
        }
    }
    /** Made on first use: an app that never touches the lights never makes it. */
    private static final class Self {
        private static SSLContext ctx;
        static synchronized SSLContext ssl() throws IOException {
            if (ctx != null) return ctx;
            try {
                SSLContext x = SSLContext.getInstance("TLS");
                x.init(null, new TrustManager[] { new X509TrustManager() {
                    @Override public void checkClientTrusted(X509Certificate[] c, String a) {}
                    @Override public void checkServerTrusted(X509Certificate[] c, String a) {}
                    @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                } }, new SecureRandom());
                return ctx = x;
            } catch (Exception e) { throw new IOException("tls"); }
        }
    }

    /** HTTP digest sign-in (RFC 7616, MD5 or SHA-256), kept from one request to the next so each needs one trip. */
    static final class Challenge {
        private static final Pattern PART = Pattern.compile("(\\w+)\\s*=\\s*(?:\"([^\"]*)\"|([^\\s,]+))");
        String realm = "", nonce = "", opaque, algorithm = "MD5";
        boolean qop;
        private int count;
        static Challenge from(String header) {
            if (header == null || !header.regionMatches(true, 0, "Digest ", 0, 7)) return null;
            Challenge c = new Challenge();
            Matcher m = PART.matcher(header.substring(7));
            while (m.find()) {
                String v = m.group(2) != null ? m.group(2) : m.group(3);
                switch (m.group(1).toLowerCase(java.util.Locale.ROOT)) {
                    case "realm": c.realm = v; break;
                    case "nonce": c.nonce = v; break;
                    case "opaque": c.opaque = v; break;
                    case "algorithm": c.algorithm = v; break;
                    case "qop": for (String q : v.split(",")) c.qop |= "auth".equals(q.trim()); break;
                    default:
                }
            }
            return c.nonce.isEmpty() ? null : c;
        }
        String answer(String user, String key, String method, String path) {
            byte[] b = new byte[8];
            new SecureRandom().nextBytes(b);
            return answer(user, key, method, path, hexOf(b), ++count);
        }
        String answer(String user, String key, String method, String path, String cnonce, int n) {
            String nc = String.format(java.util.Locale.ROOT, "%08x", n);
            String a1 = hash(user + ":" + realm + ":" + key), a2 = hash(method + ":" + path);
            String r = hash(qop ? a1 + ":" + nonce + ":" + nc + ":" + cnonce + ":auth:" + a2 : a1 + ":" + nonce + ":" + a2);
            return "Digest username=\"" + user + "\", realm=\"" + realm + "\", nonce=\"" + nonce + "\", uri=\"" + path + "\", response=\"" + r + "\", algorithm=" + algorithm
                    + (opaque == null ? "" : ", opaque=\"" + opaque + "\"") + (qop ? ", qop=auth, nc=" + nc + ", cnonce=\"" + cnonce + "\"" : "");
        }
        private String hash(String s) {
            try { return hexOf(MessageDigest.getInstance(algorithm.toUpperCase(java.util.Locale.ROOT).startsWith("SHA-256") ? "SHA-256" : "MD5").digest(s.getBytes(StandardCharsets.UTF_8))); } catch (Exception e) { return ""; }
        }
    }
    static String signature(String stamp, String pin) throws Exception {
        Mac m = Mac.getInstance("HmacSHA1");
        m.init(new SecretKeySpec(java.util.Base64.getDecoder().decode(SHARED), "HmacSHA1"));
        m.update(stamp.getBytes(StandardCharsets.UTF_8));
        return java.util.Base64.getEncoder().encodeToString(m.doFinal(pin.getBytes(StandardCharsets.UTF_8)));
    }
    static String hexOf(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format(java.util.Locale.ROOT, "%02x", x)); return s.toString(); }
}
