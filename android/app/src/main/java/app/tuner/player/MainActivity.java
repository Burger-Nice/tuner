package app.tuner.player;

import android.app.ActivityManager;
import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TunerPlayerPlugin.class);
        super.onCreate(savedInstanceState);
        // The page is full screen and always moving by transforms (rows sliding in, the guide scrolling): let the WebView
        // raster the parts just outside the screen ahead of time, so a row that slides in is drawn already (Android's
        // advice for a WebView that is visible and animating).
        preRaster(true);
        // If the TV runs low on memory and kills the web page, reload it instead of letting Android close the
        // whole app (and any game playing in the full-screen player).
        getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // error reports: the page died (the open "reloads by itself" item): a crash or a low-memory kill, and the memory
                try { Reports.webviewGone(MainActivity.this, detail.didCrash(), detail.rendererPriorityAtExit()); } catch (Throwable ignored) {}
                runOnUiThread(MainActivity.this::recreate);
                return true;
            }
        });
    }

    @Override
    public void onPause() {
        super.onPause();
        // While the full-screen player is up, keep the app running underneath so it can
        // send scores and save progress.
        if (PlayerActivity.launching || PlayerActivity.current != null) {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().onResume();
                getBridge().getWebView().resumeTimers();
            }
            // ...but hidden behind the player the page needs no tiles drawn ahead: let them go while he watches (the
            // renderer was killed for memory behind the player once, AIRGLOW-3). Back on when the app is in front again.
            preRaster(false);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        preRaster(true);
    }

    // A TV with little memory (about 2 GB, or one Android itself calls low) never draws ahead: the page's renderer crashed on
    // such a TV with it on (AIRGLOW-5), and a row drawn a moment later beats the whole app reloading.
    private Boolean small;
    private boolean smallTv() {
        if (small == null) {
            ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
            if (am != null) am.getMemoryInfo(m);
            small = am != null && (am.isLowRamDevice() || m.totalMem < 2300L * 1024 * 1024);
        }
        return small;
    }

    private void preRaster(boolean want) {
        boolean on = want && !smallTv();
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv == null) return;   // (set every time: after a recreate() the new WebView starts with it off)
        wv.getSettings().setOffscreenPreRaster(on);
        Reports.preRaster = on;
    }
}
