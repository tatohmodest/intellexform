package com.loopingbinary.intellex;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * InTelleX in an app: the live website (capacitor.config.json server.url), plus what a WebView is missing
 * (printing, sharing, downloads: NativePlugin, Downloads, assets/intellex-native.js)
 * and the Back button going back through the pages before leaving the app.
 * Alerts (classes, assignments, grades, messages, payments) come through Firebase Cloud Messaging on the
 * "intellex_alerts" channel made here, with InTelleX's own sound (res/raw/intellex_alert.wav); the page
 * registers for them (lib/push/native.ts) through the push-notifications plugin.
 */
public class MainActivity extends BridgeActivity {

    /** Pages where Back leaves the app instead of going back. */
    private static final Set<String> HOME = new HashSet<>(Arrays.asList("", "/", "/dashboard", "/welcome", "/login", "/offline.html"));

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativePlugin.class);
        super.onCreate(savedInstanceState);
        makeAlertChannel();

        WebView webView = getBridge().getWebView();
        String script = readAsset("intellex-native.js");
        if (script != null) {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                String origin = originOf(getBridge().getServerUrl());
                WebViewCompat.addDocumentStartJavaScript(webView, script, Collections.singleton(origin));
            } else {
                // Older WebViews: as soon as each page starts. The page's first scripts may run before it.
                getBridge().addWebViewListener(
                    new WebViewListener() {
                        @Override
                        public void onPageStarted(WebView view) {
                            view.evaluateJavascript(script, null);
                        }

                        @Override
                        public void onPageLoaded(WebView view) {
                            view.evaluateJavascript(script, null);
                        }
                    }
                );
            }
        }
        webView.setDownloadListener(new Downloads(this, webView));

        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        WebView wv = getBridge().getWebView();
                        if (wv.canGoBack() && !isHome(wv.getUrl())) {
                            wv.goBack();
                        } else {
                            finish();
                        }
                    }
                }
            );
    }

    /** The channel every InTelleX alert uses: heads-up, InTelleX's sound, vibration, the green light. */
    private void makeAlertChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel("intellex_alerts") != null) return;
        NotificationChannel ch = new NotificationChannel("intellex_alerts", getString(R.string.alerts_channel), NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription(getString(R.string.alerts_channel_description));
        Uri sound = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/" + R.raw.intellex_alert);
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        ch.setSound(sound, attrs);
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] { 0, 80, 60, 80 });
        ch.enableLights(true);
        ch.setLightColor(0xFF00B369);
        ch.setShowBadge(true);
        nm.createNotificationChannel(ch);
    }

    private static boolean isHome(String url) {
        if (url == null) return true;
        String path = Uri.parse(url).getPath();
        if (path == null) return true;
        if (path.length() > 1 && path.endsWith("/")) path = path.substring(0, path.length() - 1);
        return HOME.contains(path);
    }

    private static String originOf(String url) {
        Uri u = Uri.parse(url);
        return u.getScheme() + "://" + u.getAuthority();
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (Exception e) {
            return null;
        }
    }
}
