package np.smss.iemis.mobile;
import android.content.Intent;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
/** Launch only; no credential access or form transfer. */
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
}
