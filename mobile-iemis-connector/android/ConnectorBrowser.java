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
    private long generation = 0;
    private boolean ready = false, failed = false;
    private String url = "";
    @SuppressLint("SetJavaScriptEnabled")
    public ConnectorBrowser(Context context, Site site) {
        this.site = site;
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
    public void destroy() { invalidate(); web.stopLoading(); web.destroy(); }
}
