package app.tuner.player;

import android.app.Service;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;

import com.google.mlkit.common.MlKit;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.util.ArrayList;
import java.util.List;

/**
 * The words on a picture, for the clock test: ML Kit on the device, in the app's ":reader" process, so a crash in its native
 * library ends this process and not the player's. A message carries the picture; the answer, under the same number, the
 * lines ("words") and their places ("boxes": left, top, right, bottom each), or what went wrong ("trouble").
 */
public class ClockReader extends Service {
    private TextRecognizer reader;
    private final Messenger in = new Messenger(new Handler(Looper.getMainLooper(), (m) -> { read(m.what, m.getData(), m.replyTo); return true; }));

    @Override public IBinder onBind(Intent i) { return in.getBinder(); }
    @Override public void onDestroy() { if (reader != null) reader.close(); super.onDestroy(); }

    private void read(int id, Bundle d, Messenger to) {
        try {
            // (its own start-up provider is taken out in the manifest: nothing of ML Kit runs until a test does)
            if (reader == null) { MlKit.initialize(getApplicationContext()); reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS); }
            d.setClassLoader(Bitmap.class.getClassLoader());
            Bitmap pic = d.getParcelable("pic");
            if (pic == null) { tell(id, to, "no picture"); return; }
            reader.process(InputImage.fromBitmap(pic, 0)).addOnCompleteListener((task) -> {
                if (!task.isSuccessful()) { tell(id, to, task.getException() == null ? "" : task.getException().getClass().getSimpleName()); return; }
                List<String> words = new ArrayList<>();
                List<Rect> at = new ArrayList<>();
                for (Text.TextBlock b : task.getResult().getTextBlocks()) for (Text.Line l : b.getLines()) if (l.getBoundingBox() != null) { words.add(l.getText()); at.add(l.getBoundingBox()); }
                int[] boxes = new int[at.size() * 4];
                for (int i = 0; i < at.size(); i++) { Rect r = at.get(i); boxes[4 * i] = r.left; boxes[4 * i + 1] = r.top; boxes[4 * i + 2] = r.right; boxes[4 * i + 3] = r.bottom; }
                Bundle out = new Bundle();
                out.putStringArray("words", words.toArray(new String[0]));
                out.putIntArray("boxes", boxes);
                send(id, to, out);
            });
        } catch (Throwable e) { tell(id, to, e.getClass().getSimpleName()); }   // (its library may not load on a TV)
    }
    private static void tell(int id, Messenger to, String trouble) { Bundle out = new Bundle(); out.putString("trouble", trouble); send(id, to, out); }
    private static void send(int id, Messenger to, Bundle out) {
        Message m = Message.obtain(null, id);
        m.setData(out);
        try { to.send(m); } catch (RemoteException ignored) {}
    }
}
