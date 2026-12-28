package app.tuner.player;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Ambilight for the app and the player: one at a time, off the main thread, answered on it. The code the TV gave is kept in
 * the secure store (Secret) under "lights"; it opens this TV only and never leaves it.
 */
final class Lights {
    /** state: ok, or what went wrong (Ambilight.Failed's codes); text: in words. */
    interface Told { void told(String state, String text); }
    private interface Job { void run() throws Exception; }

    private static final ExecutorService ONE = Executors.newSingleThreadExecutor();
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final AtomicBoolean flashing = new AtomicBoolean();
    private static Ambilight tv;   // (only touched on ONE)

    private Lights() {}

    private static void go(Told t, Job j) {
        ONE.execute(() -> {
            String state = "ok", text = "";
            try { j.run(); }
            catch (Ambilight.Failed e) { state = e.code; text = e.getMessage(); }
            catch (Throwable e) { state = "refused"; text = "The lights didn't work (" + e.getClass().getSimpleName() + ")"; }
            final String s = state, x = text;
            MAIN.post(() -> t.told(s, x));
        });
    }
    private static Ambilight kept(Context c) {
        if (tv == null) {
            tv = new Ambilight();
            try { String s = Secret.get(c, "lights"); if (s != null) tv.load(s); } catch (Exception ignored) {}
        }
        return tv;
    }

    /** ok: ready. pair: the TV wants its code first. none: nothing answers. */
    static void find(Context c, Told t) {
        go(t, () -> {
            Ambilight a = kept(c);
            if (!a.find()) throw new Ambilight.Failed("pair", "The TV wants its code first");
            Secret.set(c, "lights", a.save());
        });
    }
    /** The TV shows its code, in a box of its own that takes the remote: PhonePage is where it is typed. */
    static void pair(Context c, Told t) { go(t, () -> { Ambilight a = kept(c); if (a.base.isEmpty()) a.find(); a.pairStart(); }); }
    static void code(Context c, String pin, Told t) {
        go(t, () -> {
            Ambilight a = kept(c);
            a.pairCode(pin);
            Secret.set(c, "lights", a.save());
        });
    }
    /** The colours, held long, in one way of asking (Ambilight.WAYS): Account asks whether the wall showed them. */
    static void show(Context c, int way, int one, int two, Told t) {
        if (!flashing.compareAndSet(false, true)) { t.told("busy", ""); return; }
        go((s, x) -> { flashing.set(false); t.told(s, x); }, () -> { Ambilight a = kept(c); try { again(c, a, () -> a.show(way, one, two, Thread::sleep)); } finally { facts = a.facts.toString(); } });
    }
    /** The way that was seen on the wall: the games use it. */
    static void keep(Context c, int way, boolean slow, Told t) { go(t, () -> { Ambilight a = kept(c); a.way = Math.max(0, Math.min(Ambilight.WAYS - 1, way)); a.slow = slow; Secret.set(c, "lights", a.save()); }); }
    /** What the TV answered to the last show(), as JSON. */
    static volatile String facts = "{}";
    static void flash(Context c, int points, int one, int two, Told t) {
        if (!flashing.compareAndSet(false, true)) { t.told("busy", ""); return; }   // (one is still on: two baskets in two seconds are one flash)
        go((s, x) -> { flashing.set(false); t.told(s, x); }, () -> {
            Ambilight a = kept(c);
            if (a.base.isEmpty()) throw new Ambilight.Failed("none", "The lights aren't set up");
            again(c, a, () -> a.flash(points, one, two));
        });
    }
    /** Its address at home can be another one today: after no answer, look once more for the next time. */
    private static void again(Context c, Ambilight a, Job j) throws Exception {
        try { j.run(); }
        catch (Ambilight.Failed e) {
            if ("none".equals(e.code)) try { if (a.find()) Secret.set(c, "lights", a.save()); } catch (Exception ignored) {}
            throw e;
        }
    }
}
