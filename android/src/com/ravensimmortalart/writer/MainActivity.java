package com.ravensimmortalart.writer;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Window;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * The whole app runs from files packed inside the APK. They are served under a
 * private https address that never touches the internet, so the phone's
 * storage (IndexedDB) works normally and nothing is downloaded from anywhere.
 */
public class MainActivity extends Activity {
    private static final String HOST = "app.writer.local";
    private static final String START = "https://" + HOST + "/index.html";
    private static final int PICK_FILE = 1;
    private static final int SAVE_FILE = 2;
    private static final int SYNC_PICK = 3;
    private static final String BACKUP_DIR = "Fablesmith backups";
    private int syncPickId = 0;
    // Read aloud: the phone's own text-to-speech voice.
    private android.speech.tts.TextToSpeech tts;
    private boolean ttsReady = false;
    private final java.util.ArrayList<Object[]> ttsWaiting = new java.util.ArrayList<>();

    private WebView web;
    private Dictation dictation; // talk to type
    private ValueCallback<Uri[]> pickCallback;
    private byte[] pendingSave;
    private String pendingFile; // a document handed to Fablesmith by another app, as JSON

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#000000"));
        w.setNavigationBarColor(Color.parseColor("#000000"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#000000"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setTextZoom(100);
        // Always use the files inside this version of the app, never a copy left over from an older one.
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        try {
            int ver = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
            android.content.SharedPreferences prefs = getSharedPreferences("app", MODE_PRIVATE);
            if (prefs.getInt("ver", -1) != ver) {
                web.clearCache(true);
                prefs.edit().putInt("ver", ver).apply();
            }
        } catch (Exception ignored) { }
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        dictation = new Dictation(this, web);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
                try {
                    InputStream in = getAssets().open("www" + path);
                    return new WebResourceResponse(mime(path), "UTF-8", in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not found", null, null);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (pickCallback != null) pickCallback.onReceiveValue(null);
                pickCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(i, PICK_FILE);
                } catch (Exception e) {
                    pickCallback = null;
                    return false;
                }
                return true;
            }
        });

