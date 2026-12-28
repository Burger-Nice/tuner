package app.tuner.player;

import android.app.Service;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.Process;
import android.os.RemoteException;

import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.FloatBuffer;
import java.nio.channels.FileChannel;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;

/**
 * Who is that? the faces of a picture (design/ui-v1/who/SPEC.md), in a process of its own (":faces") that ends when the
 * player lets go of it: the models take a few hundred MB, and a crash in their native library must not take the picture down.
 * A message carries the paused picture ("pic") or a cast photo's address ("url"); the answer, under the same number, one
 * row per face: "at" (x, y, width, height as parts of the picture, and the height in pixels) and "vecs" (128 numbers each),
 * or "trouble". Nothing is written down or sent on.
 */
public class FaceReader extends Service {
    private static final int EACH = 12;
    private HandlerThread thread;
    private Messenger in;
    private OrtEnvironment env;
    private OrtSession find, tell;

    @Override public void onCreate() {
        super.onCreate();
        thread = new HandlerThread("faces", Process.THREAD_PRIORITY_BACKGROUND);
        thread.start();
        in = new Messenger(new Handler(thread.getLooper(), (m) -> { read(m.what, m.getData(), m.replyTo); return true; }));
    }
    @Override public IBinder onBind(Intent i) { return in.getBinder(); }
    @Override public void onDestroy() {
        super.onDestroy();
        new Handler(Looper.getMainLooper()).post(() -> Process.killProcess(Process.myPid()));   // (its memory goes back at once: only this service lives here)
    }

    private void read(int id, Bundle d, Messenger to) {
        Bundle out = new Bundle();
        try {
            d.setClassLoader(Bitmap.class.getClassLoader());
            Bitmap pic = d.getParcelable("pic");
            if (pic == null) {
                int[] code = new int[1];
                pic = fetch(d.getString("url", ""), code);
                if (pic == null) { if (code[0] == 404 || code[0] == 410) out.putFloatArray("at", new float[0]); else out.putString("trouble", "photo " + code[0]); send(id, to, out); return; }
            }
            int w = pic.getWidth(), h = pic.getHeight();
            int[] px = new int[w * h];
            pic.getPixels(px, 0, w, 0, 0, w, h);
            pic.recycle();
            List<FaceMath.Face> l = look(px, w, h);
            float[] at = new float[l.size() * 5], vecs = new float[l.size() * 128];
            for (int i = 0; i < l.size(); i++) {
                FaceMath.Face f = l.get(i);
                at[5 * i] = (float) (f.x / w); at[5 * i + 1] = (float) (f.y / h); at[5 * i + 2] = (float) (f.w / w); at[5 * i + 3] = (float) (f.h / h); at[5 * i + 4] = (float) f.h;
                System.arraycopy(f.vec, 0, vecs, 128 * i, 128);
            }
            out.putFloatArray("at", at);
            out.putFloatArray("vecs", vecs);
        } catch (Throwable e) { out.putString("trouble", e.getClass().getSimpleName()); }   // (its library may not load on a TV)
        send(id, to, out);
    }
    private static void send(int id, Messenger to, Bundle out) {
        Message m = Message.obtain(null, id);
        m.setData(out);
        try { to.send(m); } catch (RemoteException ignored) {}
    }

    private OrtSession model(String name) throws Exception {
        try (AssetFileDescriptor f = getAssets().openFd("faces/" + name); FileInputStream s = new FileInputStream(f.getFileDescriptor())) {
            ByteBuffer b = s.getChannel().map(FileChannel.MapMode.READ_ONLY, f.getStartOffset(), f.getDeclaredLength());
            OrtSession.SessionOptions o = new OrtSession.SessionOptions();
            o.setIntraOpNumThreads(2);   // (the rest is the player's)
            o.addConfigEntry("session.intra_op.allow_spinning", "0");   // (its threads sleep between two pieces of work: a film may be playing)
            return env.createSession(b, o);
        }
    }
    private List<FaceMath.Face> look(int[] px, int w, int h) throws Exception {
        if (env == null) env = OrtEnvironment.getEnvironment();
        if (find == null) find = model("yunet.onnx");
        if (tell == null) tell = model("sface.onnx");
        FaceMath.Fit fit = FaceMath.fit(px, w, h);
        Map<String, float[]> r = new HashMap<>();
        try (OnnxTensor t = OnnxTensor.createTensor(env, FloatBuffer.wrap(fit.input), new long[] { 1, 3, FaceMath.SIDE, FaceMath.SIDE });
             OrtSession.Result a = find.run(Collections.singletonMap(find.getInputNames().iterator().next(), t))) {
            for (String n : find.getOutputNames()) r.put(n, floats((OnnxTensor) a.get(n).get()));
        }
        List<FaceMath.Face> l = FaceMath.faces(r, fit.kx, fit.ky, 0.7);
        l.sort((a, b) -> Double.compare(b.w * b.h, a.w * a.h));
        if (l.size() > EACH) l = l.subList(0, EACH);
        String in = tell.getInputNames().contains("data") ? "data" : tell.getInputNames().iterator().next();
        List<FaceMath.Face> out = new java.util.ArrayList<>();
        for (FaceMath.Face f : l) {
            float[] face = FaceMath.upright(px, w, h, f.pts);
            if (face == null) continue;
            try (OnnxTensor t = OnnxTensor.createTensor(env, FloatBuffer.wrap(face), new long[] { 1, 3, FaceMath.FACE, FaceMath.FACE });
                 OrtSession.Result a = tell.run(Collections.singletonMap(in, t))) {
                f.vec = FaceMath.unit(floats((OnnxTensor) a.get(0)));
                out.add(f);
            }
        }
        return out;
    }
    private static float[] floats(OnnxTensor t) { FloatBuffer b = t.getFloatBuffer(); float[] f = new float[b.remaining()]; b.get(f); return f; }

    /** A cast photo, no larger than it helps. code: the server's answer (0: none). */
    private static Bitmap fetch(String url, int[] code) {
        HttpURLConnection c = null;
        try {
            if (!url.startsWith("https://") && !url.startsWith("http://10.0.2.2")) return null;   // (the emulator test's photos)
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(12000);
            code[0] = c.getResponseCode();
            if (code[0] != 200) return null;
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[16384];
                int r;
                while ((r = in.read(buf)) > 0) { o.write(buf, 0, r); if (o.size() > (12 << 20)) return null; }
            }
            byte[] data = o.toByteArray();
            BitmapFactory.Options b = new BitmapFactory.Options();
            b.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data, 0, data.length, b);
            int s = 1;
            while (Math.max(b.outWidth, b.outHeight) / (s * 2) >= 700) s *= 2;
            b.inJustDecodeBounds = false;
            b.inSampleSize = s;
            return BitmapFactory.decodeByteArray(data, 0, data.length, b);
        } catch (Exception e) { return null; } finally { if (c != null) c.disconnect(); }
    }
}
