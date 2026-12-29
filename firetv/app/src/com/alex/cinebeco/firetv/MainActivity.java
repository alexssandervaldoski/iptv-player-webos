package com.alex.cinebeco.firetv;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public final class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.androidplatform.net";
    private WebView web;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        web = new WebView(this);
        web.setBackgroundColor(0xff0a111f);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setUseWideViewPort(true);
        web.getSettings().setLoadWithOverviewMode(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        web.setWebChromeClient(new WebChromeClient());
        ConteudoLocal conteudo = new ConteudoLocal(getAssets());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame() && !origemDoApp(request.getUrl());
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!origemDoApp(request.getUrl())) return null;
                return conteudo.atender(request);
            }
        });
        setContentView(web);
        web.requestFocus();
        web.loadUrl("https://" + APP_HOST + "/");
    }

    private static boolean origemDoApp(Uri uri) {
        return "https".equals(uri.getScheme()) && APP_HOST.equals(uri.getHost());
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        // O WebView do Fire TV abre o teclado com OK, identificado como DPAD_CENTER.
        // Nos demais elementos, Enter mantém a ativação dos botões da interface web.
        if (web != null && web.hasFocus() && !web.onCheckIsTextEditor()
            && event.getKeyCode() == KeyEvent.KEYCODE_DPAD_CENTER) {
            event = new KeyEvent(event.getDownTime(), event.getEventTime(),
                event.getAction(), KeyEvent.KEYCODE_ENTER, event.getRepeatCount(), event.getMetaState());
        }
        return super.dispatchKeyEvent(event);
    }

    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        final String evento = "(function(){var e=new KeyboardEvent('keydown',"
            + "{key:'GoBack',bubbles:true,cancelable:true});"
            + "return !(document.activeElement||document.body).dispatchEvent(e);})()";
        web.evaluateJavascript(evento, consumido -> {
            if ("true".equals(consumido) || isFinishing()) return;
            if (web.canGoBack()) web.goBack();
            else finish();
        });
    }

    @Override protected void onPause() {
        super.onPause();
        if (web != null) {
            web.evaluateJavascript("document.querySelectorAll('video').forEach(function(v){v.pause()})", null);
            web.onPause();
        }
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override protected void onDestroy() {
        if (web != null) {
            setContentView(new View(this));
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
