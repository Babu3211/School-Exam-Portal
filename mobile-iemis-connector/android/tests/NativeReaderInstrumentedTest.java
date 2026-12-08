package np.smss.iemis.mobile;

import android.app.Instrumentation;
import android.app.Activity;
import android.content.Intent;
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
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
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
    private static final String MARKS_PAGE = "https://emis.cehrd.gov.np/result-processing/result-entry";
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
    // Native callback transport only: a local blank document, no remote
    // page, no IEMIS operations and no real records.
    @Test public void asyncNativeTransportResolvesAndRejects() throws Exception {
        AtomicReference<WebView> webRef=new AtomicReference<>();
        CountDownLatch loaded=new CountDownLatch(1);
        instrumentation.runOnMainSync(()->{
            WebView web=new WebView(instrumentation.getTargetContext());
            webRef.set(web);
            web.getSettings().setJavaScriptEnabled(true);
            web.getSettings().setBlockNetworkLoads(true);
            web.setWebViewClient(new WebViewClient(){
                @Override public void onPageFinished(WebView v,String url){loaded.countDown();}
            });
            web.loadDataWithBaseURL(null,"<html><body>Local fixture</body></html>","text/html","UTF-8",null);
        });
        WebView web=webRef.get();
        try{
            assertTrue("Local fixture ready",loaded.await(20,TimeUnit.SECONDS));
            CountDownLatch good=new CountDownLatch(1);
            AtomicReference<JSONObject> value=new AtomicReference<>();
            AtomicReference<String> error=new AtomicReference<>();
            instrumentation.runOnMainSync(()->new AsyncPageCall(web).start(
                "return await new Promise(resolve=>setTimeout(()=>resolve({testValue:8}),300));",(v,e)->{value.set(v);error.set(e);good.countDown();}));
            assertTrue("Native promise callback",good.await(30,TimeUnit.SECONDS));
            assertNull(error.get());assertNotNull(value.get());assertEquals(8,value.get().getInt("testValue"));
            CountDownLatch bad=new CountDownLatch(1);
            instrumentation.runOnMainSync(()->new AsyncPageCall(web).start(
                "throw Error('Fictional failure');",(v,e)->{value.set(v);error.set(e);bad.countDown();}));
            assertTrue("Native failure callback",bad.await(30,TimeUnit.SECONDS));
            assertNull(value.get());assertNotNull(error.get());
            CountDownLatch cancelled=new CountDownLatch(1);
            instrumentation.runOnMainSync(()->{
                AsyncPageCall call=new AsyncPageCall(web);
                call.start("return await Promise.resolve({testValue:9});",(v,e)->cancelled.countDown());
                call.cancel();
            });
            assertFalse("Cancelled operation cannot report success",cancelled.await(2,TimeUnit.SECONDS));
        }finally{instrumentation.runOnMainSync(web::destroy);}
    }
    private String readAsset(Context ctx,String name)throws Exception{
        try(InputStream in=ctx.getAssets().open(name);ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];int n;
            while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>1024*1024)throw new IllegalStateException();}
            return new String(out.toByteArray(),StandardCharsets.UTF_8);
        }
    }
    private ConnectorBrowser offlineBrowser(String html) {return offlineBrowser(html,null);}
    private ConnectorBrowser offlineBrowser(String html, Activity host) {
        AtomicReference<ConnectorBrowser> ref = new AtomicReference<>();
        Context context = host==null?instrumentation.getTargetContext():host;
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
                    boolean fixture=(URL.equals(request.getUrl().toString())||MARKS_PAGE.equals(request.getUrl().toString()))&&request.isForMainFrame();
                    byte[] bytes=(fixture?html:"").getBytes(StandardCharsets.UTF_8);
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
            if(host!=null)host.setContentView(browser.view());
            browser.view().loadUrl(URL);
        });
        return ref.get();
    }
    // Regression diagnosis only: this synthetic document never makes a network
    // request. Check whether same-document history navigation causes the current
    // readiness guard to fail before the reader is invoked. No marks operations.
    @Test public void diagnoseSameDocumentNavigationReadiness() throws Exception {
        ConnectorBrowser browser=offlineBrowser(FORM);
        try {
            ready(browser);
            CountDownLatch moved=new CountDownLatch(1);
            AtomicReference<String> route=new AtomicReference<>();
            instrumentation.runOnMainSync(()->browser.view().evaluateJavascript(
                "history.pushState(null,'','/offline-diagnostic');location.pathname",
                value->{route.set(value);moved.countDown();}));
            assertTrue("History transition callback",moved.await(20,TimeUnit.SECONDS));
            assertEquals("\"/offline-diagnostic\"",route.get());
            AtomicReference<ConnectorBrowser.Snapshot> observed=new AtomicReference<>();
            for(int i=0;i<50;i++){
                instrumentation.runOnMainSync(()->observed.set(browser.snapshot()));
                if(observed.get().url.endsWith("/offline-diagnostic"))break;
                SystemClock.sleep(100);
            }
            assertTrue("WebView reports new route",observed.get().url.endsWith("/offline-diagnostic"));
            assertFalse("Existing guard rejects stale tracked navigation",observed.get().ready);
            CountDownLatch callback=new CountDownLatch(1);
            AtomicReference<String> error=new AtomicReference<>();
            instrumentation.runOnMainSync(()->browser.armMarkObserver((result,reason)->{
                error.set(reason);callback.countDown();
            }));
            assertTrue("Prepare callback",callback.await(10,TimeUnit.SECONDS));
            assertEquals("Open the IEMIS Marks form first",error.get());
            instrumentation.runOnMainSync(browser::openMarksPageForReview);
            ready(browser);
            instrumentation.runOnMainSync(()->observed.set(browser.snapshot()));
            assertEquals(MARKS_PAGE,observed.get().url);
            assertTrue("Normal full navigation restores verified readiness",observed.get().ready);
            assertFalse("Prior navigation snapshot must be obsolete",observed.get().generation==0);
        } finally {
            instrumentation.runOnMainSync(browser::destroy);
        }
    }
    @Test public void syntheticFormReadsAndRejectsInvalidScope() throws Exception {
        ConnectorBrowser browser=offlineBrowser(FORM);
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
    // Actual packaged writer in an intercepted local fictional document.
    // No official server request and no Save submission is permitted.
    @Test public void packagedWriterFillsFictionalControlsWithoutSave() throws Exception {
        JSONObject fixture=new JSONObject(readAsset(instrumentation.getContext(),"mobile-fill-fixture.json"));
        String writer=readAsset(instrumentation.getTargetContext(),"smss-iemis-writer.js");
        JSONObject observation=fixture.getJSONObject("observation"),packet=fixture.getJSONObject("packet");
        assertEquals("999990001",observation.getJSONObject("context").getString("schoolCode"));
        Intent intent=new Intent().setClassName(instrumentation.getTargetContext().getPackageName(),"np.smss.iemis.mobile.OfflineFixtureActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Activity host=instrumentation.startActivitySync(intent);
        ConnectorBrowser browser=offlineBrowser(fixture.getString("html"),host);
        try{
            ready(browser);
            assertEquals("",read(browser,observation,true).getJSONArray("rows").getJSONArray(0).getString(4));
            CountDownLatch finished=new CountDownLatch(1);
            AtomicReference<JSONObject> reply=new AtomicReference<>();
            AtomicReference<String> err=new AtomicReference<>();
            String operation="const r=await ("+writer+")(JSON.parse("+JSONObject.quote(observation.toString())+"),JSON.parse("+JSONObject.quote(packet.toString())+"),current);return {result:r,value:document.querySelector('input[type=number]').value,selected:document.querySelector('input[type=checkbox]').checked,saves:window.fixtureSaves};";
            instrumentation.runOnMainSync(()->new AsyncPageCall(browser.view()).start(operation,(v,e)->{reply.set(v);err.set(e);finished.countDown();}));
            assertTrue("Fictional writer callback",finished.await(30,TimeUnit.SECONDS));assertNull(err.get());assertNotNull(reply.get());
            JSONObject value=reply.get();
            assertTrue(value.getJSONObject("result").getBoolean("filled"));
            assertFalse(value.getJSONObject("result").getBoolean("saved"));
            assertEquals("8",value.getString("value"));assertTrue(value.getBoolean("selected"));assertEquals(0,value.getInt("saves"));
            assertEquals("8",read(browser,observation,true).getJSONArray("rows").getJSONArray(0).getString(4));
            CountDownLatch stale=new CountDownLatch(1);
            instrumentation.runOnMainSync(()->new AsyncPageCall(browser.view()).start(operation,(v,e)->{reply.set(v);err.set(e);stale.countDown();}));
            assertTrue("Stale target rejected",stale.await(30,TimeUnit.SECONDS));assertNull(reply.get());assertNotNull(err.get());
            assertEquals("8",read(browser,observation,true).getJSONArray("rows").getJSONArray(0).getString(4));
        }finally{instrumentation.runOnMainSync(()->{host.setContentView(new android.widget.FrameLayout(host));browser.destroy();host.finish();});}
    }
}
