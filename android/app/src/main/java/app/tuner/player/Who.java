package app.tuner.player;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.graphics.Bitmap;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.SystemClock;
import android.util.Base64;
import android.view.Gravity;
import android.view.PixelCopy;
import android.view.SurfaceView;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;

/**
 * Who is that? on the TV (design/ui-v1/who/SPEC.md): a film or an episode paused, its picture is copied (PixelCopy: the
 * video plane, without the controls), FaceReader finds the faces, and the app's page, which knows the cast, says whose they
 * are (app/tv/js/who/tv.js). The names stand by the faces while the controls are up. ▼ Options › Who is that? is the cast,
 * the ones in the picture first; it works also where the TV keeps its picture to itself.
 */
final class Who {
    private static final int W = 1920, H = 1080;
    private static final long REST = 600, IDLE = 45000;
    private final PlayerActivity a;
    private final FrameLayout tags;
    private final Handler main = new Handler(Looper.getMainLooper());
    private Messenger reader;
    private boolean bound, broken;       // broken: the engine can't run on this TV; not asked again in this play
    private int crashes, serial, look;   // look: the pause being looked at (0: none)
    private final android.util.SparseArray<JSObject> asked = new android.util.SparseArray<>();
    private final List<Message> later = new ArrayList<>();
    private JSONArray named = new JSONArray(), seen;   // seen: every face in the picture, named or not
    private JSONObject cast;
    private ListPanel panel;
    private String step = "";
    private boolean bareSaid;
    private boolean bare;   // there is no cast list for this one
    private boolean trying;   // another moment was asked for from the cast: those rows stay while it is looked at
    private boolean full;     // the whole cast was asked for, not only who is in the picture
    private boolean guests, noPicture, auto = true, byHand;   // byHand: the setting is off, but the cast was opened on a paused picture
    private final View.OnLayoutChangeListener moved;   // the picture went beside the list, or back: the names go with it
    private String state = "";           // for the emulator test
    private final List<int[]> stands = new ArrayList<>();   // the names on the picture, left to right: which of named, its middle
    private int picked = -1;             // the one of them with the focus (of named)

