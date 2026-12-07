package np.smss.iemis.mobile;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

/** Read-only integration prototype: normal website navigation only. No JS bridge. */
public final class ConnectorBrowser {
    public enum Site {
        PORTAL("exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app"),
        IEMIS("emis.cehrd.gov.np");
        final String host;
        Site(String host) { this.host = host; }
        String home() { return "https://" + host + "/"; }
    }
    public static final class Snapshot {
        public final String url;
        public final long generation;
        public final boolean ready;
        Snapshot(String url, long generation, boolean ready) {
            this.url = url; this.generation = generation; this.ready = ready;
        }
    }
    public static boolean allowed(Site site, String value) {
        try {
            Uri u = Uri.parse(value);
            return "https".equals(u.getScheme()) && site.host.equalsIgnoreCase(u.getHost())
                    && (u.getPort() == -1 || u.getPort() == 443)
                    && u.getUserInfo() == null
                    && u.getEncodedAuthority() != null
                    && (u.getEncodedAuthority().equalsIgnoreCase(site.host)
                        || u.getEncodedAuthority().equalsIgnoreCase(site.host + ":443"));
        } catch (RuntimeException e) { return false; }
    }
    private final Site site;
    private final WebView web;
    private final Context context;
    private long generation = 0;
    private boolean ready = false, failed = false;
    private String url = "";
    @SuppressLint("SetJavaScriptEnabled")
    public ConnectorBrowser(Context context, Site site) {
        this.site = site;
        this.context = context.getApplicationContext();
        web = new WebView(context);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                if (!allowed(site, request.getUrl().toString())) { invalidate(); return true; }
                return false;
            }
            @Override public void onPageStarted(WebView view, String next, Bitmap icon) {
                invalidate(); failed = false;
                if (!allowed(site,next)) { failed=true; view.stopLoading(); return; }
                url = next;
            }
            @Override public void onPageFinished(WebView view, String next) {
                if (!failed && allowed(site,next) && next.equals(url) && next.equals(view.getUrl())) ready = true;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) { failed=true; invalidate(); }
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse error) {
                if (request.isForMainFrame()) { failed=true; invalidate(); }
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                failed=true; invalidate(); handler.cancel();
            }
        });
    }
    public WebView view() { return web; }
    public void open() { invalidate(); web.loadUrl(site.home()); }
    public void invalidate() { generation++; ready=false; url=""; }
    public Snapshot snapshot() {
        String actual=web.getUrl();
        return new Snapshot(actual==null?"":actual,generation,ready && allowed(site,actual) && actual.equals(url));
    }
    // Internal native API only. There is no JavascriptInterface, remote
    // plugin method or enabled UI caller. The caller must independently
    // verify the authenticated school, completed Load and scope first.
    interface ReadResult { void complete(JSONObject grid, String error); }
    void readVerifiedForm(JSONObject observation, ReadResult callback) {
        Snapshot before = snapshot();
        if (site != Site.IEMIS || !before.ready || observation == null
                || !observation.optBoolean("loadConfirmed", false)
                || observation.optJSONObject("context") == null) {
            callback.complete(null, "Verified IEMIS Load required"); return;
        }
        try {
            String source;
            try (InputStream stream = context.getAssets().open("smss-iemis-reader.js");
                 ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192]; int n;
                while ((n = stream.read(buffer)) != -1) {
                    bytes.write(buffer, 0, n);
                    if (bytes.size() > 1024 * 1024) throw new IllegalStateException("Reader too large");
                }
                source = new String(bytes.toByteArray(), StandardCharsets.UTF_8);
            }
            String script = "(function(){try{return {ok:true,grid:(" + source
                    + ")(JSON.parse(" + JSONObject.quote(observation.toString())
                    + "))};}catch(e){return {ok:false};}})()";
            web.evaluateJavascript(script, raw -> {
                Snapshot after = snapshot();
                if (!after.ready || after.generation != before.generation || !after.url.equals(before.url)) {
                    callback.complete(null, "IEMIS navigation changed"); return;
                }
                try {
                    if (raw == null || raw.length() > 8 * 1024 * 1024) throw new IllegalStateException();
                    JSONObject envelope = new JSONObject(raw);
                    JSONObject grid = envelope.optJSONObject("grid");
                    if (!envelope.optBoolean("ok") || grid == null) throw new IllegalStateException();
                    JSONObject expected = observation.getJSONObject("context"), observed = grid.getJSONObject("context");
                    for (String key : new String[]{"schoolCode","year","className","term","section","nativeExamTerm"}) {
                        if (!expected.optString(key).equals(observed.optString(key))) throw new IllegalStateException();
                    }
                    callback.complete(grid, null);
                } catch (Exception error) { callback.complete(null, "Verified form read failed"); }
            });
        } catch (Exception error) { callback.complete(null, "Bundled reader unavailable"); }
    }
    public void destroy() { invalidate(); web.stopLoading(); web.destroy(); }
}
