package np.smss.iemis.mobile;

import android.app.Instrumentation;
import android.content.Context;
import android.os.SystemClock;
import android.view.View;
import android.graphics.Bitmap;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebResourceError;
import android.webkit.SslErrorHandler;
import android.net.http.SslError;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

/** Instrumented test only: locally constructed fictional HTML, no network,
 * login, real school data or form writes. Never shipped in the application APK. */
@RunWith(AndroidJUnit4.class)
public final class NativeReaderInstrumentedTest {
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    private static final String URL = "https://emis.cehrd.gov.np/marks";
    private static final String FORM =
        "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head><body>"
        + "<input disabled value='999990001 | Synthetic School'>"
        + "<select id='ddlYear'><option>2083</option></select>"
        + "<select id='ddlClass'><option>6</option></select>"
        + "<select id='ddlTerm'><option>First Term</option></select>"
        + "<select id='ddlSections'><option>All</option></select>"
        + "<button>Load</button><table><thead><tr>"
        + "<th rowspan='2'>Select</th><th rowspan='2'>S.N</th>"
        + "<th rowspan='2'>Student Name</th><th rowspan='2'>Regd. No.</th>"
        + "<th rowspan='2'>Symbol No.</th><th>English</th></tr>"
        + "<tr><th>Participation(20)</th></tr></thead><tbody><tr>"
        + "<td><input type='checkbox'></td><td>1</td><td>Synthetic Student</td>"
        + "<td>12345</td><td>S1</td><td><input type='number' max='20' value='8'></td>"
        + "</tr></tbody></table></body></html>";

    private JSONObject observation(boolean loaded, String className) throws Exception {
        return new JSONObject().put("loadConfirmed", loaded).put("route", "/marks")
            .put("context", new JSONObject().put("schoolCode", "999990001")
                .put("year", "2083").put("className", className)
                .put("term", "First Term").put("section", "All"));
    }
    private void ready(ConnectorBrowser browser) throws Exception {
        for (int i=0;i<100;i++) {
            AtomicReference<Boolean> value = new AtomicReference<>(false);
            instrumentation.runOnMainSync(() -> value.set(browser.snapshot().ready));
            if (Boolean.TRUE.equals(value.get())) return;
            SystemClock.sleep(200);
        }
        fail("Local synthetic form did not load");
    }
    private JSONObject read(ConnectorBrowser browser, JSONObject observation, boolean success) throws Exception {
        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<JSONObject> grid = new AtomicReference<>();
        AtomicReference<String> error = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> browser.readVerifiedForm(observation, (result, reason) -> {
            grid.set(result); error.set(reason); latch.countDown();
        }));
        assertTrue("Reader callback timed out", latch.await(20, TimeUnit.SECONDS));
        if (success) { assertNull(error.get()); assertNotNull(grid.get()); }
        else { assertNull(grid.get()); assertNotNull(error.get()); }
        return grid.get();
    }
    @Test public void syntheticFormReadsAndRejectsInvalidScope() throws Exception {
        AtomicReference<ConnectorBrowser> ref = new AtomicReference<>();
        Context context = instrumentation.getTargetContext();
        instrumentation.runOnMainSync(() -> {
            ConnectorBrowser browser = new ConnectorBrowser(context, ConnectorBrowser.Site.IEMIS);
            ref.set(browser);
            // loadDataWithBaseURL did not produce the normal main-frame
            // navigation lifecycle on the emulator. Route the actual request
            // entirely to local HTML; intercept every other web request too.
            WebViewClient original=browser.view().getWebViewClient();
            browser.view().getSettings().setSafeBrowsingEnabled(false);
            browser.view().setWebViewClient(new WebViewClient(){
                @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){
                    boolean fixture=URL.equals(request.getUrl().toString())&&request.isForMainFrame();
                    byte[] bytes=(fixture?FORM:"").getBytes(StandardCharsets.UTF_8);
                    return new WebResourceResponse("text/html","UTF-8",fixture?200:403,fixture?"OK":"Blocked",java.util.Collections.emptyMap(),new ByteArrayInputStream(bytes));
                }
                @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return original.shouldOverrideUrlLoading(v,r);}
                @Override public void onPageStarted(WebView v,String url,Bitmap icon){original.onPageStarted(v,url,icon);}
                @Override public void onPageFinished(WebView v,String url){original.onPageFinished(v,url);}
                @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){original.onReceivedError(v,r,e);}
                @Override public void onReceivedHttpError(WebView v,WebResourceRequest r,WebResourceResponse e){original.onReceivedHttpError(v,r,e);}
                @Override public void onReceivedSslError(WebView v,SslErrorHandler h,SslError e){original.onReceivedSslError(v,h,e);}
            });
            browser.view().measure(View.MeasureSpec.makeMeasureSpec(1080, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(1600, View.MeasureSpec.EXACTLY));
            browser.view().layout(0,0,1080,1600);
            browser.view().loadUrl(URL);
        });
        ConnectorBrowser browser = ref.get();
        try {
            ready(browser);
            JSONObject grid = read(browser, observation(true,"6"), true);
            assertEquals("marks", grid.getString("mode"));
            assertEquals("8", grid.getJSONArray("rows").getJSONArray(0).getString(4));
            assertEquals("12345", grid.getJSONArray("rows").getJSONArray(0).getString(2));
            read(browser, observation(false,"6"), false);
            read(browser, observation(true,"7"), false);
            assertEquals("8", read(browser, observation(true,"6"), true)
                .getJSONArray("rows").getJSONArray(0).getString(4));
            instrumentation.runOnMainSync(browser::invalidate);
            read(browser, observation(true,"6"), false);
        } finally {
            instrumentation.runOnMainSync(browser::destroy);
        }
    }
}
