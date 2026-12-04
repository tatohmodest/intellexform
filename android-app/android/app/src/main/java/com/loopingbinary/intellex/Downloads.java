package com.loopingbinary.intellex;

import android.app.Activity;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;
import com.getcapacitor.PluginCall;
import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.util.Collections;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * A WebView downloads nothing by itself. Files InTelleX sends (CSV and Excel exports, receipt PDFs, the
 * WhatsApp helper…) are fetched here with the app's sign-in and offered in the share sheet, so they
 * can go to WhatsApp, Drive, email or Files.
 */
final class Downloads implements DownloadListener {

    private final Activity activity;
    private final WebView webView;

    Downloads(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    @Override
    public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
        if (url == null) return;
        String name = fileName(url, contentDisposition, mimetype, null);
        if (url.startsWith("blob:")) {
            // A file made in the page itself: only the page can read it, so it hands it over (intellex-native.js).
            String js =
                "window.InTelleXApp&&window.InTelleXApp.saveBlob(" + JSONObject.quote(url) + "," + JSONObject.quote(name) + ").catch(function(){})";
            webView.post(() -> webView.evaluateJavascript(js, null));
            return;
        }
        if (url.startsWith("data:")) {
            try {
                int comma = url.indexOf(',');
                String head = url.substring(5, comma);
                String body = url.substring(comma + 1);
                byte[] bytes = head.endsWith(";base64")
                    ? Base64.decode(body, Base64.DEFAULT)
                    : URLDecoder.decode(body, "UTF-8").getBytes("UTF-8");
                String type = head.split(";")[0];
                File f = Share.write(activity, name, bytes);
                activity.runOnUiThread(() ->
                    Share.files(activity, Collections.singletonList(f), Collections.singletonList(type.isEmpty() ? mimetype : type), name)
                );
            } catch (Exception e) {
                toast(e.getMessage());
            }
            return;
        }
        fetchAndShare(activity, url, null, contentDisposition, mimetype, null);
    }

    /** Downloads with the WebView's cookies (so exports behind sign-in work), then opens the share sheet. */
    static void fetchAndShare(Activity activity, String url, String wanted, String contentDisposition, String mimetype, PluginCall call) {
        if (!url.startsWith("https://") && !url.startsWith("http://")) {
            if (call != null) call.reject("Unsupported address");
            return;
        }
        activity.runOnUiThread(() -> Toast.makeText(activity, R.string.download_started, Toast.LENGTH_SHORT).show());
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(url).openConnection();
                String cookie = CookieManager.getInstance().getCookie(url);
                if (cookie != null) conn.setRequestProperty("Cookie", cookie);
                conn.setRequestProperty("User-Agent", System.getProperty("http.agent", "") + " InTelleXApp/1.0 (Android)");
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(60000);
                conn.setInstanceFollowRedirects(true);
                int status = conn.getResponseCode();
                if (status >= 400) throw new Exception("HTTP " + status);
                String disposition = conn.getHeaderField("Content-Disposition");
                String type = conn.getContentType();
                if (type == null) type = mimetype;
                if (type != null && type.contains(";")) type = type.substring(0, type.indexOf(';')).trim();
                String name = fileName(url, disposition != null ? disposition : contentDisposition, type, wanted);
                File f;
                try (InputStream in = conn.getInputStream()) {
                    f = Share.write(activity, name, in);
                }
                String finalType = type == null || type.isEmpty() ? "application/octet-stream" : type;
                activity.runOnUiThread(() -> {
                    try {
                        Share.files(activity, Collections.singletonList(f), Collections.singletonList(finalType), name);
                        if (call != null) call.resolve();
                    } catch (Exception e) {
                        if (call != null) call.reject(e.getMessage(), e);
                    }
                });
            } catch (Exception e) {
                activity.runOnUiThread(() -> Toast.makeText(activity, activity.getString(R.string.download_failed), Toast.LENGTH_LONG).show());
                if (call != null) call.reject(e.getMessage(), e);
            } finally {
                if (conn != null) conn.disconnect();
            }
        })
            .start();
    }

    private static final Pattern STAR = Pattern.compile("filename\\*\\s*=\\s*([^']*)''([^;]+)", Pattern.CASE_INSENSITIVE);
    private static final Pattern PLAIN = Pattern.compile("filename\\s*=\\s*\"?([^\";]+)\"?", Pattern.CASE_INSENSITIVE);

    /** The name the page asked for, else the server's (filename*= first, it carries accents), else a guess. */
    static String fileName(String url, String disposition, String mimetype, String wanted) {
        if (wanted != null && !wanted.trim().isEmpty()) return Share.safeName(wanted);
        if (disposition != null) {
            try {
                Matcher m = STAR.matcher(disposition);
                if (m.find()) {
                    String cs = m.group(1).isEmpty() ? "UTF-8" : m.group(1);
                    return Share.safeName(URLDecoder.decode(m.group(2).trim(), cs));
                }
                m = PLAIN.matcher(disposition);
                if (m.find()) return Share.safeName(m.group(1).trim());
            } catch (Exception ignored) {}
        }
        return Share.safeName(URLUtil.guessFileName(url, disposition, mimetype));
    }

    private void toast(String msg) {
        activity.runOnUiThread(() -> Toast.makeText(activity, msg == null ? activity.getString(R.string.download_failed) : msg, Toast.LENGTH_LONG).show());
    }
}
