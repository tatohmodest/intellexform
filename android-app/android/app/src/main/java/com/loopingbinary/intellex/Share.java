package com.loopingbinary.intellex;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/** The Android share sheet, for files InTelleX made or downloaded (receipt PDFs, CSV and Excel exports…). */
final class Share {

    private Share() {}

    /** A folder in the app's cache that only this app can read; FileProvider hands out each file to the app chosen. */
    static File folder(Context ctx) {
        File dir = new File(ctx.getCacheDir(), "shared");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    /** A safe file name: no folders, nothing Android or the receiving app would refuse. */
    static String safeName(String name) {
        String n = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        while (n.startsWith(".")) n = n.substring(1);
        if (n.isEmpty()) n = "intellex-file";
        if (n.length() > 120) n = n.substring(n.length() - 120);
        return n;
    }

    static File write(Context ctx, String name, byte[] data) throws IOException {
        File f = new File(folder(ctx), safeName(name));
        try (FileOutputStream out = new FileOutputStream(f)) {
            out.write(data);
        }
        return f;
    }

    static File write(Context ctx, String name, InputStream in) throws IOException {
        File f = new File(folder(ctx), safeName(name));
        try (FileOutputStream out = new FileOutputStream(f)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
        return f;
    }

    static void files(Activity activity, List<File> files, List<String> types, String title) {
        String authority = activity.getPackageName() + ".fileprovider";
        ArrayList<Uri> uris = new ArrayList<>();
        for (File f : files) uris.add(FileProvider.getUriForFile(activity, authority, f));
        String type = types.size() == 1 ? types.get(0) : commonType(types);

        Intent send;
        if (uris.size() == 1) {
            send = new Intent(Intent.ACTION_SEND);
            send.putExtra(Intent.EXTRA_STREAM, uris.get(0));
        } else {
            send = new Intent(Intent.ACTION_SEND_MULTIPLE);
            send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
        }
        send.setType(type == null || type.isEmpty() ? "application/octet-stream" : type);
        if (title != null && !title.isEmpty()) send.putExtra(Intent.EXTRA_TITLE, title);
        ClipData clip = ClipData.newRawUri(title == null ? "" : title, uris.get(0));
        for (int i = 1; i < uris.size(); i++) clip.addItem(new ClipData.Item(uris.get(i)));
        send.setClipData(clip);
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        activity.startActivity(Intent.createChooser(send, title == null || title.isEmpty() ? null : title));
    }

    static void text(Activity activity, String text, String title) {
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, text);
        if (title != null && !title.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, title);
        activity.startActivity(Intent.createChooser(send, title == null || title.isEmpty() ? null : title));
    }

    /** "image/png" + "image/jpeg" → "image/*"; anything mixed → "*\/*". */
    private static String commonType(List<String> types) {
        String main = null;
        for (String t : types) {
            String m = t == null ? "" : t.split("/")[0];
            if (main == null) main = m;
            else if (!main.equals(m)) return "*/*";
        }
        return main == null || main.isEmpty() ? "*/*" : main + "/*";
    }
}