        handleIntent(getIntent());
        setContentView(web);
        if (state != null) web.restoreState(state);
        else web.loadUrl(START);
    }

    private static String mime(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    // ---- Answers to the page come back through window.__writerNative(id, ok, data) ----
    private void callJs(final int id, final boolean ok, final String data) {
        runOnUiThread(new Runnable() { @Override public void run() {
            web.evaluateJavascript("window.__writerNative&&window.__writerNative(" + id + "," + ok + "," + org.json.JSONObject.quote(data == null ? "" : data) + ")", null);
        }});
    }
    private void background(final Runnable r) { new Thread(r).start(); }

    private android.content.SharedPreferences prefs() { return getSharedPreferences("app", MODE_PRIVATE); }

    private static String providerName(Uri u) {
        String a = u.getAuthority() == null ? "" : u.getAuthority();
        if (a.contains("google.android.apps.docs")) return "Google Drive";
        if (a.contains("dropbox")) return "Dropbox";
        if (a.contains("skydrive") || a.contains("onedrive")) return "OneDrive";
        if (a.contains("externalstorage") || a.contains("downloads") || a.contains("media")) return "this phone";
        return a;
    }
    private String displayName(Uri uri) {
        try (android.database.Cursor c = getContentResolver().query(uri, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception ignored) { }
        return "Fablesmith sync.json";
    }
    private static byte[] readAll(InputStream in) throws java.io.IOException {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private void speakNow(final int id, final String text, final float rate) {
        if (tts == null) {
            ttsWaiting.add(new Object[]{id, text, rate});
            tts = new android.speech.tts.TextToSpeech(this, new android.speech.tts.TextToSpeech.OnInitListener() {
                @Override public void onInit(int status) {
                    if (status != android.speech.tts.TextToSpeech.SUCCESS) {
                        for (Object[] w : ttsWaiting) callJs((Integer) w[0], false, "This phone has no reading voice set up. Look in Settings › Text-to-speech.");
                        ttsWaiting.clear(); tts = null; return;
                    }
                    ttsReady = true;
                    tts.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
                        @Override public void onStart(String u) { }
                        @Override public void onDone(String u) { try { callJs(Integer.parseInt(u), true, ""); } catch (Exception ignored) { } }
                        @Override public void onError(String u) { try { callJs(Integer.parseInt(u), false, "The voice stopped."); } catch (Exception ignored) { } }
                        @Override public void onStop(String u, boolean interrupted) { try { callJs(Integer.parseInt(u), true, "stopped"); } catch (Exception ignored) { } }
                    });
                    java.util.ArrayList<Object[]> w = new java.util.ArrayList<>(ttsWaiting);
                    ttsWaiting.clear();
                    for (Object[] x : w) speakNow((Integer) x[0], (String) x[1], (Float) x[2]);
                }
            });
            return;
        }
        if (!ttsReady) { ttsWaiting.add(new Object[]{id, text, rate}); return; }
        tts.setSpeechRate(rate <= 0 ? 1f : rate);
        Bundle b = new Bundle();
        tts.speak(text, android.speech.tts.TextToSpeech.QUEUE_FLUSH, b, String.valueOf(id));
    }

    @Override
    protected void onDestroy() {
        if (tts != null) { tts.shutdown(); tts = null; }
        super.onDestroy();
    }

    // ---- Automatic backups: Downloads > Fablesmith backups, one file per day, the newest 14 kept ----
    private String writeBackup(String name, byte[] data) throws Exception {
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            android.content.ContentResolver cr = getContentResolver();
            Uri col = android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            String rel = android.os.Environment.DIRECTORY_DOWNLOADS + "/" + BACKUP_DIR + "/";
            Uri target = null;
            java.util.ArrayList<String[]> mine = new java.util.ArrayList<>();
            try (android.database.Cursor c = cr.query(col, new String[]{android.provider.MediaStore.MediaColumns._ID, android.provider.MediaStore.MediaColumns.DISPLAY_NAME},
                    android.provider.MediaStore.MediaColumns.RELATIVE_PATH + "=?", new String[]{rel}, null)) {
                while (c != null && c.moveToNext()) {
                    String id = c.getString(0), n = c.getString(1);
                    if (n == null) continue;
                    if (n.equals(name)) target = android.content.ContentUris.withAppendedId(col, Long.parseLong(id));
                    else if (n.startsWith("Fablesmith backup ")) mine.add(new String[]{n, id});
                }
            }
            if (target == null) {
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "application/json");
                v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, rel);
                target = cr.insert(col, v);
            }
            if (target == null) throw new Exception("Could not make the backup file.");
            try (OutputStream out = cr.openOutputStream(target, "wt")) { out.write(data); }
            java.util.Collections.sort(mine, new java.util.Comparator<String[]>() { public int compare(String[] a, String[] b) { return b[0].compareTo(a[0]); } });
            for (int i = 13; i < mine.size(); i++) {
                try { cr.delete(android.content.ContentUris.withAppendedId(col, Long.parseLong(mine.get(i)[1])), null, null); } catch (Exception ignored) { }
            }
            return "Downloads › " + BACKUP_DIR;
        }
        java.io.File dir = new java.io.File(getExternalFilesDir(null), BACKUP_DIR);
        dir.mkdirs();
        try (java.io.FileOutputStream out = new java.io.FileOutputStream(new java.io.File(dir, name))) { out.write(data); }
        java.io.File[] all = dir.listFiles();
        if (all != null && all.length > 14) {
            java.util.Arrays.sort(all, new java.util.Comparator<java.io.File>() { public int compare(java.io.File a, java.io.File b) { return b.getName().compareTo(a.getName()); } });
            for (int i = 14; i < all.length; i++) all[i].delete();
        }
        return dir.getAbsolutePath();
    }

    /** Lets the app hand a file (backup, Word document, text) to the phone's "Save to" screen. */
    private class Bridge {
        @JavascriptInterface
        public void autoBackup(final int id, final String name, final String text) {
            background(new Runnable() { public void run() {
                try { callJs(id, true, writeBackup(name, text.getBytes(StandardCharsets.UTF_8))); }
                catch (Exception e) { callJs(id, false, "Backup failed: " + e.getMessage()); }
            }});
        }

        /** Talk to type: start or stop listening (see Dictation). */
        @JavascriptInterface
        public void startDictation(final String lang) {
            runOnUiThread(new Runnable() { @Override public void run() { dictation.start(lang); } });
        }

        @JavascriptInterface
        public void stopDictation() {
            runOnUiThread(new Runnable() { @Override public void run() { dictation.stop(); } });
        }

        /** Speak one piece of text; answers when it's finished (or stopped). */
        @JavascriptInterface
        public void speak(final int id, final String text, final float rate) {
            runOnUiThread(new Runnable() { @Override public void run() { speakNow(id, text, rate); } });
        }

        @JavascriptInterface
        public void stopSpeaking() {
            runOnUiThread(new Runnable() { @Override public void run() { ttsWaiting.clear(); if (tts != null) tts.stop(); } });
        }

        @JavascriptInterface
        public String appVersion() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
        }

        @JavascriptInterface
        public String backupPlace() {
            return android.os.Build.VERSION.SDK_INT >= 29 ? "Downloads › " + BACKUP_DIR : "Fablesmith's folder on this phone";
        }

        /** mode "open": pick the sync file the computer made. "create": start a new one. */
        @JavascriptInterface
        public void syncPick(final int id, final String mode) {
            runOnUiThread(new Runnable() { @Override public void run() {
                syncPickId = id;
                Intent i = new Intent("create".equals(mode) ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                if ("create".equals(mode)) { i.setType("application/json"); i.putExtra(Intent.EXTRA_TITLE, "Fablesmith sync.json"); }
                else { i.setType("*/*"); }
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try { startActivityForResult(i, SYNC_PICK); }
                catch (Exception e) { syncPickId = 0; callJs(id, false, "Couldn't open the file picker."); }
            }});
        }

        @JavascriptInterface
        public String syncLabel() { return prefs().getString("syncLabel", ""); }

        @JavascriptInterface
        public void syncRead(final int id) {
            background(new Runnable() { public void run() {
                String u = prefs().getString("syncUri", null);
                if (u == null) { callJs(id, true, ""); return; }
                try (InputStream in = getContentResolver().openInputStream(Uri.parse(u))) {
                    callJs(id, true, in == null ? "" : new String(readAll(in), StandardCharsets.UTF_8));
                } catch (Exception e) { callJs(id, false, "Fablesmith can't open the sync file any more. Choose it again in Backups and sync."); }
            }});
        }

        @JavascriptInterface
        public void syncWrite(final int id, final String text) {
            background(new Runnable() { public void run() {
                String u = prefs().getString("syncUri", null);
                if (u == null) { callJs(id, false, "Sync is off."); return; }
                byte[] data = text.getBytes(StandardCharsets.UTF_8);
                Uri uri = Uri.parse(u);
                try {
                    OutputStream out;
                    try { out = getContentResolver().openOutputStream(uri, "wt"); }
                    catch (Exception e) { out = getContentResolver().openOutputStream(uri, "w"); }
                    try { out.write(data); } finally { out.close(); }
                    callJs(id, true, "");
                } catch (Exception e) { callJs(id, false, "Fablesmith can't save to the sync file. Choose it again in Backups and sync."); }
            }});
        }

        @JavascriptInterface
        public boolean syncForget() {
            String u = prefs().getString("syncUri", null);
            if (u != null) {
                try { getContentResolver().releasePersistableUriPermission(Uri.parse(u), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception ignored) { }
            }
            prefs().edit().remove("syncUri").remove("syncLabel").apply();
            return true;
        }

        @JavascriptInterface
        public void saveFile(String name, String type, String content) {
            askWhereToSave(name, type, content == null ? new byte[0] : content.getBytes(StandardCharsets.UTF_8));
        }

        /** The document another app asked Fablesmith to open, once (JSON: name, data in base64), or "". */
        @JavascriptInterface
        public String takePendingFile() {
            String f = pendingFile;
            pendingFile = null;
            return f == null ? "" : f;
        }

        @JavascriptInterface
        public void saveFileBase64(String name, String type, String base64) {
            askWhereToSave(name, type, Base64.decode(base64, Base64.DEFAULT));
        }

        /** Opens Android's print screen for the laid-out pages; choose "Save as PDF" there. */
        @JavascriptInterface
        public void printPdf(final String name, final double widthIn, final double heightIn) {
            runOnUiThread(new Runnable() { @Override public void run() {
                try {
                    android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
                    android.print.PrintDocumentAdapter ad = web.createPrintDocumentAdapter(name);
                    android.print.PrintAttributes.MediaSize size = new android.print.PrintAttributes.MediaSize(
                        "writer_page", "Book page", (int) Math.round(widthIn * 1000), (int) Math.round(heightIn * 1000));
                    android.print.PrintAttributes attrs = new android.print.PrintAttributes.Builder()
                        .setMediaSize(size)
                        .setMinMargins(android.print.PrintAttributes.Margins.NO_MARGINS)
                        .build();
                    pm.print(name, ad, attrs);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Couldn't open the PDF screen.", Toast.LENGTH_LONG).show();
                }
            }});
        }
    }

    private void askWhereToSave(final String name, final String type, final byte[] data) {
        runOnUiThread(new Runnable() { @Override public void run() {
            pendingSave = data;
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType(type == null || type.isEmpty() ? "application/octet-stream" : type);
            i.putExtra(Intent.EXTRA_TITLE, name);
            try {
                startActivityForResult(i, SAVE_FILE);
            } catch (Exception e) {
                pendingSave = null;
                Toast.makeText(MainActivity.this, "Couldn't open the save screen.", Toast.LENGTH_LONG).show();
            }
        }});
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        Uri uri = (result == RESULT_OK && data != null) ? data.getData() : null;
        if (code == SYNC_PICK) {
            int id = syncPickId;
            syncPickId = 0;
            if (uri == null) { callJs(id, true, ""); return; }
            try {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            } catch (Exception e) {
                callJs(id, false, "That app doesn't let Fablesmith keep using the file. Try Google Drive, Dropbox or a folder on this phone.");
                return;
            }
            String label = displayName(uri) + " (" + providerName(uri) + ")";
            prefs().edit().putString("syncUri", uri.toString()).putString("syncLabel", label).apply();
            callJs(id, true, label);
            return;
        }
        if (code == PICK_FILE) {
            if (pickCallback != null) pickCallback.onReceiveValue(uri == null ? null : new Uri[]{uri});
            pickCallback = null;
        } else if (code == SAVE_FILE) {
            byte[] content = pendingSave;
            pendingSave = null;
            if (uri == null || content == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(uri, "w")) {
                out.write(content);
                Toast.makeText(this, "Saved.", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Couldn't save the file.", Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
        if (pendingFile != null) web.evaluateJavascript("window.__writerCheckFile && window.__writerCheckFile()", null);
    }

    // "Open with Fablesmith" / "Share to Fablesmith": read the document and keep it for the app to pick up.
    private void handleIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(action) || Intent.ACTION_EDIT.equals(action)) uri = intent.getData();
        else if (Intent.ACTION_SEND.equals(action)) uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri == null) {
            if (Intent.ACTION_SEND.equals(action) && intent.getStringExtra(Intent.EXTRA_TEXT) != null) {
                String t = intent.getStringExtra(Intent.EXTRA_TEXT);
                pendingFile = json("Shared text.txt", Base64.encodeToString(t.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));
            }
            return;
        }
        String name = "Document";
        try (android.database.Cursor c = getContentResolver().query(uri, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
        } catch (Exception ignored) {
            if (uri.getLastPathSegment() != null) name = uri.getLastPathSegment();
        }
        if (!name.matches("(?i).*\\.(docx|pdf|epub|txt|md|markdown|text|fountain|fdx)$")) {
            String type = getContentResolver().getType(uri);
            if (type == null) type = intent.getType();
            if (type != null) {
                if (type.contains("wordprocessingml")) name += ".docx";
                else if (type.contains("epub")) name += ".epub";
                else if (type.contains("pdf")) name += ".pdf";
                else if (type.contains("markdown")) name += ".md";
                else if (type.startsWith("text/")) name += ".txt";
            }
        }
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n, total = 0;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > 40 * 1024 * 1024) { Toast.makeText(this, "That file is too big to open.", Toast.LENGTH_LONG).show(); return; }
                out.write(buf, 0, n);
            }
            pendingFile = json(name, Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
        } catch (Exception e) {
            Toast.makeText(this, "Fablesmith couldn't read that file.", Toast.LENGTH_LONG).show();
        }
    }

    private static String json(String name, String b64) {
        try {
            org.json.JSONObject o = new org.json.JSONObject();
            o.put("name", name);
            o.put("data", b64);
            return o.toString();
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public void onBackPressed() {
        // Close an open window in the app first; otherwise go back a page.
        web.evaluateJavascript("(window.__writerBack && window.__writerBack()) ? 1 : 0", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String r) {
                if ("1".equals(r)) return;
                if (web.canGoBack()) web.goBack();
                else finishBack();
            }
        });
    }

    private void finishBack() { super.onBackPressed(); }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.evaluateJavascript("window.__writerResume && window.__writerResume()", null);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        if (requestCode == Dictation.PERMISSION_REQUEST && dictation != null)
            dictation.onPermission(results.length > 0 && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (dictation != null) dictation.stop(); // never keep listening in the background
        // Make the app save right away when it's put in the background.
        web.evaluateJavascript("document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('pagehide'));", null);
    }
}
