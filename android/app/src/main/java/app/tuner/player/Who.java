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
            if ("who-faces".equals(e.getString("type"))) state = "faces " + l.length();
        }
        TunerPlayerPlugin.emit(e);
    }

    // ---------- the paused picture ----------
    private final Runnable grab = this::grab;
    /** The picture stands still, or stands somewhere else now. */
    void paused() { gone(); look = ++serial; main.postDelayed(grab, REST); }
    void gone() {
        main.removeCallbacks(grab);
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
        if (broken || !(v instanceof SurfaceView)) { noPicture = true; return; }
        final Bitmap pic = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        final long t0 = SystemClock.elapsedRealtime();
        try {
            PixelCopy.request((SurfaceView) v, pic, (code) -> {
                boolean flat = code == PixelCopy.SUCCESS && ClockTest.flat(pic);
                if (look != me || code != PixelCopy.SUCCESS || flat) {
                    pic.recycle();
                    if (look == me) { noPicture = code != PixelCopy.SUCCESS || noPicture; state = code != PixelCopy.SUCCESS ? "refused " + code : "flat"; tell(me, state); }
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
        } catch (IllegalArgumentException e) { pic.recycle(); noPicture = true; }
    }
    private void tell(int me, String trouble) { JSObject e = a.event("who-faces"); e.put("look", me); e.put("trouble", trouble); TunerPlayerPlugin.emit(e); }

    // ---------- what the app's page says ----------
    void command(JSONObject o) {
        switch (o.optString("do")) {
            case "photo": { JSObject e = a.event("who-photo"); e.put("id", o.optInt("id")); Bundle d = new Bundle(); d.putString("url", o.optString("url")); ask(d, e); break; }
            case "names": if (o.optInt("look") == look && look != 0) { named = o.optJSONArray("list") == null ? new JSONArray() : o.optJSONArray("list"); draw(); fill(); } break;
            case "cast": cast = o; fill(); break;
            case "rest": unbind(); break;
            case "open": open(); break;   // (the emulator test; people come from Options)
            case "say": { JSObject e = a.event("who-state"); e.put("state", state); e.put("shown", shown()); TunerPlayerPlugin.emit(e); break; }   // (the emulator test)
            case "auto": auto = o.optBoolean("on", true); break;   // (Account: Who is that? on pause)
        }
    }

    /** The names by their faces, inside the safe area and clear of the title block and the buttons. */
    void draw() {
        tags.removeAllViews();
        boolean on = named.length() > 0 && a.controlsUp() && !a.panelOpen();
        tags.setVisibility(on ? View.VISIBLE : View.GONE);
        if (!on) return;
        View v = a.pictureView();
        int[] at = new int[2], base = new int[2];
        v.getLocationInWindow(at);
        tags.getLocationInWindow(base);
        int tw = Ui.dp(190), th = Ui.dp(44), top = Ui.dp(120), bottom = Ui.dp(366);
        List<int[]> put = new ArrayList<>();
        for (int i = 0; i < named.length(); i++) {
            JSONObject o = named.optJSONObject(i);
            JSONArray b = o == null ? null : o.optJSONArray("box");
            if (b == null) continue;
            double cx = at[0] - base[0] + (b.optDouble(0) + b.optDouble(2) / 2) * v.getWidth(), y0 = at[1] - base[1] + b.optDouble(1) * v.getHeight(), y1 = y0 + b.optDouble(3) * v.getHeight();
            int x = (int) Math.max(Ui.dp(48), Math.min(Ui.dp(912) - tw, cx - tw / 2.0));
            int y = y1 + Ui.dp(8) + th <= bottom ? (int) y1 + Ui.dp(8) : (int) y0 - Ui.dp(8) - th;
            y = Math.max(top, Math.min(bottom - th, y));
            for (int n = 0; n < 6; n++) {
                int[] hit = null;
                for (int[] p : put) if (Math.abs(p[0] - x) < tw && Math.abs(p[1] - y) < th + Ui.dp(4)) { hit = p; break; }
                if (hit == null) break;
                y = hit[1] + 2 * th + Ui.dp(6) <= bottom ? hit[1] + th + Ui.dp(6) : hit[1] - th - Ui.dp(6);
            }
            put.add(new int[] { x, y });
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(tw, th, Gravity.TOP | Gravity.START);
            lp.setMargins(x, y, 0, 0);
            tags.addView(tag(o), lp);
        }
    }
    private View tag(JSONObject o) {
        LinearLayout l = new LinearLayout(a);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setPadding(Ui.dp(10), 0, Ui.dp(10), 0);
        GradientDrawable g = Ui.round(0xD115131D, 10);
        g.setStroke(Math.max(1, Ui.dp(1)), Ui.GLASS_EDGE);
        l.setBackground(g);
        TextView n = Ui.line(a, (o.optBoolean("sure") ? "" : "Possibly ") + o.optString("name"), 15, o.optBoolean("sure") ? Ui.T1 : Ui.T2, Ui.inter650);
        n.setGravity(Gravity.CENTER_HORIZONTAL);
        l.addView(n);
        if (!o.optString("role").isEmpty()) { TextView r = Ui.line(a, o.optString("role"), 14, Ui.T2, Ui.inter500); r.setGravity(Gravity.CENTER_HORIZONTAL); l.addView(r); }
        return l;
    }
    /** For the emulator test. */
    private String shown() { StringBuilder s = new StringBuilder(); if (tags.getVisibility() == View.VISIBLE) for (int i = 0; i < named.length(); i++) s.append(i > 0 ? ", " : "").append(named.optJSONObject(i).optString("name")); return s.toString(); }

    // ---------- the cast ----------
    void open() {
        guests = false;
        cast = null;
        a.emitNeed("cast");
        panel = new ListPanel(a, "Who is that?", true, 384);
        panel.backTo = a::openOptions;
        panel.onClosed = () -> panel = null;
        fillRows();
        a.show(panel);
        if (!auto && look != 0 && named.length() == 0) { byHand = true; grab(); }
    }
    private void fill() { if (panel != null && a.isOpen(panel)) { fillRows(); panel.render(); } }
    private void fillRows() {
        ListPanel p = panel;
        List<ListPanel.Item> items = new ArrayList<>();
        java.util.Set<String> on = new java.util.HashSet<>();
        if (named.length() > 0) {
            items.add(ListPanel.Item.heading("In this picture"));
            for (int i = 0; i < named.length(); i++) { JSONObject o = named.optJSONObject(i); on.add(o.optString("key")); items.add(person(o, o.optBoolean("sure") ? "" : "Possibly")); }
        }
        JSONArray l = cast == null ? null : cast.optJSONArray("people");
        if (cast == null) items.add(said("Getting the cast…"));
        else if (l == null) items.add(said("The cast could not be reached"));
        else if (l.length() == 0) items.add(said("Nobody is listed for this one yet"));
        else {
            items.add(ListPanel.Item.heading("Cast"));
            boolean more = false;
            for (int i = 0; i < l.length(); i++) { JSONObject o = l.optJSONObject(i); if (on.contains(o.optString("key"))) continue; if (o.optBoolean("guest")) more = true; else items.add(person(o, "")); }
            if (more && !guests) { ListPanel.Item g = new ListPanel.Item("Show this episode's guests"); g.sub = "It can give away who turns up"; g.icon = "chevR"; g.ok = () -> { guests = true; int s = p.sel; fillRows(); p.sel = Math.min(s, p.total() - 1); p.render(); }; items.add(g); }
            if (more && guests) { items.add(ListPanel.Item.heading("Guests in this episode")); for (int i = 0; i < l.length(); i++) { JSONObject o = l.optJSONObject(i); if (o.optBoolean("guest") && !on.contains(o.optString("key"))) items.add(person(o, "")); } }
        }
        int keep = p.src == null ? 0 : p.sel;
        p.source(ListPanel.of(items), keep);
        while (p.sel < items.size() - 1 && items.get(p.sel).disabled) p.sel++;
        String from = cast == null ? "" : cast.optString("credit");
        p.setFoot(noPicture ? "This TV doesn't share its picture, so only the cast is listed. " + from : from.isEmpty() ? "" : "OK opens someone's page and closes this, its place kept. " + from);
    }
    private ListPanel.Item person(JSONObject o, String note) {
        ListPanel.Item it = new ListPanel.Item(o.optString("name"));
        String role = o.optString("role");
        String by = o.optString("by"), sub = "";
        for (String x : new String[] { note, role, by.isEmpty() ? "" : "Photo: " + by }) if (!x.isEmpty()) sub += (sub.isEmpty() ? "" : " · ") + x;
        it.sub = sub;
        it.logoName = o.optString("name");
        it.logoUrl = o.optString("photo");
        it.ok = () -> { JSObject e = a.event("who-person"); e.put("key", o.optString("key")); TunerPlayerPlugin.emit(e); };   // (the page closes the film, its place kept, and opens the person)
        return it;
    }
    private static ListPanel.Item said(String s) { ListPanel.Item it = new ListPanel.Item(s); it.info = true; it.disabled = true; return it; }

    void alpha(float f) { tags.animate().alpha(f).setDuration(320).start(); }
    void stop() { gone(); unbind(); }
}