    private final Messenger answers = new Messenger(new Handler(Looper.getMainLooper(), (m) -> { answer(m); return true; }));
    private final Runnable rest = this::unbind;
    private final ServiceConnection link = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName n, IBinder b) { reader = new Messenger(b); for (Message m : later) post(m); later.clear(); }
        @Override public void onServiceDisconnected(ComponentName n) { reader = null; if (++crashes >= 2) broken = true; unbind(); }
    };

    Who(PlayerActivity a, FrameLayout root) {
        this.a = a;
        tags = new FrameLayout(a);
        tags.setVisibility(View.GONE);
        moved = (v, l, t, r, b, ol, ot, or, ob) -> { if (l != ol || t != ot || r != or || b != ob) main.post(this::draw); };
        root.addView(tags, a.overlayBase() + 3, new FrameLayout.LayoutParams(-1, -1));   // (over the dim and the scrims, under the controls)
    }

    // ---------- the engine ----------
    private boolean bind() {
        if (broken) return false;
        main.removeCallbacks(rest);
        main.postDelayed(rest, IDLE);
        if (bound) return true;
        // (waived priority: when memory is short this process goes first, never the app's page behind the player)
        try { bound = a.getApplicationContext().bindService(new Intent(a, FaceReader.class), link, Context.BIND_AUTO_CREATE | Context.BIND_WAIVE_PRIORITY); } catch (RuntimeException e) { bound = false; }
        if (!bound) broken = true;
        return bound;
    }
    private void unbind() {
        main.removeCallbacks(rest);
        if (bound) { bound = false; try { a.getApplicationContext().unbindService(link); } catch (IllegalArgumentException ignored) {} }
        reader = null;
        later.clear();
        for (int i = 0; i < asked.size(); i++) { JSObject e = asked.valueAt(i); e.put("trouble", "ended"); TunerPlayerPlugin.emit(e); }
        asked.clear();
    }
    private void ask(Bundle d, JSObject event) {
        int id = ++serial;
        Message m = Message.obtain(null, id);
        m.setData(d);
        m.replyTo = answers;
        if (!bind()) { event.put("trouble", "no engine"); TunerPlayerPlugin.emit(event); return; }
        asked.put(id, event);
        if (reader == null) later.add(m); else post(m);
    }
    private void post(Message m) { try { reader.send(m); } catch (Exception e) { unbind(); } }
    private void answer(Message m) {
        JSObject e = asked.get(m.what);
        if (e == null) return;
        asked.remove(m.what);
        main.removeCallbacks(rest);
        main.postDelayed(rest, IDLE);
        Bundle d = m.getData();
        float[] at = d.getFloatArray("at"), vecs = d.getFloatArray("vecs");
        if (at == null) { e.put("trouble", d.getString("trouble", "")); state = "trouble " + d.getString("trouble", ""); }
        else {
            JSArray l = new JSArray();
            for (int i = 0; i < at.length / 5; i++) {
                JSObject f = new JSObject();
                JSArray box = new JSArray();
                try { for (int k = 0; k < 4; k++) box.put((double) at[5 * i + k]); } catch (JSONException ignored) {}
                f.put("box", box);
                f.put("h", (double) at[5 * i + 4]);
                ByteBuffer b = ByteBuffer.allocate(512).order(ByteOrder.LITTLE_ENDIAN);
                for (int k = 0; k < 128; k++) b.putFloat(vecs[128 * i + k]);
                f.put("vec", Base64.encodeToString(b.array(), Base64.NO_WRAP));
                l.put(f);
            }
            e.put("faces", l);
            if ("who-faces".equals(e.getString("type"))) { state = "faces " + l.length(); if (e.optInt("look") == look && l.length() == 0) step("none"); }
        }
        if (at == null && "who-faces".equals(e.getString("type")) && e.optInt("look") == look) step("");
        TunerPlayerPlugin.emit(e);
    }

    // ---------- nothing given away by itself (SPEC, No spoilers) ----------
    // who somebody plays, and a face it isn't sure of, only once asked for: one person at a time, while this title plays.
    // Windows and the iPhone have the same two lists in app/tv/js/who/asked.js.
    private final java.util.Set<String> parts = new java.util.HashSet<>(), guesses = new java.util.HashSet<>();
    /** Another film or episode: everything is hidden again. */
    void fresh() { gone(); parts.clear(); guesses.clear(); }
    /** A guess nobody has asked to see (o: one of named). */
    private boolean hidden(JSONObject o) { return !o.optBoolean("sure") && !guesses.contains(o.optString("key")); }
    private String part(JSONObject o) { return parts.contains(o.optString("key")) && !o.optString("role").isEmpty() ? "as " + o.optString("role") : ""; }   // ("as": the same place says who they are where nobody wrote down the part)
    private JSONObject namedAt(String key) { for (int i = 0; key != null && i < named.length(); i++) if (key.equals(named.optJSONObject(i).optString("key"))) return named.optJSONObject(i); return null; }
    /** The name in the focus is a guess still to be asked for. */
    boolean pickedHidden() { JSONObject o = namedAt(pickedKey()); return o != null && hidden(o); }
    /** Who the name in the focus plays can be asked for (▲). */
    boolean pickedPart() { JSONObject o = namedAt(pickedKey()); return o != null && !hidden(o) && !o.optString("role").isEmpty(); }
    /** Who they play is shown: the same key puts it away again. */
    boolean pickedShown() { return parts.contains(pickedKey()); }
    void showPart() { if (pickedPart()) { turn(pickedKey()); draw(); a.hintsChanged(); } }
    private void turn(String key) { if (!parts.remove(key)) parts.add(key); }
    private void guess(String key) { guesses.add(key); fill(); draw(); a.hintsChanged(); }

    // ---------- the paused picture ----------
    private final Runnable grab = this::grab;
    /** The picture stands still, or stands somewhere else now. */
    void paused() {
        clear();
        look = ++serial;
        Object[] k = returning ? kept : null;
        returning = false;
        if (k == null) { step = auto || trying ? "look" : ""; button(); draw(); fill(); main.postDelayed(grab, REST); return; }
        byHand = !auto;
        kept = null;   // (back where he paused: what was found there is known, nothing is looked at again)
        named = (JSONArray) k[0]; seen = (JSONArray) k[1]; step = (String) k[2]; still = (Bitmap) k[3];
        button(); draw(); fill();
    }
    void gone() { returning = false; kept = null; clear(); draw(); a.whoButton(null); fill(); }
    private void button() { a.whoButton(bareSaid && named.length() == 0 ? null : named.length() > 0 ? "Who is that?" : "look".equals(step) ? "Finding names…" : bare && !step.isEmpty() ? "No cast list" : "none".equals(step) ? "No clear face · Try nearby" : "some".equals(step) ? "Nobody recognised · Try nearby" : "Who is that?"); }
    private String want;   // whose page he came back from: their name takes the focus
    void returned(String key) {
        boolean same = left != null && left.id.equals(a.whoItem()) && Math.abs(left.at - a.whoAt()) < 1500;
        if (same) { kept = left.found; returning = true; parts.addAll(left.parts); guesses.addAll(left.guesses); }   // (what was found there is known: the names stand in the first picture)
        left = null;
        want = key;
        paused();
        onto();
        main.postDelayed(() -> { draw(); onto(); }, 250);   // (the picture may take its place a moment after it is there)
    }
    /** The paused moment somebody's page was opened from; the player closes for the page, so it is kept here for Back. */
    private static final class Left { String id; long at; Object[] found; java.util.Set<String> parts, guesses; }
    private static Left left;
    private void leave() {
        left = null;
        boolean moved = pausedAt >= 0 && kept != null;
        Object[] found = moved ? kept : new Object[] { named, seen, step, still };
        if (!"some".equals(found[2]) || ((JSONArray) found[0]).length() == 0) return;   // (not all looked at yet: it looks again)
        left = new Left();
        left.id = a.whoItem(); left.at = moved ? pausedAt : a.whoAt(); left.found = found;
        left.parts = new java.util.HashSet<>(parts); left.guesses = new java.util.HashSet<>(guesses);
    }
    void touched() { want = null; }
    private void onto() {
        if (want == null || panel != null) return;
        for (int[] s : stands) if (want.equals(named.optJSONObject(s[0]).optString("key"))) { picked = s[0]; want = null; a.whoOnto(); draw(); return; }
    }
    /** What became of the picture: "look" being looked at, "none" no faces, "some" faces and all of the cast compared, "" not looked at. */
    private void step(String s) { step = s; button(); fill(); }
    private Bitmap still;   // the paused picture, half its size: the face it asks about is cut from it for the list
    private Bitmap cut(JSONArray b) {
        if (still == null || b == null || b.length() < 4) return null;
        int w = still.getWidth(), h = still.getHeight(), s = Math.min(h, Math.max(24, (int) (1.5 * Math.max(b.optDouble(2) * w, b.optDouble(3) * h))));
        int x = Math.max(0, Math.min(w - s, (int) ((b.optDouble(0) + b.optDouble(2) / 2) * w - s / 2f))), y = Math.max(0, Math.min(h - s, (int) ((b.optDouble(1) + b.optDouble(3) / 2) * h - s / 2f)));
        return Bitmap.createBitmap(still, x, y, s, s);
    }
    private void clear() {
        still = null;
        main.removeCallbacks(grab);
        step = "";
        look = 0;
        byHand = bare = bareSaid = false;
        named = new JSONArray();
        stands.clear();
        picked = -1;
        tags.removeAllViews();
        tags.setVisibility(View.GONE);
    }
    private void grab() {
        final int me = look;
        View v = a.pictureView();
        if (me == 0 || !(auto || byHand || trying)) return;
        if (broken || !(v instanceof SurfaceView)) { noPicture = !broken; step(""); return; }
        step("look");
        final Bitmap pic = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        final long t0 = SystemClock.elapsedRealtime();
        try {
            PixelCopy.request((SurfaceView) v, pic, (code) -> {
                boolean flat = code == PixelCopy.SUCCESS && ClockTest.flat(pic);
                if (look != me || code != PixelCopy.SUCCESS || flat) {
                    pic.recycle();
                    if (look == me) { noPicture = code != PixelCopy.SUCCESS || noPicture; step(code == PixelCopy.SUCCESS ? "none" : ""); state = code != PixelCopy.SUCCESS ? "refused " + code : "flat"; tell(me, state); }
                    return;
                }
                noPicture = false;
                still = Bitmap.createScaledBitmap(pic, W / 2, H / 2, true);
                state = "copied " + (SystemClock.elapsedRealtime() - t0) + " ms";
                JSObject e = a.event("who-faces");
                e.put("look", me);
                Bundle d = new Bundle();
                d.putParcelable("pic", pic);   // (travels as shared memory; the reader frees its side)
                ask(d, e);
            }, main);
        } catch (IllegalArgumentException e) { pic.recycle(); noPicture = true; step(""); }
    }
    private void tell(int me, String trouble) { JSObject e = a.event("who-faces"); e.put("look", me); e.put("trouble", trouble); TunerPlayerPlugin.emit(e); }

    // ---------- what the app's page says ----------
    void command(JSONObject o) {
        switch (o.optString("do")) {
            case "photo": { JSObject e = a.event("who-photo"); e.put("id", o.optInt("id")); Bundle d = new Bundle(); d.putString("url", o.optString("url")); ask(d, e); break; }
            case "names": if (o.optInt("look") == look && look != 0) { String had = pickedKey(); boolean hadNames = named.length() > 0; named = o.optJSONArray("list") == null ? new JSONArray() : o.optJSONArray("list"); picked = -1; for (int i = 0; had != null && i < named.length(); i++) if (had.equals(named.optJSONObject(i).optString("key"))) picked = i; if (o.optBoolean("done")) step = "some"; seen = o.optJSONArray("faces"); if (trying && !hadNames && named.length() > 0 && (seen == null || named.length() >= seen.length())) touched = false; draw(); button(); fill(); onto(); } break;   // (a face still without a name: the focus stays on the other moments)
            case "nocast": if (o.optInt("look") == look && look != 0) { bare = true; button(); final int me = look; main.postDelayed(() -> { if (look == me && bare) { bareSaid = true; a.whoButton(null); } }, 6000); } break;   // (said, and then out of the way)
            case "cast": cast = o; fill(); break;
            case "rest": unbind(); break;
            case "open": open(); break;   // (the emulator test; people come from Options)
            case "say": { JSObject e = a.event("who-state"); e.put("state", state); e.put("shown", shown()); e.put("at", a.whoAt()); e.put("look", look); e.put("step", step); TunerPlayerPlugin.emit(e); break; }   // (the emulator test)
            case "auto": auto = o.optBoolean("on", true); break;   // (Account: Who is that? on pause)
        }
    }

    /** The names, each with a line to its face, inside the safe area and clear of the title block and the buttons, or of the
     *  cast beside them. A name goes under its face, else over it, else beside it, and for a face that fills the picture low
     *  on it (the chin); else further off on a longer line. Never on somebody else's face or another name: without room the
     *  parts go first, and then the name is left to the list. Windows' rule is the same (app/desktop/who.js places). */
    void draw() {
        tags.removeAllViews();
        stands.clear();
        boolean list = panel != null && a.isOpen(panel), on = named.length() > 0 && (list || a.controlsUp() && !a.panelOpen());
        tags.setVisibility(on ? View.VISIBLE : View.GONE);
        a.whoClear(look != 0 && (auto || byHand) && !list && a.controlsUp() && !a.panelOpen());   // (bright from the start: he is looking at a face)
        if (list) { tags.animate().cancel(); tags.setAlpha(1); }
        int left = Ui.dp(list ? 48 + WIDE + 16 : 48);
        if (on && !place(true, list, left)) { tags.removeAllViews(); stands.clear(); place(false, list, left); }
        a.subtitles(!list && !(on && covers));   // (a pause is for reading a line too; the list's keys stand where it does)
        java.util.Collections.sort(stands, (x, y) -> x[1] - y[1]);
        if (stands.size() != told) { told = stands.size(); a.hintsChanged(); }
        if (!a.whoFocus()) return;   // (the focus was on a name: it stays on one, or goes back to the button)
        if (stands.isEmpty()) { a.whoLost(); return; }
        for (int[] s : stands) if (s[0] == picked) return;
        pick(0);
        draw();
    }
    private boolean covers;   // a name stands where the subtitle does
    private int told;   // how many names the keys' line knows of
    /** How many names on the picture can take the focus. */
    int names() { return stands.size(); }
    private String pickedKey() { return picked < 0 || picked >= named.length() ? null : named.optJSONObject(picked).optString("key"); }
    /** The next name to the right (1) or the left (-1), or the one it is on, at first the leftmost (0). */
    void pick(int d) {
        int at = -1;
        for (int i = 0; i < stands.size(); i++) if (stands.get(i)[0] == picked) at = i;
        if (!stands.isEmpty()) picked = stands.get(at < 0 ? 0 : Math.max(0, Math.min(stands.size() - 1, at + d)))[0];
    }
    void openPicked() { String k = pickedKey(); if (pickedHidden()) guess(k); else if (k != null) open(k); }
    private long pausedAt = -1;   // where he paused, once another moment was looked at from the cast: the film goes on from there
    private Object[] kept;       // what was found there: the names, the faces, the step
    private boolean returning;
    private void back() { if (pausedAt >= 0) { long to = pausedAt; pausedAt = -1; trying = false; returning = kept != null; named = new JSONArray(); step("look"); draw(); a.whoGo(to); } }
    private void open(String key) { leave(); back(); JSObject e = a.event("who-person"); e.put("key", key); e.put("part", parts.contains(key)); TunerPlayerPlugin.emit(e); }   // (the page closes the film, its place kept, and opens the person)
    private static boolean hits(int x, int y, int w, int h, int[] o, int g) { return x < o[0] + o[2] + g && o[0] < x + w + g && y < o[1] + o[3] + g && o[1] < y + h + g; }
    /** A face's place on the screen: x, y, w, h. */
    private static int[] at(JSONArray b, View v, int[] at, int[] base) {
        return new int[] { (int) (at[0] - base[0] + b.optDouble(0) * v.getWidth()), (int) (at[1] - base[1] + b.optDouble(1) * v.getHeight()), (int) (b.optDouble(2) * v.getWidth()), (int) (b.optDouble(3) * v.getHeight()) };
    }
    private boolean place(boolean parts, boolean list, int left) {
        View v = a.pictureView();
        int[] at = new int[2], base = new int[2];
        v.getLocationInWindow(at);
        tags.getLocationInWindow(base);
        int gap = Ui.dp(16), top = Ui.dp(list ? 27 : 120), bottom = Ui.dp(list ? 480 : 371), right = Ui.dp(912), n = named.length();
        int[][] faces = new int[n][];
        for (int i = 0; i < n; i++) {
            JSONArray b = named.optJSONObject(i) == null ? null : named.optJSONObject(i).optJSONArray("box");
            if (b != null) faces[i] = at(b, v, at, base);
        }
        List<int[]> all = new ArrayList<>();
        for (int i = 0; seen != null && i < seen.length(); i++) if (seen.optJSONArray(i) != null) all.add(at(seen.optJSONArray(i), v, at, base));
        boolean clear = true;
        covers = false;
        boolean someLit = false;
        for (int i = 0; list && i < n; i++) someLit |= named.optJSONObject(i).optString("key").equals(lit());
        List<int[]> put = new ArrayList<>();
        int[] label = list ? null : a.labelBox();   // (the focused button's name, over it)
        if (label != null) put.add(new int[] { label[0] - base[0], label[1] - base[1], label[2], label[3] });
        for (int i = 0; i < n; i++) {
            int[] f = faces[i];
            if (f == null || f[0] + f[2] / 2 < left) continue;   // (behind the list)
            boolean full = !list || named.optJSONObject(i).optString("key").equals(lit());   // (beside the list the focused one is larger)
            View t = tag(named.optJSONObject(i), parts, full ? 17 : 15, !list, someLit && !full);
            int th = Ui.dp(!parts ? 30 : (part(named.optJSONObject(i)).isEmpty() || hidden(named.optJSONObject(i))) && !(a.whoFocus() && i == picked && (pickedPart() || pickedHidden())) ? full ? 36 : 30 : full ? 46 : 42);   // (one line or two)
            t.measure(View.MeasureSpec.makeMeasureSpec(Ui.dp(list ? 230 : 250), View.MeasureSpec.AT_MOST), View.MeasureSpec.makeMeasureSpec(th, View.MeasureSpec.EXACTLY));
            int tw = t.getMeasuredWidth(), cx = f[0] + f[2] / 2, y1 = f[1] + f[3];
            int mid = Math.max(left, Math.min(right - tw, cx - tw / 2)), side = Math.max(top, Math.min(bottom - th, f[1] + f[3] / 2 - th / 2));
            int[] low = { mid, bottom - th }, beside = { f[0] + f[2] + gap, side };
            boolean big = f[3] > v.getHeight() * 0.6;
            int[] across = { mid, f[0], f[0] + f[2] - tw };
            List<int[]> spots = new ArrayList<>();
            for (int sx : across) spots.add(new int[] { sx, y1 + gap });
            for (int sx : across) spots.add(new int[] { sx, y1 + Ui.dp(9) });   // (a shorter line rather than on the hair)
            for (int sx : across) spots.add(new int[] { sx, f[1] - gap - th });
            if (big) spots.add(low);
            spots.add(beside);
            spots.add(new int[] { f[0] - gap - tw, side });
            int near = spots.size();
            for (int d = gap; d <= Ui.dp(140); d += Ui.dp(10)) for (int up = 0; up < 2; up++) for (int sx : across) spots.add(new int[] { sx, up == 0 ? y1 + d : f[1] - d - th });   // (further off, on a longer line)
            if (big) spots.add(low);
            int[] best = null;
            for (int k = 0; best == null && k < near + spots.size(); k++) {   // (the near ones first where they don't lie on the body under somebody else's face either: it would read as theirs)
                boolean strict = k < near;
                int[] s = spots.get(strict ? k : k - near);
                boolean ok = s[0] >= left && s[0] + tw <= right && s[1] >= top && s[1] + th <= bottom;
                for (int[] p : put) ok &= !hits(s[0], s[1], tw, th, p, Ui.dp(10));   // (the ring round the focused one needs its air)
                for (int[] o : all) if (!java.util.Arrays.equals(o, f)) ok &= !hits(s[0], s[1], tw, th, o, 0);
                for (int q = 0; q < n; q++) if (q != i && faces[q] != null) ok &= !hits(s[0], s[1], tw, th, faces[q], 0);
                for (int[] o : all) if (strict && !java.util.Arrays.equals(o, f)) ok &= !hits(s[0], s[1], tw, th, new int[] { o[0], o[1] + o[3], o[2], (int) (o[3] * 1.2) }, 0);
                if (ok) best = s;
            }
            if (best == null) { clear = false; continue; }   // (never on another face: smaller names are tried next, and then the list has it)
            int x = best[0], y = best[1];
            put.add(new int[] { x, y, tw, th });
            covers |= y + th > Ui.dp(326) && x < Ui.dp(730) && x + tw > Ui.dp(230);
            stands.add(new int[] { i, cx });
            boolean under = y >= y1;
            int from = under ? y1 : y + th, to = under ? y : f[1];
            if (to > from && cx > x && cx < x + tw) {
                mark(cx - Ui.dp(2), from, Ui.dp(4), to - from, 0);
                mark(cx - Ui.dp(4), (under ? from : to) - Ui.dp(4), Ui.dp(8), Ui.dp(8), 4);
            }
            boolean after = x >= f[0] + f[2], before = x + tw <= f[0];
            if ((after || before) && !under && y + th > f[1]) {
                int l = after ? f[0] + f[2] : x + tw, w = (after ? x : f[0]) - l;
                if (w > 0) { mark(l, y + th / 2 - Ui.dp(2), w, Ui.dp(4), 0); mark((after ? l : l + w) - Ui.dp(4), y + th / 2 - Ui.dp(4), Ui.dp(8), Ui.dp(8), 4); }
            }
            if (big && y > f[1] && y < y1 && cx > x && cx < x + tw) { mark(cx - Ui.dp(2), y - Ui.dp(12), Ui.dp(4), Ui.dp(12), 0); mark(cx - Ui.dp(4), y - Ui.dp(16), Ui.dp(8), Ui.dp(8), 4); }   // (low on a face that fills the picture)
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(tw, th, Gravity.TOP | Gravity.START);
            lp.setMargins(x, y, 0, 0);
            if (!list && lit() != null && lit().equals(named.optJSONObject(i).optString("key"))) {   // (its ring stands outside the words' room, in the same place)
                int e = Ui.dp(5);
                lp.width += 2 * e; lp.height += 2 * e;
                lp.setMargins(x - e, y - e, 0, 0);
                t.setPadding(t.getPaddingLeft() + e, t.getPaddingTop() + e, t.getPaddingRight() + e, t.getPaddingBottom() + e);
            }
            tags.addView(t, lp);
        }
        if (list && "some".equals(step)) for (int[] o : all) {   // (a face nobody could name: which one it is)
            int w = Ui.dp(30), x = o[0] + o[2] / 2 - w / 2, y = o[1] + o[3] + Ui.dp(6);
            boolean ok = x >= left && x + w <= right && y + w <= bottom;
            for (int[] f : faces) ok &= f == null || !java.util.Arrays.equals(f, o);
            for (int[] p : put) ok &= !hits(x, y, w, w, p, Ui.dp(4));
            for (int[] f : all) if (f != o) ok &= !hits(x, y, w, w, f, 0);
            if (!ok) continue;
            TextView q = Ui.text(a, "?", 17, Ui.T1, Ui.inter650);
            q.setGravity(Gravity.CENTER);
            GradientDrawable g = Ui.round(0xE015131D, 999);
            g.setStroke(Ui.dp(1.5f), Ui.BORDER_STRONG, Ui.dp(4), Ui.dp(3));
            q.setBackground(g);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, w, Gravity.TOP | Gravity.START);
            lp.setMargins(x, y, 0, 0);
            tags.addView(q, lp);
            put.add(new int[] { x, y, w, w });
        }
        return clear;
    }
    /** The line to a face, or the dot at its end: chalk with a dark edge, so it shows on any picture. */
    private void mark(int x, int y, int w, int h, int r) {
        View m = new View(a);
        GradientDrawable g = Ui.round(Ui.T1, r);
        g.setStroke(Math.max(1, Ui.dp(1)), 0x990A090E);
        m.setBackground(g);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, h, Gravity.TOP | Gravity.START);
        lp.setMargins(x, y, 0, 0);
        tags.addView(m, lp);
    }
    private Object lit() {
        if (a.whoFocus()) return pickedKey();
        Object d = panel != null && a.isOpen(panel) && panel.src != null && panel.sel < panel.total() ? panel.itemAt(panel.sel).data : null;
        if (!(d instanceof String)) return null;
        if (((String) d).startsWith("?")) return ((String) d).substring(1);
        JSONObject o = namedAt((String) d);
        return o != null && hidden(o) ? null : d;   // (from the rest of the cast: which face it may be isn't given away)
    }
    /** arrow: it can be picked here, and opens their page. back: another one is meant, so its words step back (never its ground). */
    private View tag(JSONObject o, boolean parts, int size, boolean arrow, boolean back) {
        LinearLayout l = new LinearLayout(a);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setPadding(Ui.dp(12), 0, Ui.dp(arrow && !hidden(o) ? 4 : 12), 0);
        boolean sure = o.optBoolean("sure"), hid = hidden(o), lit = lit() != null && lit().equals(o.optString("key"));   // lit: its row has the focus
        boolean ring = lit && a.whoFocus(), light = lit;   // (dark on chalk, on the picture and beside the list alike)
        GradientDrawable g = Ui.round(light ? Ui.T1 : 0xF015131D, 10);
        if (sure) g.setStroke(Math.max(1, Ui.dp(1)), Ui.GLASS_EDGE); else g.setStroke(Ui.dp(2), light ? 0xFF5A5468 : Ui.BORDER_STRONG, Ui.dp(5), Ui.dp(3));
        android.graphics.drawable.Drawable ground = g;
        if (ring) {   // (a dark edge outside the ring: it shows on a white shirt too)
            android.graphics.drawable.LayerDrawable d = new android.graphics.drawable.LayerDrawable(new android.graphics.drawable.Drawable[] { Ui.round(0xE00A090E, 12), g });
            int e = Ui.dp(2);
            d.setLayerInset(1, e, e, e, e);
            ground = d;
        }
        android.text.SpannableString s = new android.text.SpannableString(hid ? "Not sure" : (sure ? "" : "Possibly ") + o.optString("name"));
        if (!sure && !hid) s.setSpan(new android.text.style.ForegroundColorSpan(light ? 0xFF4A4558 : back ? QUIET : Ui.T3), 0, 8, 0);
        TextView n = Ui.line(a, "", size, light ? Ui.INK : back ? Ui.T2 : Ui.T1, Ui.inter650);
        n.setText(s);
        n.setGravity(Gravity.CENTER);
        l.addView(n);
        if (parts && !hid && !part(o).isEmpty()) { TextView p = Ui.line(a, part(o), 14, light ? 0xFF3A3548 : back ? QUIET : Ui.T2, Ui.inter500); p.setGravity(Gravity.CENTER); l.addView(p); }
        else if (parts && ring && (hid || pickedPart())) { TextView p = Ui.line(a, hid ? "Show a guess" : "▲ Show character", 14, 0xFF3A3548, Ui.inter500); p.setGravity(Gravity.CENTER); l.addView(p); }   // (where he looks, not only in the keys' line)
        View all = l;
        if (arrow && !hid) {
            LinearLayout h = new LinearLayout(a);
            h.setGravity(Gravity.CENTER_VERTICAL);
            h.addView(l, new LinearLayout.LayoutParams(-2, -1, 1));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(Ui.dp(16), Ui.dp(16));
            lp.setMarginEnd(Ui.dp(8));
            h.addView(Ui.iconView(a, "chevR", light ? Ui.INK : Ui.T3, 16), lp);
            all = h;
        }
        all.setBackground(ground);
        return all;
    }
    /** For the emulator test. */
    private String shown() { StringBuilder s = new StringBuilder(); if (tags.getVisibility() == View.VISIBLE) for (int i = 0; i < named.length(); i++) s.append(i > 0 ? ", " : "").append(hidden(named.optJSONObject(i)) ? "?" : named.optJSONObject(i).optString("name")); return s.toString(); }

    // ---------- the cast ----------
    private static final int WIDE = 324;   // the list, dp
    private static final int QUIET = 0xFFAFABBE;   // words that step back
    /** The list; Back from it goes to the pill, wherever it was opened from. */
    void open() {
        guests = full = trying = touched = false;
        nearby = 0;
        onto = pickedKey();   // (the name he was on: who they play is one key away then)
        cast = null;
        boolean played = a.pauseForWho();   // (paused() has run by now, and looks)
        a.emitNeed("cast");
        panel = new ListPanel(a, "Who is that?", true, WIDE);
        panel.countMore = panel.overHint = true;
        panel.countBeside();
        panel.foot.setLines(2);   // (a photographer's name and the licence, whole)
        ((LinearLayout.LayoutParams) panel.title.getLayoutParams()).setMarginStart(Ui.dp(2));   // (on the headings' edge)
        panel.foot.setTextSize(13);
        panel.foot.setTextColor(QUIET);
        panel.foot.setPadding(Ui.dp(12), Ui.dp(8), Ui.dp(12), Ui.dp(8));   // (on the rows' edge)
        panel.backTo = () -> { back(); a.closeWho(); };
        panel.onClosed = () -> { panel = null; trying = false; pausedAt = -1; a.whoSide(0); a.subtitles(true); draw(); };
        panel.onRight = () -> { ListPanel.Item it = panel.total() > 0 ? panel.itemAt(panel.sel) : null; if (it != null && it.part != null) it.part.run(); };   // (who they play, that one only)
        panel.onMove = (i) -> { touched = true; if (panel.itemAt(panel.sel).pair != null) nearby = panel.itemAt(panel.sel).at; foot(); again(); draw(); };
        fillRows();
        a.show(panel);
        foot();
        View pic = a.pictureView();
        pic.removeOnLayoutChangeListener(moved);
        pic.addOnLayoutChangeListener(moved);
        a.subtitles(false);   // (the hint bar stands where they do)
        draw();
        again();
        if (!auto && look != 0 && named.length() == 0) { byHand = true; if (!played) grab(); }
    }
    private void fill() { if (panel != null && a.isOpen(panel)) { fillRows(); panel.render(); foot(); again(); draw(); } }   // (the one lit in the picture is the row's)
    /** Once more when the foot has its lines: how many rows fit depends on them. */
    private void again() { main.post(() -> { if (panel != null && a.isOpen(panel)) panel.render(); }); }
    /** What is known of the picture, in words; null: nothing to say (its people are listed). */
    private String said() {
        if (named.length() > 0 || cast != null && cast.optJSONArray("people") != null && cast.optJSONArray("people").length() == 0) return null;   // (no cast: that is the one thing to say)
        if (broken) return "Faces can't be read on this TV, so here is the cast";
        if (noPicture) return "This TV doesn't share its picture, so here is the cast";
        switch (step) {
            case "look": return trying ? "Looking at " + a.whoTime() + "…" : "Looking at the picture…";
            case "none": return trying ? "No clear face at " + a.whoTime() + " either. Try another moment:" : "Couldn't make out a face here. Try a moment nearby:";
            case "some": return trying ? "Nobody recognised at " + a.whoTime() + " either. Try another moment:" : "Nobody recognised here. Try a moment nearby:";
        }
        return null;
    }
    private void fillRows() {
        ListPanel p = panel;
        List<ListPanel.Item> items = new ArrayList<>();
        java.util.Set<String> on = new java.util.HashSet<>();
        Object was = touched && p.src != null && p.sel < p.total() ? p.itemAt(p.sel).data : trying ? null : onto;   // (names that arrive late push the rows down: the focus stays on its person)
        String note = said();
        if (note != null) {
            ListPanel.Item it = said(note);
            if ("look".equals(step) && !noPicture && !broken) { it.icon = "turn"; it.wrap = true; it.height = 56; }   // (as tall as the answer: nothing moves when it comes)
            items.add(it);
        }
        boolean miss = "none".equals(step) || "some".equals(step);
        if (note != null && !broken && !noPicture && (miss || trying)) items.add(moments());
        if (named.length() > 0) {
            items.add(ListPanel.Item.heading("In this picture"));
            for (int i = 0; i < named.length(); i++) { JSONObject o = named.optJSONObject(i); if (!hidden(o)) on.add(o.optString("key")); items.add(hidden(o) ? unsure(o) : person(credited(o), !o.optBoolean("sure"))); }   // (a guess still hidden isn't missing from the rest either)
            int others = "some".equals(step) && seen != null ? seen.length() - named.length() : 0;
            if (others > 0) { ListPanel.Item it = said(others + (others > 1 ? " more faces" : " more face") + (trying ? " at " + a.whoTime() : "") + ", not recognised"); it.quiet = true; it.height = 30; items.add(it); if (!broken && !noPicture) { ListPanel.Item m = moments(); m.lead = false; items.add(m); } }
        }
        JSONArray l = cast == null ? null : cast.optJSONArray("people");
        if (cast == null) { ListPanel.Item it = said("Getting the cast…"); it.icon = "turn"; items.add(it); }   // (as tall as the row that comes there)
        else if (l == null) items.add(said("The cast could not be reached. Check the internet and try again"));
        else if (l.length() == 0) { ListPanel.Item it = said(named.length() == 0 ? "No cast list was found for this title, so its actors can't be named" : "The full cast wasn't found"); if (named.length() > 0) { it.quiet = true; it.height = 30; } items.add(it); }
        else {
            List<ListPanel.Item> main = new ArrayList<>(), more = new ArrayList<>();
            for (int i = 0; i < l.length(); i++) { JSONObject o = l.optJSONObject(i); if (!on.contains(o.optString("key"))) (o.optBoolean("guest") ? more : main).add(person(o, false)); }
            if (main.isEmpty() && more.isEmpty() && full) items.add(said("Nobody else is listed for this title"));
            if (!full && !(main.isEmpty() && more.isEmpty())) {
                ListPanel.Item g = new ListPanel.Item("Show full cast");
                g.sub = "It can give away who else turns up"; g.chevron = true; g.indent = 46; g.data = "full"; g.cue = "Show full cast";
                g.ok = () -> { full = true; int s = p.sel, t = p.top; fillRows(); p.sel = Math.min(s, p.total() - 1); p.top = t; while (p.sel < p.total() - 1 && p.itemAt(p.sel).disabled) p.sel++; foot(); p.render(); again(); draw(); };
                items.add(g);
                main.clear(); more.clear();
            }
            if (!main.isEmpty()) { items.add(ListPanel.Item.heading((named.length() > 0 ? "Rest of the cast" : "The cast") + " · " + main.size())); items.addAll(main); }
            if (!more.isEmpty() && !guests) {
                ListPanel.Item g = new ListPanel.Item("Show this episode's guests");
                g.sub = "It can give away who turns up"; g.chevron = true; g.indent = 46; g.data = "guests"; g.cue = more.size() + (more.size() > 1 ? " guests" : " guest");
                g.ok = () -> { guests = true; int s = p.sel; fillRows(); p.sel = Math.min(s + 1, p.total() - 1); foot(); p.render(); };
                items.add(g);
            }
            if (!more.isEmpty() && guests) { items.add(ListPanel.Item.heading("Guests in this episode")); items.addAll(more); }
        }
        a.whoSide(Ui.dp(48 + WIDE + 16));
        int at = 0;
        for (int i = 0; was != null && i < items.size(); i++) if (was.equals(items.get(i).data) || was.equals("?" + items.get(i).data) || ("?" + was).equals(items.get(i).data)) { at = i; break; }
        int top = p.top;
        p.source(ListPanel.of(items), at);
        p.top = was != null && top >= 0 ? Math.min(top, Math.max(0, at)) : 0;   // (opens at its start: what became of the picture is said there)
        while (p.sel < items.size() - 1 && items.get(p.sel).disabled) p.sel++;   // (somebody in the picture, or another moment to try, or the first of the cast)
        if (items.get(p.sel).disabled) for (int i = 0; i < items.size(); i++) if (!items.get(i).disabled) { p.sel = i; break; }
        foot();
    }
    /** The one in the picture with the photographer's name the cast's list has. */
    private JSONObject credited(JSONObject o) {
        JSONArray l = cast == null ? null : cast.optJSONArray("people");
        for (int i = 0; l != null && i < l.length(); i++) if (l.optJSONObject(i).optString("key").equals(o.optString("key"))) { try { o.put("by", l.optJSONObject(i).optString("by")); o.put("about", l.optJSONObject(i).optString("about")); } catch (JSONException ignored) {} }
        return o;
    }
    /** Under the list: what OK does, and whose photo the focused one is (their licences ask for it). */
    private void foot() {
        ListPanel p = panel;
        ListPanel.Item it = p.total() > 0 && p.sel < p.total() ? p.itemAt(p.sel) : null;
        String from = cast == null ? " " : cast.optString("credit"), by = it == null || it.by == null ? "" : it.by;
        boolean someone = it != null && it.face;
        String[] shut = { "Back", pausedAt >= 0 ? "Close, back to " + Timeline.clock(pausedAt) : "Close" };
        if (someone && it.maybeHidden) p.hintKeys = new String[][] { { "OK", "Show a guess" }, { "▲ ▼", "Move" }, shut };
        else if (someone) p.hintKeys = it.part != null ? new String[][] { { "OK", "Open their page" }, { "▶", it.shown ? "Hide character" : "Show character" }, { "▲ ▼", "Move" }, shut } : new String[][] { { "OK", "Open their page" }, { "▲ ▼", "Move" }, shut };
        else if (it != null && it.pair != null) p.hintKeys = new String[][] { { "OK", "Look at " + Timeline.clock(a.whoNear(it.at == 0 ? -10000 : 10000)) }, { "◀ ▶", "Earlier or later" }, { "▲ ▼", "Move" }, shut };
        else p.hintKeys = it != null && it.ok != null ? new String[][] { { "OK", it.title }, { "▲ ▼", "Move" }, shut } : new String[][] { shut };
        a.hintsChanged();
        p.setFoot(by.isEmpty() ? from : "Photo: " + ("Public domain".equals(by) ? "Wikimedia, public domain" : by.replace(", Public domain", ", public domain")));
    }
    private ListPanel.Item person(JSONObject o, boolean maybe) {
        ListPanel.Item it = new ListPanel.Item(o.optString("name"));
        it.face = true;
        it.maybe = maybe;
        if (maybe) it.film = cut(o.optJSONArray("box"));   // (the face itself beside the guess's photo, to compare)
        it.height = 48;
        String role = o.optString("role"), key = o.optString("key");
        it.sub = role.isEmpty() ? o.optString("about") : part(o);   // (nobody wrote down the part: who they are)
        if (!role.isEmpty()) { if (part(o).isEmpty()) it.subFocus = "▶  Show character"; it.shown = !part(o).isEmpty(); it.part = () -> { turn(key); touched = true; fill(); }; }
        it.by = o.optString("by");
        it.data = o.optString("key");
        it.logoName = o.optString("name");
        it.logoUrl = o.optString("photo");
        JSONArray f = o.optJSONArray("face");
        if (f != null && f.length() == 4 && f.optDouble(3) > 0.02) it.faceAt = new float[] { (float) f.optDouble(0), (float) f.optDouble(1), (float) f.optDouble(2), (float) f.optDouble(3) };
        it.ok = () -> open(o.optString("key"));
        return it;
    }
    /** Somebody in the picture it isn't sure of: no name, and no photo either, until asked. */
    private ListPanel.Item unsure(JSONObject o) {
        ListPanel.Item it = new ListPanel.Item("Not sure who this is");
        it.face = it.maybeHidden = true; it.height = 48; it.sub = "Show a guess"; it.data = "?" + o.optString("key"); it.logoName = "?"; it.logoUrl = ""; it.shot = cut(o.optJSONArray("box"));
        it.ok = () -> { touched = true; guess(o.optString("key")); };
        return it;
    }
    /** Nobody was found: look 10 seconds away, as the player's own buttons go, without leaving the list. */
    private String onto;       // the name in the picture he opened the list from
    private boolean touched;   // he has moved in the list: the focus stays where he put it
    private int nearby;   // earlier (0) or later (1): it stays on the one he pressed
    private ListPanel.Item moments() {
        ListPanel.Item it = new ListPanel.Item("");
        it.pair = new String[] { (a.whoNear(-10000) == 0 ? "Start · " : "−10 s · ") + Timeline.clock(a.whoNear(-10000)), "+10 s · " + Timeline.clock(a.whoNear(10000)) };   // (which moment, said outright: it may not be the one he paused at)
        it.at = nearby; it.height = 44; it.data = "moments"; it.lead = true;
        it.pairOk = (at) -> { nearby = at; trying = true; if (pausedAt < 0) { pausedAt = a.whoAt(); kept = new Object[] { named, seen, step, still }; } a.whoSeek(at == 0 ? -10000 : 10000); };
        return it;
    }
    private static ListPanel.Item said(String s) { ListPanel.Item it = new ListPanel.Item(s); it.info = true; it.disabled = true; if (s.length() > 30) { it.wrap = true; it.height = 56; } return it; }

    void alpha(float f) { if (panel == null) tags.animate().alpha(f).setDuration(320).start(); }
    void stop() { gone(); unbind(); }
}
