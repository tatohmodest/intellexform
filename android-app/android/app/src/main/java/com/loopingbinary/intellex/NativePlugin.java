package com.loopingbinary.intellex;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/**
 * What the InTelleX website needs from the phone that an Android WebView can't do by itself:
 * printing (window.print does nothing in a WebView: certificates, receipts, notes), the share sheet
 * (no Web Share API in a WebView) and downloads.
 *
 * Called from the page as Capacitor.nativePromise("IntellexNative", method, options).
 */
@CapacitorPlugin(name = "IntellexNative")
public class NativePlugin extends Plugin {

    /** The page being printed by printHtml: kept alive until Android has finished with it. */
    private WebView printView;

    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        r.put("platform", "android");
        r.put("print", true);
        r.put("share", true);
        // Push alerts need the app built with google-services.json (Firebase); without it, registering would fail.
        r.put("push", getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName()) != 0);
        call.resolve(r);
    }

    // ---- Printing -------------------------------------------------------------------------------

    /** Prints the page on screen (its print styles apply), through Android's print dialog. */
    @PluginMethod
    public void printPage(PluginCall call) {
        String name = jobName(call);
        getActivity().runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                PrintDocumentAdapter adapter = wv.createPrintDocumentAdapter(name);
                printManager().print(name, adapter, new PrintAttributes.Builder().build());
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    /** Prints a page given as HTML (a receipt made on the device, or a page shown in a frame). */
    @PluginMethod
    public void printHtml(PluginCall call) {
        String html = call.getString("html");
        if (html == null) {
            call.reject("No HTML to print");
            return;
        }
        String baseUrl = call.getString("baseUrl", getBridge().getServerUrl());
        String name = jobName(call);
        getActivity().runOnUiThread(() -> {
            try {
                WebView wv = new WebView(getActivity());
                wv.getSettings().setJavaScriptEnabled(false);
                wv.setWebViewClient(
                    new WebViewClient() {
                        private boolean started = false;

                        @Override
                        public void onPageFinished(WebView view, String url) {
                            if (started) return;
                            started = true;
                            try {
                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(name);
                                printManager().print(name, adapter, new PrintAttributes.Builder().build());
                                call.resolve();
                            } catch (Exception e) {
                                call.reject(e.getMessage(), e);
                            }
                        }
                    }
                );
                printView = wv;
                wv.loadDataWithBaseURL(baseUrl, html, "text/html", "UTF-8", null);
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    // ---- Sharing --------------------------------------------------------------------------------

    /**
     * Opens the share sheet with one or more files given as base64:
     * { files: [{ data, name, mimeType }], title } or, for one file, { data, name, mimeType, title }.
     */
    @PluginMethod
    public void shareFile(PluginCall call) {
        try {
            List<File> files = new ArrayList<>();
            List<String> types = new ArrayList<>();
            JSArray list = call.getArray("files", null);
            if (list != null && list.length() > 0) {
                for (int i = 0; i < list.length(); i++) {
                    JSONObject f = list.getJSONObject(i);
                    String type = f.optString("mimeType", "application/octet-stream");
                    files.add(Share.write(getContext(), f.optString("name", "file"), Base64.decode(f.getString("data"), Base64.DEFAULT)));
                    types.add(type);
                }
            } else {
                String data = call.getString("data");
                if (data == null) {
                    call.reject("No file to share");
                    return;
                }
                files.add(Share.write(getContext(), call.getString("name", "file"), Base64.decode(data, Base64.DEFAULT)));
                types.add(call.getString("mimeType", "application/octet-stream"));
            }
            String title = call.getString("title", "");
            getActivity().runOnUiThread(() -> {
                try {
                    Share.files(getActivity(), files, types, title);
                    call.resolve();
                } catch (Exception e) {
                    call.reject(e.getMessage(), e);
                }
            });
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        }
    }

    /** Opens the share sheet with text and/or a link. */
    @PluginMethod
    public void shareText(PluginCall call) {
        String text = call.getString("text", "");
        String title = call.getString("title", "");
        getActivity().runOnUiThread(() -> {
            try {
                Share.text(getActivity(), text, title);
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    /** Downloads a file from InTelleX (signed in, with this app's cookies) and opens the share sheet with it. */
    @PluginMethod
    public void downloadUrl(PluginCall call) {
        String url = call.getString("url");
        if (url == null) {
            call.reject("No address");
            return;
        }
        Downloads.fetchAndShare(getActivity(), url, call.getString("name"), null, null, call);
    }


    // ---- Helpers --------------------------------------------------------------------------------

    private PrintManager printManager() {
        return (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
    }

    private String jobName(PluginCall call) {
        String n = call.getString("name", "InTelleX");
        return (n == null || n.trim().isEmpty()) ? "InTelleX" : n.trim();
    }
}
