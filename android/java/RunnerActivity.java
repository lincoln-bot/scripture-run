package com.lincolnrunatsa.scripturerun;

import android.app.Activity;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.util.*;

public final class RunnerActivity extends Activity {
    // Intercept the game's own HTTPS origin so challenge URLs point to the
    // public game, while all web content comes from this signed package.
    static final String HOME = "https://scripture-run.vercel.app/";
    private WebView view;
    private boolean recovered;

    private void unavailable() {
        android.widget.TextView note = new android.widget.TextView(this);
        note.setGravity(Gravity.CENTER);
        note.setPadding(48,48,48,48);
        note.setTextSize(18);
        note.setTextColor(0xffffe0a0);
        note.setBackgroundColor(0xff281729);
        note.setText("Scripture Run could not start. Update Android System WebView and Chrome, then tap here to retry.");
        note.setOnClickListener(new View.OnClickListener(){ public void onClick(View v){ recreate(); } });
        setContentView(note);
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        openGame(false);
    }
    private void openGame(boolean safe) {
        try { view = new WebView(this); }
        catch (RuntimeException failure) { unavailable(); return; }
        view.setBackgroundColor(0xff1c1917);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setWebChromeClient(new WebChromeClient());
        view.setWebViewClient(new LocalGame());
        view.addJavascriptInterface(new Share(), "ScriptureShare");
        setContentView(view);
        fullscreen();
        view.loadUrl(safe ? HOME + "android.html?starter=1" : HOME);
    }

    @SuppressWarnings("deprecation")
    private void fullscreen() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) fullscreen();
    }
    @Override protected void onPause() {
        if(view != null) {
            view.evaluateJavascript("window.dispatchEvent(new Event('blur'))", null);
            view.onPause();
        }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if(view != null) view.onResume();
        fullscreen();
    }
    @Override protected void onDestroy() {
        if (view != null) {
            view.removeJavascriptInterface("ScriptureShare");
            dispose(view);
        }
        super.onDestroy();
    }

    private void dispose(WebView browser) {
        if(browser.getParent() instanceof ViewGroup)
            ((ViewGroup)browser.getParent()).removeView(browser);
        browser.destroy();
        if (browser == view) view = null;
    }

    private static String type(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".glb")) return "model/gltf-binary";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg")) return "image/jpeg";
        return "application/octet-stream";
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",
            Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    private final class LocalGame extends WebViewClient {
        @Override public boolean onRenderProcessGone(WebView browser, RenderProcessGoneDetail detail) {
            if(browser != view) return true;
            dispose(browser);
            if (!isFinishing() && !isDestroyed()) {
                if(recovered) unavailable();
                else {
                    recovered = true;
                    openGame(true);
                }
            }
            return true;
        }
        @Override public boolean shouldOverrideUrlLoading(WebView browser, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!req.isForMainFrame()) return true;
            if (u.toString().startsWith(HOME) && ("/android.html".equals(u.getPath()) ||
                "/".equals(u.getPath()))) return false;
            if ("https".equals(u.getScheme()) && "www.instagram.com".equals(u.getHost())) {
                try { startActivity(new Intent(Intent.ACTION_VIEW,u)); }
                catch (android.content.ActivityNotFoundException ignored) {}
            }
            return true;
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView browser, WebResourceRequest req) {
            String url = req.getUrl().toString();
            if (!req.isForMainFrame() && url.startsWith("https://qghcvtpfifvgfuwmajrn.supabase.co/rest/v1/rpc/")) return null;
            if (!url.startsWith(HOME)) return missing();
            String path = req.getUrl().getPath();
            if (path == null || path.contains("..") || path.contains("\\")) return missing();
            if ("/".equals(path)) path = "/index.html";
            try {
                String name = "game" + path;
                if (path.endsWith(".mp3")) return audio(name,req);
                return new WebResourceResponse(type(path),null,getAssets().open(name));
            } catch (IOException | IllegalArgumentException e) { return missing(); }
        }
    }
    // Android's media stack requests byte ranges even for offline music.
    private WebResourceResponse audio(String name, WebResourceRequest request) throws IOException {
        long size;
        try (AssetFileDescriptor fd = getAssets().openFd(name)) { size = fd.getLength(); }
        Map<String,String> headers = new HashMap<>();
        headers.put("Accept-Ranges","bytes");
        long start = 0, end = size-1;
        boolean partial = false;
        for (Map.Entry<String,String> h : request.getRequestHeaders().entrySet()) {
            if (!h.getKey().equalsIgnoreCase("range")) continue;
            String range = h.getValue();
            if (!range.matches("bytes=[0-9]+-[0-9]*")) continue;
            start = Long.parseLong(range.substring(6,range.indexOf('-')));
            if (!range.endsWith("-")) end = Math.min(end,Long.parseLong(range.substring(range.indexOf('-')+1)));
            if (start>end) return missing();
            partial = true;
            headers.put("Content-Range","bytes "+start+"-"+end+"/"+size);
        }
        headers.put("Content-Length",Long.toString(end-start+1));
        InputStream in=getAssets().open(name,android.content.res.AssetManager.ACCESS_RANDOM);
        if (in.skip(start)!=start) {in.close(); return missing();}
        final long length=end-start+1;
        InputStream data=new FilterInputStream(in) {
            long left=length;
            @Override public int read(byte[] b,int off,int len) throws IOException {
                if (left==0) return -1;
                int n=super.read(b,off,(int)Math.min(left,len));
                if(n>0) left-=n;
                return n;
            }
            @Override public int read() throws IOException {
                if(left==0) return -1;
                int n=super.read();
                if(n>=0) left--;
                return n;
            }
        };
        return new WebResourceResponse("audio/mpeg",null,partial?206:200,
            partial?"Partial Content":"OK",headers,data);
    }

    final class Share {
        @JavascriptInterface public boolean send(String text,String png) {
            if(text==null || !text.contains(HOME.substring(0,HOME.length()-1)) ||
                text.length()>1024 || png==null || png.length()>8000000) return false;
            Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT,text);
            if(!png.isEmpty()){
                try {
                    Uri uri=CardProvider.save(RunnerActivity.this,png);
                    send.setType("image/png").putExtra(Intent.EXTRA_STREAM,uri);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } catch(IOException | IllegalArgumentException e) { return false; }
            }
            runOnUiThread(new Runnable(){ public void run(){ startActivity(Intent.createChooser(send,"Share Scripture Run")); }});
            return true;
        }
    }
}
