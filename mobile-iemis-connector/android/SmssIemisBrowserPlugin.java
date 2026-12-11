package np.smss.iemis.mobile;
import android.content.Intent;
import android.app.Activity;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.ActivityCallback;
import android.webkit.WebView;
import org.json.JSONObject;
import java.lang.ref.WeakReference;
import java.util.UUID;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
/** Preview-only manual login and explicit read-only review. No form writes. */
@CapacitorPlugin(name = "SmssIemisBrowser")
public final class SmssIemisBrowserPlugin extends Plugin {
    static final class FillRequest {
        final String token=UUID.randomUUID().toString(),sessionId,school;
        final JSONObject handoff;
        final WeakReference<WebView> portal;
        FillRequest(WebView view,JSONObject h,String id)throws Exception {this(view,h,id,false);}
        FillRequest(WebView view,JSONObject h,String id,boolean selectedYear)throws Exception {
            portal=new WeakReference<>(view);handoff=h;sessionId=id;
            JSONObject context=h.getJSONObject("request").getJSONObject("context");school=context.getString("schoolCode");
            if(!school.matches("[0-9]{5,20}")||!(selectedYear?context.getString("year").matches("(?:20|21)[0-9]{2}"):"2083".equals(context.getString("year")))||!"marks".equals(h.getJSONObject("request").getString("mode"))||id.length()>200||id.isEmpty()||h.toString().length()>48000)throw new IllegalArgumentException();
        }
    }
    static final class WorkspaceRequest {
        final String token=UUID.randomUUID().toString(),sessionId,school,className,term;
        final boolean overwrite,formFirst;
        final WeakReference<WebView> portal;
        WorkspaceRequest(WebView view,String id,String schoolCode,String klass,String exam,boolean replace,boolean direct){
            if(id==null||id.isEmpty()||id.length()>200||schoolCode==null||!schoolCode.matches("[0-9]{5,20}")||(!direct&&(klass==null||!klass.matches("([1-9]|10)")||exam==null||!exam.matches("first|second|third|final"))))throw new IllegalArgumentException();
            portal=new WeakReference<>(view);sessionId=id;school=schoolCode;className=klass;term=exam;overwrite=replace;formFirst=direct;
        }
    }
    private static WorkspaceRequest pendingWorkspace;
    private static WeakReference<IemisBrowserActivity> activeWorkspace=new WeakReference<>(null);
    static void rememberWorkspace(IemisBrowserActivity a){activeWorkspace=new WeakReference<>(a);}
    static void forgetWorkspace(IemisBrowserActivity a){if(activeWorkspace.get()==a)activeWorkspace.clear();}
    static WorkspaceRequest takeWorkspace(String token){
        WorkspaceRequest r=pendingWorkspace;pendingWorkspace=null;return r!=null&&r.token.equals(token)?r:null;
    }
    @PluginMethod public void getWorkspaceCapability(PluginCall call){
        JSObject r=new JSObject();r.put("enabled",true);r.put("qaOnly",true);r.put("formFirst",true);call.resolve(r);
        // Only reorder existing presentation in the authorized portal's
        // mobile importer; no clicks, data access, or new bridge permissions.
        getActivity().runOnUiThread(()->{
            WebView portal=getBridge().getWebView();
            if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl()))return;
            try(java.io.InputStream in=getActivity().getAssets().open("smss-portal-mobile-layout.js");java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()){
                byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>32768)return;}
                final String script=out.toString("UTF-8");
                portal.evaluateJavascript(script,null);
            }catch(Exception ignored){}
        });
    }
    @PluginMethod public void openMarksWorkspace(PluginCall call){
        getActivity().runOnUiThread(()->{
            WebView portal=getBridge().getWebView();
            if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())||pendingWorkspace!=null||pending!=null||!(Boolean.TRUE.equals(call.getBoolean("formFirst",false))?String.valueOf(call.getString("year")).matches("(?:20|21)[0-9]{2}"):"2083".equals(call.getString("year")))){call.reject("Verified portal and school required");return;}
            try{
                pendingWorkspace=new WorkspaceRequest(portal,call.getString("sessionId"),call.getString("schoolCode"),call.getString("className"),call.getString("term"),Boolean.TRUE.equals(call.getBoolean("overwrite",false)),Boolean.TRUE.equals(call.getBoolean("formFirst",false)));
                Intent intent=new Intent(getActivity(),IemisBrowserActivity.class);
                if(pendingWorkspace.formFirst){
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    IemisBrowserActivity old=activeWorkspace.get();
                    if(old!=null&&!old.isFinishing()&&!old.isDestroyed()){
                        if(old.matchesWorkspace(pendingWorkspace)){
                            pendingWorkspace=null;intent.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
                        }else{old.finish();activeWorkspace.clear();}
                    }
                    if(pendingWorkspace!=null)intent.putExtra("workspaceToken",pendingWorkspace.token);
                    getActivity().startActivity(intent);
                    JSObject reply=new JSObject();reply.put("closed",false);reply.put("saved",false);call.resolve(reply);
                }else{
                    intent.putExtra("workspaceToken",pendingWorkspace.token);
                    startActivityForResult(call,intent,"workspaceResult");
                }
            }catch(Exception e){pendingWorkspace=null;call.reject("Cannot start marks workspace");}
        });
    }
    @ActivityCallback private void workspaceResult(PluginCall call,ActivityResult result){
        pendingWorkspace=null;if(call==null)return;
        JSObject reply=new JSObject();reply.put("closed",true);reply.put("saved",false);call.resolve(reply);
    }
    private static FillRequest pending;
    static FillRequest takeFill(String token){FillRequest r=pending;pending=null;return r!=null&&r.token.equals(token)?r:null;}
    @PluginMethod public void getFillCapability(PluginCall call){JSObject r=new JSObject();r.put("enabled",true);r.put("qaOnly",true);call.resolve(r);}
    @PluginMethod public void fillReviewedMarks(PluginCall call){
        getActivity().runOnUiThread(()->{
            WebView portal=getBridge().getWebView();
            if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())||pending!=null){call.reject("Preview portal required");return;}
            try{
                JSONObject h=call.getObject("handoff");String id=call.getString("sessionId");
                if(h==null||id==null)throw new IllegalArgumentException();
                pending=new FillRequest(portal,h,id);
                Intent intent=new Intent(getActivity(),IemisBrowserActivity.class);intent.putExtra("fillToken",pending.token);
                startActivityForResult(call,intent,"fillResult");
            }catch(Exception e){pending=null;call.reject("Cannot start reviewed Fill");}
        });
    }
    @ActivityCallback private void fillResult(PluginCall call,ActivityResult result){
        pending=null;if(call==null)return;WebView portal=getBridge().getWebView();
        if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())||result.getResultCode()!=Activity.RESULT_OK){call.reject("Fill cancelled or not verified");return;}
        JSObject reply=new JSObject();reply.put("filled",true);reply.put("saved",false);call.resolve(reply);
    }
    @PluginMethod
    public void open(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            WebView portal = getBridge().getWebView();
            if (portal == null || !ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL, portal.getUrl())) {
                call.reject("Preview portal origin required");
                return;
            }
            try {
                getActivity().startActivity(new Intent(getActivity(), IemisBrowserActivity.class));
                call.resolve();
            } catch (RuntimeException error) {
                call.reject("Unable to open official IEMIS browser");
            }
        });
    }
    @PluginMethod
    public void capture(PluginCall call) {
        getActivity().runOnUiThread(()->{
            WebView portal=getBridge().getWebView();String school=call.getString("schoolCode");
            if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())
                ||school==null||!school.matches("[0-9]{5,20}")||!"2083".equals(call.getString("year"))){
                call.reject("Verified preview school required");return;
            }
            try{
                Intent intent=new Intent(getActivity(),IemisBrowserActivity.class);
                intent.putExtra("reviewSchool",school);startActivityForResult(call,intent,"captureResult");
            }catch(RuntimeException e){call.reject("Unable to open IEMIS review");}
        });
    }
    @ActivityCallback
    private void captureResult(PluginCall call,ActivityResult result){
        if(call==null)return;
        WebView portal=getBridge().getWebView();
        if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())
            ||result.getResultCode()!=Activity.RESULT_OK||result.getData()==null){call.reject("Review cancelled or portal changed");return;}
        try{
            String raw=result.getData().getStringExtra("reviewGrid");
            if(raw==null||raw.getBytes(java.nio.charset.StandardCharsets.UTF_8).length>240000)throw new IllegalStateException();
            JSObject grid=new JSObject(raw);
            if(!call.getString("schoolCode").equals(grid.getJSONObject("context").getString("schoolCode")))throw new IllegalStateException();
            JSObject reply=new JSObject();reply.put("grid",grid);reply.put("snapshotOnly",true);
            call.resolve(reply);
        }catch(Exception e){call.reject("Invalid read-only review");}
    }
}
