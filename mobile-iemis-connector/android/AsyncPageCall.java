package np.smss.iemis.mobile;
import android.webkit.WebView;
import android.os.SystemClock;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONObject;
import java.util.UUID;
/** Fixed-script native async transport; never exposes a JavaScript bridge. */
final class AsyncPageCall {
    interface Result {void done(JSONObject value,String error);}
    private final WebView web;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final String key="__smss_native_"+UUID.randomUUID().toString().replace("-","");
    private final String quoted=JSONObject.quote(key);
    private boolean ended=false;
    private long deadline;
    private final long timeoutMs;
    AsyncPageCall(WebView web){this(web,25000);}
    AsyncPageCall(WebView web,long timeoutMs){this.web=web;this.timeoutMs=Math.max(25000,Math.min(120000,timeoutMs));}
    void start(String body,Result result){
        deadline=SystemClock.elapsedRealtime()+timeoutMs;
        handler.postDelayed(()->finish(result,null,"Native operation expired; reload IEMIS before Save"),timeoutMs);
        String script="(function(){try{const state={done:false};Object.defineProperty(window,"+quoted+",{value:state,configurable:true});const current=()=>window["+quoted+"]===state;Promise.resolve().then(async()=>{"+body+"}).then(v=>{if(current()){state.result={ok:true,value:v};state.done=true;}},()=>{if(current()){state.result={ok:false};state.done=true;}});return true;}catch(e){return false;}})()";
        web.evaluateJavascript(script,raw->{if(ended)return;if(!"true".equals(raw)){finish(result,null,"Native operation could not start");return;}poll(result);});
    }
    private void poll(Result result){
        if(ended)return;
        if(SystemClock.elapsedRealtime()>deadline){finish(result,null,"Native operation expired; reload IEMIS before Save");return;}
        web.evaluateJavascript("(function(){const s=window["+quoted+"];return s&&s.done?s.result:null;})()",raw->{
            if(ended)return;
            if(raw==null||"null".equals(raw)){handler.postDelayed(()->poll(result),100);return;}
            try{
                if(raw.length()>1000000)throw new IllegalStateException();
                JSONObject r=new JSONObject(raw),v=r.optJSONObject("value");
                if(!r.optBoolean("ok")||v==null)throw new IllegalStateException();
                finish(result,v,null);
            }catch(Exception e){finish(result,null,"Native operation rejected; reload IEMIS before Save");}
        });
    }
    private void finish(Result r,JSONObject v,String error){if(ended)return;cancel();r.done(v,error);}
    void cancel(){if(ended)return;ended=true;handler.removeCallbacksAndMessages(null);try{web.evaluateJavascript("delete window["+quoted+"]",null);}catch(RuntimeException ignored){}}
}
