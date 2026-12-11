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
import java.util.UUID;

/** Read-only integration prototype: normal website navigation only. No JS bridge. */
public final class ConnectorBrowser {
    public enum Site {
        PORTAL("exam-portal-smss-95016.web.app"),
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
    private String observerKey = null;
    private final String persistentObserverKey="__smss_"+UUID.randomUUID().toString().replace("-","");
    private AsyncPageCall fillCall;
    private boolean formFirst=false,autoArming=false;
    private Runnable onRecordingNavigation;
    void setRecordingNavigationGuard(Runnable guard){onRecordingNavigation=guard;}
    public void enableFormFirst(){formFirst=true;}
    public void observeOfficialForm(){
        Snapshot now=snapshot();
        if(!formFirst||autoArming||observerKey!=null||!now.ready||fillCall!=null)return;
        autoArming=true;
        armMarkObserver((grid,error)->{
            autoArming=false;
            if(!unchanged(now)&&snapshot().ready)observeOfficialForm();
        });
    }
    @SuppressLint("SetJavaScriptEnabled")
    public ConnectorBrowser(Context context, Site site) {
        this.site = site;
        this.context = context.getApplicationContext();
        web = new WebView(context);
        web.setHorizontalScrollBarEnabled(true);
        web.setScrollbarFadingEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        if(site==Site.IEMIS){s.setSupportZoom(true);s.setBuiltInZoomControls(true);s.setDisplayZoomControls(false);s.setUseWideViewPort(true);}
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
            @Override public void onPageCommitVisible(WebView view, String next) {
                // A committed main-frame document is trusted only on the exact official origin.
                // SPA history changes after commit do not fire another onPageFinished.
                if (!failed && allowed(site,next) && next.equals(view.getUrl())) {
                    url=next; ready=true;
                    installMarksScrolling();
                }
            }
            @Override public void onPageFinished(WebView view, String next) {
                if (!failed && allowed(site,next) && next.equals(view.getUrl())) {
                    url=next; ready=true;
                    installMarksScrolling();
                }
            }
            @Override public void doUpdateVisitedHistory(WebView view, String next, boolean isReload) {
                // A route change invalidates all prior Load/Fill observations, not the
                // committed document. Never treat a history event as a new document commit.
                if (isReload) { clearObservation(); installMarksScrolling(); return; }
                if (ready && !failed && allowed(site,next) && next.equals(view.getUrl()) && !next.equals(url)) {
                    clearObservation(); url=next; installMarksScrolling();
                }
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
    // Local presentation only: never alter the official inputs, selections,
    // Load, Save, form values, or authenticated session. No remote code.
    public void jumpToMarks(){
        if(site!=Site.IEMIS||!snapshot().ready||fillCall!=null)return;
        try{
            web.evaluateJavascript("(function(){const r=("+asset("smss-iemis-official-layout.js")+")(document);if(r){r.table.scrollIntoView({block:'start',inline:'nearest',behavior:'auto'});}else window.scrollTo(0,0);})()",null);
        }catch(Exception ignored){}
    }
    public void enableWideMarks(){
        if(site!=Site.IEMIS||!snapshot().ready||fillCall!=null)return;
        try{
            web.evaluateJavascript("(function(){const r=("+asset("smss-iemis-own-scroll.js")+")(document);if(!r)return false;r.table.scrollIntoView({block:'start',inline:'nearest',behavior:'auto'});return true;})()",null);
        }catch(Exception ignored){}
    }
    public void zoomMarks(boolean in){
        if(site!=Site.IEMIS||!snapshot().ready||fillCall!=null)return;
        if(in)web.zoomIn();else web.zoomOut();
    }
    private void installMarksScrolling() {
        if(site!=Site.IEMIS||!ready||failed||!allowed(site,web.getUrl()))return;
        try{
            String script="(function(){if(location.origin!=='https://emis.cehrd.gov.np'||window.top!==window)return;const install=("+asset("smss-iemis-auto-scroll.js")+");install(document);})()";
            web.evaluateJavascript(script,null);
        }catch(Exception ignored){}
        observeOfficialForm();
    }
    public void scrollMarks(int direction) {
        if(site!=Site.IEMIS||!snapshot().ready||direction==0)return;
        try{
            String script="("+asset("smss-iemis-official-scroll.js")+")(document,"+(direction<0?"-1":"1")+")";
            Snapshot before=snapshot();
            web.evaluateJavascript(script,raw->{
                if("true".equals(raw)||!unchanged(before)||fillCall!=null)return;
                try{
                    String fallback="(function(){const r=("+asset("smss-iemis-own-scroll.js")+")(document);if(!r)return false;return ("+asset("smss-iemis-official-scroll.js")+")(document,"+(direction<0?"-1":"1")+");})()";
                    web.evaluateJavascript(fallback,ok->{if(!"true".equals(ok)&&unchanged(before)&&fillCall==null)web.scrollBy(direction*Math.max(120,web.getWidth()*2/3),0);});
                }catch(Exception ignored){}
            });
        }catch(Exception ignored){}
    }
    public WebView view() { return web; }
    public void open() { invalidate(); web.loadUrl(site.home()); }
    public void openAttendance(){if(site==Site.IEMIS&&formFirst&&fillCall==null){invalidate();web.loadUrl("https://emis.cehrd.gov.np/student-records/student-attendance");}}
    private void clearObservation() {
        if(onRecordingNavigation!=null)onRecordingNavigation.run();
        generation++; observerKey=null;
        if(fillCall!=null){AsyncPageCall pending=fillCall;fillCall=null;pending.cancel();}
    }
    // Pause always discards armed observations and pending native operations.
    // It must not permanently disable a committed document on resume.
    public void suspend() {
        if(formFirst){String k=JSONObject.quote(persistentObserverKey);try{web.evaluateJavascript("(function(){const o=window["+k+"];if(o)o.dispose();delete window["+k+"];})()",null);}catch(Exception ignored){}}
        clearObservation();
    }
    public void invalidate() { clearObservation(); ready=false; url=""; }
    public Snapshot snapshot() {
        String actual=web.getUrl();
        if(ready && !failed && allowed(site,actual) && !actual.equals(url)){
            // Some WebView versions report pushState/replaceState history changes
            // late or omit the callback. Fail closed for stale observations while
            // allowing a fresh user-initiated Prepare on the committed document.
            clearObservation(); url=actual;
        }
        return new Snapshot(actual==null?"":actual,generation,ready && !failed && allowed(site,actual) && actual.equals(url));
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
    private String asset(String name) throws Exception {
        try (InputStream stream = context.getAssets().open(name);
             ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192]; int n;
            while ((n=stream.read(buffer))!=-1) {
                bytes.write(buffer,0,n);
                if (bytes.size()>1024*1024) throw new IllegalStateException();
            }
            return new String(bytes.toByteArray(),StandardCharsets.UTF_8);
        }
    }
    private boolean unchanged(Snapshot before) {
        Snapshot after=snapshot();
        return before.ready && after.ready && before.generation==after.generation && before.url.equals(after.url);
    }
    // User-initiated, read-only pilot. The official site remains responsible for
    // login and Load. No remotely supplied executable code or write operation.
    void armMarkObserver(ReadResult callback) {
        Snapshot before=snapshot();
        if(site!=Site.IEMIS||!before.ready){callback.complete(null,"Open the IEMIS Marks form first");return;}
        String previous=formFirst?persistentObserverKey:observerKey, key=formFirst?persistentObserverKey:"__smss_"+UUID.randomUUID().toString().replace("-","");
        observerKey=null;
        try {
            String script="(function(){try{var old=window["+JSONObject.quote(previous==null?"":previous)+"];"+(formFirst?"if(old)return true;":"if(old)old.dispose();")
                +(formFirst?"":"if(Array.from(document.querySelectorAll('input[type=password]')).some(e=>e.getBoundingClientRect().height))return false;")
                +"Object.defineProperty(window,"+JSONObject.quote(key)+",{value:("+asset(formFirst?"smss-iemis-attendance-observer.js":"smss-iemis-observer.js")+")("+(formFirst?"true":"false")+"),configurable:true});return true;}catch(e){return false;}})()";
            web.evaluateJavascript(script, raw->{
                if(!unchanged(before)||!"true".equals(raw)){callback.complete(null,"Open the correct form and prepare again");return;}
                observerKey=key;callback.complete(new JSONObject(),null);
            });
        } catch(Exception error){callback.complete(null,"Reader unavailable");}
    }
    void captureObservedMarks(String school, ReadResult callback) {
        Snapshot before=snapshot();
        String key=observerKey;if(!formFirst)observerKey=null;
        if(site!=Site.IEMIS||!before.ready||key==null||school==null||!school.matches("[0-9]{5,20}")){
            if(formFirst)observeOfficialForm();
            callback.complete(null,formFirst?(!before.ready?"IEMIS page is not ready (R01).":"Reader not attached to this page (R02). Press official Load once, choose subjects, then Read IEMIS."):"Prepare and manually Load the form first");return;
        }
        try {
            String quoted=JSONObject.quote(key);
            String script="(function(){var o=window["+quoted+"];try{if(!o)return {error:'LOAD_NOT_OBSERVED'};"
                +(formFirst?"try{const p=o.marksPreflight("+JSONObject.quote(school)+");if(p)("+asset("smss-iemis-reader.js")+")(p,true);}catch(e){return {error:'READER_STRUCTURE'};}":"")
                +"var v=o.confirm();"
                +"if(v.context.schoolCode!=="+JSONObject.quote(school)+"||"+(formFirst?"!/^(?:20|21)[0-9]{2}$/.test(v.context.year)":"v.context.year!=='2083'")+")return {error:'SCHOOL_YEAR_MISMATCH'};"
                +"try{return {grid:("+asset("smss-iemis-reader.js")+")(v),proofKind:v.currentFormConfirmed===true?'current-form':'observed-load'};}catch(e){return {error:'READER_STRUCTURE'};}"
                +"}catch(e){return {error:['GRID_NOT_READY','LOAD_IN_PROGRESS','SCOPE_CHANGED','SUBJECT_GRID_NOT_READY','LOAD_GRID_UNCHANGED','LOAD_NOT_OBSERVED'].includes(e.message)?e.message:'FORM_SCOPE'};}finally{"+(formFirst?"":"if(o)o.dispose();delete window["+quoted+"];")+"}})()";
            web.evaluateJavascript(script,raw->{
                if(!unchanged(before)){callback.complete(null,"IEMIS navigation changed");return;}
                try {
                    if(raw==null||"null".equals(raw)){callback.complete(null,"Fresh Load or scope verification failed. Select subjects first, Prepare, then official Load.");return;}
                    if(raw.getBytes(StandardCharsets.UTF_8).length>240000){callback.complete(null,"Form exceeds safe native transfer size. Read fewer subjects per batch.");return;}
                    JSONObject envelope=new JSONObject(raw);
                    if(envelope.has("error")){
                        String reason=envelope.optString("error");
                        switch(reason){
                            case "GRID_NOT_READY": case "LOAD_IN_PROGRESS": case "SUBJECT_GRID_NOT_READY": callback.complete(null,"IEMIS table is not ready. Wait for the subjects and students, then Read again.");return;
                            case "LOAD_GRID_UNCHANGED": callback.complete(null,"Official Load did not produce a verifiable updated table. Change the class or subjects and Load again.");return;
                            case "LOAD_NOT_OBSERVED": callback.complete(null,"Official Load not recorded (R03). Press the official Load once, choose subjects, then Read IEMIS.");return;
                            case "SCHOOL_YEAR_MISMATCH": callback.complete(null,"School or year differs from verified SMSS Admin scope.");return;
                            case "READER_STRUCTURE": callback.complete(null,"IEMIS marks headings/columns are incomplete (R17). Wait for selected subjects, then Read IEMIS. No values changed.");return;
                            default: callback.complete(null,"IEMIS selection changed or scope is not verified. Load again.");return;
                        }
                    }
                    JSONObject grid=envelope.getJSONObject("grid"),scope=grid.getJSONObject("context");
                    if(!school.equals(scope.optString("schoolCode"))||!(formFirst?scope.optString("year").matches("(?:20|21)[0-9]{2}"):"2083".equals(scope.optString("year")))||!("marks".equals(grid.optString("mode"))||(formFirst&&"attendance".equals(grid.optString("mode")))))throw new IllegalStateException();
                    grid.put("loadVerified",true);
                    grid.put("proofKind",envelope.optString("proofKind","observed-load"));
                    callback.complete(grid,null);
                }catch(Exception error){callback.complete(null,"IEMIS form verification failed. Check the class, term, school and selected subjects.");}
            });
        }catch(Exception error){callback.complete(null,"Reader unavailable");}
    }
    // Explicit operator-authorized official Load and read, in the SAME WebView.
    // Do not reuse a stale observer or navigate to another page. No Save action.
    // A missed WebView commit callback on a same-origin SPA must not strand
    // the read-only reader. Check the exact current document and generation.
    void ensureOfficialPage(ReadResult callback){
        Snapshot before=snapshot();
        if(before.ready){callback.complete(new JSONObject(),null);return;}
        if(site!=Site.IEMIS||failed||!allowed(site,before.url)){callback.complete(null,"Official IEMIS page not ready (R01).");return;}
        web.evaluateJavascript("(function(){return window.top===window&&location.origin==='https://emis.cehrd.gov.np'&&document.readyState!=='loading'?location.href:null;})()",raw->{
            try{
                if(failed||generation!=before.generation||!before.url.equals(web.getUrl())||!JSONObject.quote(before.url).equals(raw))throw new IllegalStateException();
                url=before.url;ready=true;
                callback.complete(new JSONObject(),null);
            }catch(Exception e){callback.complete(null,"Official document not ready (R01).");}
        });
    }
    // Explicitly operator-authorized verification of the already loaded form.
    // Does not invoke Load, change subjects, or manufacture Load evidence.
    void verifyCurrentForm(String school,ReadResult callback){
        if(!formFirst||school==null||!school.matches("[0-9]{5,20}")||fillCall!=null){callback.complete(null,"Verified school required");return;}
        ensureOfficialPage((unused,error)->{
            if(error!=null){callback.complete(null,error);return;}
            armMarkObserver((armed,armError)->{
                if(armError!=null){callback.complete(null,armError);return;}
                Snapshot before=snapshot();
                String key=observerKey;
                if(key==null){callback.complete(null,"Reader unavailable");return;}
                try{
                    String body="const o=window["+JSONObject.quote(key)+"];if(!o||!current())return {verifyError:'Reader unavailable'};try{const v=await o.verifyCurrentForm("+JSONObject.quote(school)+",current);const g=("+asset("smss-iemis-reader.js")+")(v);return {grid:g,proofKind:'current-form'};}catch(e){return {verifyError:String(e.message||'Current form verification failed').slice(0,100)};}";
                    fillCall=new AsyncPageCall(web);fillCall.start(body,(packet,err)->{
                        fillCall=null;
                        try{
                            if(err!=null||packet==null||!unchanged(before))throw new IllegalStateException();
                            if(packet.has("verifyError")){callback.complete(null,"Current form not verified: "+packet.optString("verifyError")+". Check current selection and official Load.");return;}
                            JSONObject grid=packet.getJSONObject("grid"),scope=grid.getJSONObject("context");
                            if(!school.equals(scope.optString("schoolCode"))||!scope.optString("year").matches("(?:20|21)[0-9]{2}")||!("marks".equals(grid.optString("mode"))||"attendance".equals(grid.optString("mode"))))throw new IllegalStateException();
                            grid.put("loadVerified",true);grid.put("proofKind","current-form");
                            callback.complete(grid,null);
                        }catch(Exception e){callback.complete(null,"Current official form changed or could not be verified. No values filled.");}
                    });
                }catch(Exception e){callback.complete(null,"Current form reader unavailable");}
            });
        });
    }
    void readVisibleMarks(String school,ReadResult callback){
        if(!formFirst||school==null||!school.matches("[0-9]{5,20}")){callback.complete(null,"Verified school required");return;}
        ensureOfficialPage((ignored,error)->{
            if(error!=null){callback.complete(null,error);return;}
            Snapshot before=snapshot();
            try{
                String q=JSONObject.quote(school);
                String script="(function(){let o;try{o=("+asset("smss-iemis-attendance-observer.js")+")(true);const v=o.visibleSnapshot("+q+");return {grid:("+asset("smss-iemis-reader.js")+")(v,true)};}catch(e){return {error:'R15'};}finally{if(o)o.dispose();}})()";
                web.evaluateJavascript(script,raw->{
                    try{
                        if(!unchanged(before)||raw==null||raw.getBytes(StandardCharsets.UTF_8).length>240000)throw new IllegalStateException();
                        JSONObject envelope=new JSONObject(raw),g=envelope.getJSONObject("grid"),c=g.getJSONObject("context");
                        if(!school.equals(c.optString("schoolCode"))||!c.optString("year").matches("(?:20|21)[0-9]{2}")||!("marks".equals(g.optString("mode"))||"attendance".equals(g.optString("mode"))))throw new IllegalStateException();
                        g.put("loadVerified",false);
                        callback.complete(g,null);
                    }catch(Exception e){callback.complete(null,"Visible table not readable (R15). Check school, class, term and subjects.");}
                });
            }catch(Exception e){callback.complete(null,"Bundled reader unavailable (R16).");}
        });
    }
    void loadAndCaptureMarks(String school, ReadResult callback) {loadAndCaptureMarks(school,null,callback);}
    void loadAndCaptureMarks(String school, JSONObject expected, ReadResult callback) {
        ensureOfficialPage((ignored,error)->{
            if(error!=null){callback.complete(null,error);return;}
            loadVerifiedPage(school,expected,callback);
        });
    }
    private void loadVerifiedPage(String school, JSONObject expected, ReadResult callback) {
        Snapshot before=snapshot();
        if(!formFirst||site!=Site.IEMIS||!before.ready||school==null||!school.matches("[0-9]{5,20}")||fillCall!=null){
            callback.complete(null,"Open the official Marks or Attendance form first (R04).");return;
        }
        if(autoArming){callback.complete(null,"Reader is connecting. Try Load & Read again (R05).");return;}
        autoArming=true;
        armMarkObserver((ignored,error)->{
            autoArming=false;
            if(error!=null||!unchanged(before)||observerKey==null){
                callback.complete(null,"Reader attachment failed (R06). Stay on the official form and retry.");return;
            }
            String quoted=JSONObject.quote(observerKey);
            String body;
            try{
                String reader=asset("smss-iemis-reader.js");
                String prior=expected==null?"null":"JSON.parse("+JSONObject.quote(expected.toString())+")";
                body="const o=window["+quoted+"];if(!o||!current())return {error:'R07'};const prior="+prior+";const school="+JSONObject.quote(school)+";const read=("+reader+");const cols=g=>JSON.stringify(g.columns);const scope=g=>JSON.stringify(g.context);const ids=g=>JSON.stringify(g.rows.map(r=>r.slice(0,4)));let last='',stable=0;try{if(prior){const live=read(o.visibleSnapshot(school),true);if(scope(live)!==scope(prior)||cols(live)!==cols(prior)||ids(live)!==ids(prior))return {error:'R18'};}o.beginNativeLoad(school);}catch(e){return {error:'R08'};}const names=prior?[...new Set(prior.columns.map(c=>c.subject))]:[];const deadline=Date.now()+35000;while(current()&&Date.now()<deadline){try{if(prior&&!o.restoreNativeSubjects(school,names)){last='';stable=0;await new Promise(r=>setTimeout(r,250));continue;}const preview=read(o.visibleSnapshot(school),true);if(prior&&(scope(preview)!==scope(prior)||cols(preview)!==cols(prior)||ids(preview)!==ids(prior))){last='';stable=0;await new Promise(r=>setTimeout(r,250));continue;}const signature=JSON.stringify(preview);stable=signature===last?stable+1:0;last=signature;if(stable>=2){const v=o.confirm();if(v.context.schoolCode!==school||v.context.year!=='2083')return {error:'R09'};const verified=read(v);if(JSON.stringify(verified)!==signature)return {error:'R18'};return {ready:true};}}catch(e){if(/^SUBJECT_RESTORE_(SCOPE|EXTRA)$/.test(String(e.message)))return {error:'R18'};last='';stable=0;}await new Promise(r=>setTimeout(r,250));}return {error:'R11'};";
            }catch(Exception readerError){callback.complete(null,"Bundled Load reader unavailable (R16).");return;}
            fillCall=new AsyncPageCall(web,45000);
            fillCall.start(body,(result,loadError)->{
                fillCall=null;
                if(!unchanged(before)||loadError!=null||result==null){
                    callback.complete(null,"Official Load interrupted (R12). Stay on this page and retry.");return;
                }
                if(!result.optBoolean("ready")){
                    String code=result.optString("error","R13");
                    if(!code.matches("R[0-9]{2}"))code="R13";
                    callback.complete(null,"R18".equals(code)?"R18: Reviewed class, subjects or student roster changed. Select the intended subjects and Read IEMIS again. No values filled.":"Official Load could not be verified ("+code+"). Check selected class, term and subjects; no values were filled.");return;
                }
                captureObservedMarks(school,callback);
            });
        });
    }
    void fillObservedMarks(String school, JSONObject packet, ReadResult callback) {
        Snapshot before=snapshot();String key=observerKey;observerKey=null;
        if(site!=Site.IEMIS||!before.ready||key==null||packet==null||fillCall!=null||packet.optJSONObject("handoff")==null||packet.optJSONObject("handoff").optJSONObject("request")==null||!"marks".equals(packet.optJSONObject("handoff").optJSONObject("request").optString("mode"))){callback.complete(null,"Prepare and Load the matching Marks form again");return;}
        try {
            String k=JSONObject.quote(key),p=JSONObject.quote(packet.toString());
            String body="const o=window["+k+"];if(!o)return {fillError:'F03'};let v;try{v=o."+(formFirst?"observation":"confirm")+"();const g=("+asset("smss-iemis-reader.js")+")(v);if(g.mode!=='marks'||g.context.schoolCode!=="+JSONObject.quote(school)+")return {fillError:'F04'};}catch(e){return {fillError:'F03'};}finally{o.dispose();delete window["+k+"]; }if(v.context.schoolCode!=="+JSONObject.quote(school)+"||v.context.year!==JSON.parse("+p+").handoff.request.context.year)return {fillError:'F04'};try{return await ("+asset("smss-iemis-writer.js")+")(v,JSON.parse("+p+"),current);}catch(e){const m=String(e?.message||'');return {fillError:/source or target changed|scope changed|plan changed|Preview फेरियो/.test(m)?'F05':/input|मान स्वीकार|अन्तिम अङ्क|विद्यार्थी चयन/.test(m)?'F06':'F07'};}";
            fillCall=new AsyncPageCall(web,120000);fillCall.start(body,(value,error)->{
                fillCall=null;
                if(!unchanged(before)||error!=null||value==null){callback.complete(null,"F08: Fill interrupted or timed out. Reload IEMIS; do not Save.");return;}
                if(!value.optBoolean("filled")||value.optBoolean("saved",true)){
                    String code=value.optString("fillError","F07");
                    switch(code){
                        case "F03":callback.complete(null,"F03: Official form verification expired. Press official Load once if needed, choose subjects, then Read IEMIS. No Fill occurred.");break;
                        case "F04":callback.complete(null,"F04: School or year changed. No Fill.");break;
                        case "F05":callback.complete(null,"F05: Reviewed source, form or plan changed. Read both again.");break;
                        case "F06":callback.complete(null,"F06: IEMIS rejected or replaced an input. Reload; do not Save.");break;
                        default:callback.complete(null,"F07: Fill verification failed. Reload; do not Save.");
                    }
                    return;
                }
                callback.complete(value,null);
            });
        }catch(Exception error){callback.complete(null,"Bundled writer unavailable");}
    }
    void fillObservedAttendance(String school, JSONObject packet, ReadResult callback) {
        Snapshot before=snapshot();String key=observerKey;observerKey=null;
        if(!formFirst||site!=Site.IEMIS||!before.ready||key==null||packet==null||fillCall!=null||packet.optJSONObject("handoff")==null||packet.optJSONObject("handoff").optJSONObject("request")==null||!"attendance".equals(packet.optJSONObject("handoff").optJSONObject("request").optString("mode"))){callback.complete(null,"Prepare and Load the matching Attendance form again");return;}
        try {
            String k=JSONObject.quote(key),p=JSONObject.quote(packet.toString());
            String body="const o=window["+k+"];if(!o)return {fillError:'F03'};let v;try{v=o."+(formFirst?"observation":"confirm")+"();const g=("+asset("smss-iemis-reader.js")+")(v);if(g.mode!=='attendance'||g.context.schoolCode!=="+JSONObject.quote(school)+")return {fillError:'F04'};}catch(e){return {fillError:'F03'};}finally{o.dispose();delete window["+k+"]; }if(v.context.schoolCode!=="+JSONObject.quote(school)+"||v.context.year!==JSON.parse("+p+").handoff.request.context.year)return {fillError:'F04'};try{return await ("+asset("smss-iemis-attendance-writer.js")+")(v,JSON.parse("+p+"),current);}catch(e){const m=String(e?.message||'');return {fillError:/source or target changed|scope changed|plan changed|Preview फेरियो/.test(m)?'F05':/input|मान स्वीकार|अन्तिम अङ्क|विद्यार्थी चयन/.test(m)?'F06':'F07'};}";
            fillCall=new AsyncPageCall(web,120000);fillCall.start(body,(value,error)->{
                fillCall=null;
                if(!unchanged(before)||error!=null||value==null){callback.complete(null,"F08: Fill interrupted or timed out. Reload IEMIS; do not Save.");return;}
                if(!value.optBoolean("filled")||value.optBoolean("saved",true)){
                    String code=value.optString("fillError","F07");
                    switch(code){
                        case "F03":callback.complete(null,"F03: Official form verification expired. Press official Load once if needed, choose subjects, then Read IEMIS. No Fill occurred.");break;
                        case "F04":callback.complete(null,"F04: School or year changed. No Fill.");break;
                        case "F05":callback.complete(null,"F05: Reviewed source, form or plan changed. Read both again.");break;
                        case "F06":callback.complete(null,"F06: IEMIS rejected or replaced an input. Reload; do not Save.");break;
                        default:callback.complete(null,"F07: Fill verification failed. Reload; do not Save.");
                    }
                    return;
                }
                callback.complete(value,null);
            });
        }catch(Exception error){callback.complete(null,"Bundled writer unavailable");}
    }
    void applyManualMarks(String school,JSONObject grid,org.json.JSONArray edits,ReadResult callback){
        Snapshot before=snapshot();String key=observerKey;observerKey=null;
        if(!formFirst||site!=Site.IEMIS||!before.ready||key==null||fillCall!=null||grid==null||edits==null||!grid.optBoolean("loadVerified",false)||!"marks".equals(grid.optString("mode"))){callback.complete(null,"Fresh official Load & Read required before manual Apply.");return;}
        try{
            String k=JSONObject.quote(key);
            String body="const o=window["+k+"];if(!o)throw Error('Fresh Load required');let v;try{v=o.observation();}finally{o.dispose();delete window["+k+"]; }if(v.context.schoolCode!=="+JSONObject.quote(school)+"||v.context.year!==JSON.parse("+JSONObject.quote(grid.toString())+").context.year)throw Error('School changed');return await ("+asset("smss-iemis-manual-edit.js")+")(v,JSON.parse("+JSONObject.quote(grid.toString())+"),JSON.parse("+JSONObject.quote(edits.toString())+"),current);";
            fillCall=new AsyncPageCall(web);fillCall.start(body,(value,error)->{fillCall=null;if(!unchanged(before)||error!=null||value==null||!value.optBoolean("filled")||value.optBoolean("saved",true)){callback.complete(null,"Manual Apply not verified. Reload IEMIS; do not Save.");return;}callback.complete(value,null);});
        }catch(Exception e){callback.complete(null,"Manual Apply unavailable. Do not Save.");}
    }
    public void destroy() { invalidate(); web.stopLoading(); web.destroy(); }
}
