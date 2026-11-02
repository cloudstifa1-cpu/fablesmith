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

    private WebView web;
    private ValueCallback<Uri[]> pickCallback;
    private byte[] pendingSave;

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

    /** Lets the app hand a file (backup, Word document, text) to the phone's "Save to" screen. */
    private class Bridge {
        @JavascriptInterface
        public void saveFile(String name, String type, String content) {
            askWhereToSave(name, type, content == null ? new byte[0] : content.getBytes(StandardCharsets.UTF_8));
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
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Make the app save right away when it's put in the background.
        web.evaluateJavascript("document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('pagehide'));", null);
    }
}
