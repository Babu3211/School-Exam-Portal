package np.smss.iemis.mobile;
import android.content.Intent;
import android.app.Activity;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.ActivityCallback;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
/** Preview-only manual login and explicit read-only review. No form writes. */
@CapacitorPlugin(name = "SmssIemisBrowser")
public final class SmssIemisBrowserPlugin extends Plugin {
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
