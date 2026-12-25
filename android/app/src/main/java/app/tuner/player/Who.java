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
    private JSONArray named = new JSONArray();
    private JSONObject cast;
    private ListPanel panel;
    private String step = "";
    private boolean guests, noPicture, auto = true, byHand;   // byHand: the setting is off, but the cast was opened on a paused picture
    private String state = "";           // for the emulator test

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

    // ---------- the paused picture ----------
    private final Runnable grab = this::grab;
    /** The picture stands still, or stands somewhere else now. */
    void paused() { clear(); look = ++serial; step = auto ? "look" : ""; button(); main.postDelayed(grab, REST); }
    void gone() { clear(); a.whoButton(null); fill(); }
    private void button() { a.whoButton("look".equals(step) && named.length() == 0 ? "Looking…" : "Who is that?"); }
    /** What became of the picture: "look" being looked at, "none" no faces, "some" faces and all of the cast compared, "" not looked at. */
    private void step(String s) { step = s; button(); fill(); }
    private void clear() {
        main.removeCallbacks(grab);
        step = "";
        look = 0;
        byHand = false;
        named = new JSONArray();
        tags.removeAllViews();
        tags.setVisibility(View.GONE);
    }
    private void grab() {
        final int me = look;
        View v = a.pictureView();
        if (me == 0 || !(auto || byHand)) return;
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
            case "names": if (o.optInt("look") == look && look != 0) { named = o.optJSONArray("list") == null ? new JSONArray() : o.optJSONArray("list"); if (o.optBoolean("done")) step = "some"; draw(); button(); fill(); } break;
            case "cast": cast = o; fill(); break;
            case "rest": unbind(); break;
            case "open": open(); break;   // (the emulator test; people come from Options)
            case "say": { JSObject e = a.event("who-state"); e.put("state", state); e.put("shown", shown()); TunerPlayerPlugin.emit(e); break; }   // (the emulator test)
            case "auto": auto = o.optBoolean("on", true); break;   // (Account: Who is that? on pause)
        }
    }

    /** The names by their faces, inside the safe area and clear of the title block and the buttons, each with a line to its
     *  face. When they would land on each other the parts go, so there is room for the names. */
    void draw() {
        tags.removeAllViews();
        boolean on = named.length() > 0 && a.controlsUp() && !a.panelOpen();
        tags.setVisibility(on ? View.VISIBLE : View.GONE);
        if (on && !place(true)) { tags.removeAllViews(); place(false); }
    }
    private boolean place(boolean parts) {
        View v = a.pictureView();
        int[] at = new int[2], base = new int[2];
        v.getLocationInWindow(at);
        tags.getLocationInWindow(base);
        int th = Ui.dp(parts ? 46 : 30), gap = Ui.dp(10), top = Ui.dp(120), bottom = Ui.dp(366);
        boolean clear = true;
        List<int[]> put = new ArrayList<>();
        for (int i = 0; i < named.length(); i++) {
            JSONObject o = named.optJSONObject(i);
            JSONArray b = o == null ? null : o.optJSONArray("box");
            if (b == null) continue;
            View t = tag(o, parts);
            t.measure(View.MeasureSpec.makeMeasureSpec(Ui.dp(230), View.MeasureSpec.AT_MOST), View.MeasureSpec.makeMeasureSpec(th, View.MeasureSpec.EXACTLY));
            int tw = t.getMeasuredWidth();
            double cx = at[0] - base[0] + (b.optDouble(0) + b.optDouble(2) / 2) * v.getWidth(), y0 = at[1] - base[1] + b.optDouble(1) * v.getHeight(), y1 = y0 + b.optDouble(3) * v.getHeight();
            int x = (int) Math.max(Ui.dp(48), Math.min(Ui.dp(912) - tw, cx - tw / 2.0));
            boolean under = y1 + gap + th <= bottom;
            int y = Math.max(top, Math.min(bottom - th, (int) (under ? y1 + gap : y0 - gap - th)));
            for (int n = 0; n < 6; n++) {
                int[] hit = null;
                for (int[] p : put) if (x < p[0] + p[2] + Ui.dp(4) && p[0] < x + tw + Ui.dp(4) && Math.abs(p[1] - y) < th + Ui.dp(4)) { hit = p; break; }
                if (hit == null) break;
                clear = false;
                y = hit[1] + 2 * th + Ui.dp(6) <= bottom ? hit[1] + th + Ui.dp(6) : hit[1] - th - Ui.dp(6);
            }
            put.add(new int[] { x, y, tw });
            int face = (int) (y >= y1 ? y1 : y0), from = y >= y1 ? face : y + th, to = y >= y1 ? y : face;
            if (to > from && cx > x && cx < x + tw) {
                View line = new View(a);
                line.setBackgroundColor(Ui.T1);
                FrameLayout.LayoutParams ll = new FrameLayout.LayoutParams(Ui.dp(2), to - from, Gravity.TOP | Gravity.START);
                ll.setMargins((int) cx - Ui.dp(1), from, 0, 0);
                tags.addView(line, 0, ll);
            }
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(tw, th, Gravity.TOP | Gravity.START);
            lp.setMargins(x, y, 0, 0);
            tags.addView(t, lp);
        }
        return clear;
    }
    private View tag(JSONObject o, boolean parts) {
        LinearLayout l = new LinearLayout(a);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setPadding(Ui.dp(12), 0, Ui.dp(12), 0);
        boolean sure = o.optBoolean("sure");
        GradientDrawable g = Ui.round(0xE015131D, 10);
        if (sure) g.setStroke(Math.max(1, Ui.dp(1)), Ui.GLASS_EDGE); else g.setStroke(Ui.dp(1.5f), Ui.BORDER_STRONG, Ui.dp(4), Ui.dp(3));
        l.setBackground(g);
        android.text.SpannableString s = new android.text.SpannableString((sure ? "" : "Possibly ") + o.optString("name"));
        if (!sure) s.setSpan(new android.text.style.ForegroundColorSpan(Ui.T3), 0, 8, 0);
        TextView n = Ui.line(a, "", 17, Ui.T1, Ui.inter650);
        n.setText(s);
        l.addView(n);
        if (parts && !o.optString("role").isEmpty()) l.addView(Ui.line(a, o.optString("role"), 14, Ui.T2, Ui.inter500));
        return l;
    }
    /** For the emulator test. */
    private String shown() { StringBuilder s = new StringBuilder(); if (tags.getVisibility() == View.VISIBLE) for (int i = 0; i < named.length(); i++) s.append(i > 0 ? ", " : "").append(named.optJSONObject(i).optString("name")); return s.toString(); }

    // ---------- the cast ----------
    void open() {
        guests = false;
        cast = null;
        boolean played = a.pauseForWho();   // (paused() has run by now, and looks)
        a.emitNeed("cast");
        panel = new ListPanel(a, "Who is that?", true, 384);
        panel.backTo = a::closeWho;
        panel.onClosed = () -> panel = null;
        panel.onMove = (i) -> { foot(); again(); };
        fillRows();
        a.show(panel);
        again();
        if (!auto && look != 0 && named.length() == 0) { byHand = true; if (!played) grab(); }
    }
    private void fill() { if (panel != null && a.isOpen(panel)) { fillRows(); panel.render(); again(); } }
    /** Once more when the foot has its lines: how many rows fit depends on them. */
    private void again() { main.post(() -> { if (panel != null && a.isOpen(panel)) panel.render(); }); }
    /** What is known of the picture, in words; null: nothing to say (its people are listed). */
    private String said() {
        if (named.length() > 0) return null;
        if (broken) return "Faces can't be read on this TV, so here is the cast";
        if (noPicture) return "This TV doesn't share its picture, so here is the cast";
        switch (step) {
            case "look": return "Looking at the picture…";
            case "none": return "No faces found in this picture";
            case "some": return "Nobody in this picture could be named for sure";
        }
        return null;
    }
    private void fillRows() {
        ListPanel p = panel;
        List<ListPanel.Item> items = new ArrayList<>();
        java.util.Set<String> on = new java.util.HashSet<>();
        Object was = p.src != null && p.sel < p.total() ? p.itemAt(p.sel).data : null;   // (names that arrive late push the rows down: the focus stays on its person)
        String note = said();
        if (note != null) items.add(said(note));
        if (named.length() > 0) {
            items.add(ListPanel.Item.heading("In this picture"));
            for (int i = 0; i < named.length(); i++) { JSONObject o = named.optJSONObject(i); on.add(o.optString("key")); items.add(person(credited(o), !o.optBoolean("sure"))); }
        }
        JSONArray l = cast == null ? null : cast.optJSONArray("people");
        if (cast == null) items.add(said("Getting the cast…"));
        else if (l == null) items.add(said("The cast could not be reached. Check the internet and try again"));
        else if (l.length() == 0) { if (named.length() == 0) items.add(said("Nobody is listed for this one yet")); }
        else {
            List<ListPanel.Item> main = new ArrayList<>(), more = new ArrayList<>();
            for (int i = 0; i < l.length(); i++) { JSONObject o = l.optJSONObject(i); if (!on.contains(o.optString("key"))) (o.optBoolean("guest") ? more : main).add(person(o, false)); }
            if (!main.isEmpty()) { items.add(ListPanel.Item.heading("Cast")); items.addAll(main); }
            if (!more.isEmpty() && !guests) {
                ListPanel.Item g = new ListPanel.Item("Show this episode's guests");
                g.sub = "It can give away who turns up"; g.icon = "chevR"; g.data = "guests";
                g.ok = () -> { guests = true; int s = p.sel; fillRows(); p.sel = Math.min(s + 1, p.total() - 1); foot(); p.render(); };
                items.add(g);
            }
            if (!more.isEmpty() && guests) { items.add(ListPanel.Item.heading("Guests in this episode")); items.addAll(more); }
        }
        int at = 0;
        for (int i = 0; was != null && i < items.size(); i++) if (was.equals(items.get(i).data)) { at = i; break; }
        int top = p.top;
        p.source(ListPanel.of(items), at);
        if (was != null && top >= 0) p.top = Math.min(top, Math.max(0, at));
        while (p.sel < items.size() - 1 && items.get(p.sel).disabled) p.sel++;
        foot();
    }
    /** The one in the picture with the photographer's name the cast's list has. */
    private JSONObject credited(JSONObject o) {
        JSONArray l = cast == null ? null : cast.optJSONArray("people");
        for (int i = 0; l != null && i < l.length(); i++) if (l.optJSONObject(i).optString("key").equals(o.optString("key"))) { try { o.put("by", l.optJSONObject(i).optString("by")); } catch (JSONException ignored) {} }
        return o;
    }
    /** Under the list: what OK does, and whose photo the focused one is (their licences ask for it). */
    private void foot() {
        ListPanel p = panel;
        ListPanel.Item it = p.total() > 0 && p.sel < p.total() ? p.itemAt(p.sel) : null;
        String from = cast == null ? "" : cast.optString("credit"), by = it == null || it.by == null ? "" : it.by;
        boolean someone = it != null && it.face;
        p.foot.setMinLines(someone ? 2 : 1);
        p.setFoot((someone ? "OK opens their page. The film stops and keeps its place.\n" : "") + (by.isEmpty() ? from : "Photo: " + by + ", Wikimedia Commons"));
    }
    private ListPanel.Item person(JSONObject o, boolean maybe) {
        ListPanel.Item it = new ListPanel.Item(o.optString("name"));
        it.face = true;
        it.maybe = maybe;
        it.height = 60;
        it.sub = o.optString("role");
        it.by = o.optString("by");
        it.data = o.optString("key");
        it.logoName = o.optString("name");
        it.logoUrl = o.optString("photo");
        it.ok = () -> { JSObject e = a.event("who-person"); e.put("key", o.optString("key")); TunerPlayerPlugin.emit(e); };   // (the page closes the film, its place kept, and opens the person)
        return it;
    }
    private static ListPanel.Item said(String s) { ListPanel.Item it = new ListPanel.Item(s); it.info = true; it.disabled = true; return it; }

    void alpha(float f) { tags.animate().alpha(f).setDuration(320).start(); }
    void stop() { gone(); unbind(); }
}
