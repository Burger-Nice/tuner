package app.tuner.player;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.os.SystemClock;
import android.view.View;

/**
 * The glow along the picture's edge when your team scores (design/ui-v1/score-lights/SPEC.md): the same pulses as the lights.
 * Ambilight takes its colours from the picture's edge, so on such a TV the wall should follow. It draws nothing between flashes.
 */
final class Glow extends View {
    private final Paint paint = new Paint();
    private long since;
    private int points, one, two;
    int drawn;   // frames drawn bright since the flash began (the emulator test reads it)

    Glow(Context c) { super(c); setVisibility(GONE); }

    void flash(int points, int one, int two) {
        if (getVisibility() == VISIBLE) return;   // (one is still on)
        this.points = points; this.one = one; this.two = two;
        drawn = 0;
        since = SystemClock.uptimeMillis();
        setVisibility(VISIBLE);
        invalidate();
    }
    @Override protected void onDraw(Canvas c) {
        // (its own clock, not an Animator: those jump to the end where the TV's animations are switched off)
        long ms = SystemClock.uptimeMillis() - since;
        if (ms >= Cheer.length(points)) { post(() -> setVisibility(GONE)); return; }
        int rgb = ms / Cheer.PULSE % 2 == 0 ? one : two, w = getWidth(), h = getHeight(), d = h / 7;
        float level = Cheer.level(ms, points);
        if (level > 0.5f) drawn++;
        int full = Math.round(255 * level) << 24 | rgb, none = rgb;
        side(c, 0, 0, w, d, 0, 0, 0, d, full, none);
        side(c, 0, h - d, w, h, 0, h, 0, h - d, full, none);
        side(c, 0, 0, d, h, 0, 0, d, 0, full, none);
        side(c, w - d, 0, w, h, w, 0, w - d, 0, full, none);
        postInvalidateOnAnimation();
    }
    private void side(Canvas c, float l, float t, float r, float b, float x0, float y0, float x1, float y1, int from, int to) {
        paint.setShader(new LinearGradient(x0, y0, x1, y1, from, to, Shader.TileMode.CLAMP));
        c.drawRect(l, t, r, b, paint);
    }
}
