package com.ravensimmortalart.writer;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.WebView;
import java.util.ArrayList;

/**
 * Talk to type on Android: the phone's own speech recognizer. It keeps listening (starting again
 * after each pause) until stop() is called, and sends what it hears to the page through
 * window.__fsDictation(type, text) with type 'start', 'partial', 'final', 'end' or 'error'.
 * Everything here runs on the main (UI) thread.
 */
class Dictation implements RecognitionListener {
    static final int PERMISSION_REQUEST = 4711;
    private final Activity activity;
    private final WebView web;
    private SpeechRecognizer recognizer;
    private String language = "";
    private boolean on;

    Dictation(Activity activity, WebView web) { this.activity = activity; this.web = web; }

    void start(String lang) {
        language = lang == null ? "" : lang;
        on = true;
        if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, PERMISSION_REQUEST);
            return;
        }
        listen();
    }

    /** Called from the activity when the microphone permission question is answered. */
    void onPermission(boolean granted) {
        if (!on) return;
        if (granted) listen(); else { on = false; send("error", "permission"); }
    }

    void stop() {
        boolean was = on;
        on = false;
        if (recognizer != null) { recognizer.cancel(); recognizer.destroy(); recognizer = null; }
        if (was) send("end", "");
    }

    private void listen() {
        if (!on) return;
        if (!SpeechRecognizer.isRecognitionAvailable(activity)) { on = false; send("error", "unavailable"); return; }
        if (recognizer == null) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(activity);
            recognizer.setRecognitionListener(this);
        }
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
        if (language.length() > 0) i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
        recognizer.startListening(i);
    }

    private void again() {
        web.postDelayed(new Runnable() { @Override public void run() { listen(); } }, 150);
    }

    private void send(String type, String text) {
        web.evaluateJavascript("window.__fsDictation&&window.__fsDictation(" + org.json.JSONObject.quote(type) + "," + org.json.JSONObject.quote(text == null ? "" : text) + ")", null);
    }

    private static String first(Bundle b) {
        ArrayList<String> r = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return r == null || r.isEmpty() ? "" : r.get(0);
    }

    @Override public void onReadyForSpeech(Bundle params) { send("start", ""); }
    @Override public void onPartialResults(Bundle b) { String t = first(b); if (t.length() > 0) send("partial", t); }
    @Override public void onResults(Bundle b) { String t = first(b); if (t.length() > 0) send("final", t); send("partial", ""); if (on) again(); }
    @Override public void onError(int error) {
        if (!on) return;
        if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) { again(); return; }
        on = false;
        send("error", error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "permission" : error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ? "network" : "code " + error);
    }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onRmsChanged(float rmsdB) { }
    @Override public void onBufferReceived(byte[] buffer) { }
    @Override public void onEndOfSpeech() { }
    @Override public void onEvent(int eventType, Bundle params) { }
}
