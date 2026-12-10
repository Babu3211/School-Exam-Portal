package np.smss.iemis.mobile;
import android.app.Activity;
import android.app.AlertDialog;
import android.webkit.WebView;
import org.json.JSONObject;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import android.os.Bundle;
import android.content.Intent;
import android.view.WindowManager;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
/** Official IEMIS browser in the same SMSS preview APK. */
public final class IemisBrowserActivity extends Activity {
    private ConnectorBrowser browser;
    private AsyncPageCall refreshCall;
    private boolean filled=false;
    private boolean paused=false;
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        String token=getIntent().getStringExtra("fillToken");
        SmssIemisBrowserPlugin.FillRequest request=token==null?null:SmssIemisBrowserPlugin.takeFill(token);
        if(token!=null&&request==null){finish();return;}
        String school=request==null?getIntent().getStringExtra("reviewSchool"):request.school;
        boolean pilot=school!=null&&school.matches("[0-9]{5,20}");
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        Button back = new Button(this);
        back.setText("Return to SMSS Exam Portal");
        back.setOnClickListener(v -> {if(filled)setResult(RESULT_OK);finish();});
        TextView notice = new TextView(this);
        notice.setText("Official IEMIS • Login manually • Automatic Fetch / Fill unavailable");
        layout.addView(back, new LinearLayout.LayoutParams(-1, -2));
        layout.addView(notice, new LinearLayout.LayoutParams(-1, -2));
        if(pilot){
            notice.setText(request==null?"Login → Marks → choose Class, Term, Subjects → Prepare Read → official Load → Read IEMIS Data.":"Fill: choose the SAME Class, Term and Subjects first, Prepare, then official Load. Save is manual.");
            Button prepare=new Button(this), review=new Button(this);
            prepare.setText("Prepare Read");review.setText(request==null?"Read IEMIS Data":"Fill IEMIS");review.setEnabled(false);
            layout.addView(prepare,new LinearLayout.LayoutParams(-1,-2));
            layout.addView(review,new LinearLayout.LayoutParams(-1,-2));
            prepare.setOnClickListener(v->{
                prepare.setEnabled(false);review.setEnabled(false);
                browser.armMarkObserver((grid,error)->{
                    if(isFinishing()||isDestroyed())return;
                    prepare.setEnabled(true);review.setEnabled(error==null);
                    notice.setText(error==null?(request==null?"Press official Load now. Wait until marks appear, then Read IEMIS Data. If selections change, Prepare and Load again.":"Press official Load on the same form. Do not change subjects after Load; then Fill IEMIS."):error);
                });
            });
            review.setOnClickListener(v->{
                prepare.setEnabled(false);review.setEnabled(false);
                if(request!=null){
                    new AlertDialog.Builder(this).setTitle("Fill reviewed marks?").setMessage("Confirm the school, class, term and subject. This fills form inputs only; Save is not automatic.").setNegativeButton("Cancel",(d,w)->prepare.setEnabled(true)).setOnCancelListener(d->prepare.setEnabled(true)).setPositiveButton("Fill",(d,w)->refreshAndFill(request,notice,prepare)).show();return;
                }
                browser.captureObservedMarks(school,(grid,error)->{
                    if(isFinishing()||isDestroyed())return;
                    if(error!=null){notice.setText(error);prepare.setEnabled(true);return;}
                    Intent result=new Intent();result.putExtra("reviewGrid",grid.toString());
                    setResult(RESULT_OK,result);finish();
                });
            });
        }
        browser = new ConnectorBrowser(this, ConnectorBrowser.Site.IEMIS);
        layout.addView(browser.view(), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        if(pilot){
            LinearLayout scroll=new LinearLayout(this);
            scroll.setOrientation(LinearLayout.HORIZONTAL);
            Button left=new Button(this),right=new Button(this);
            left.setText("← Left");right.setText("Right →");
            left.setContentDescription("Scroll IEMIS marks table left");
            right.setContentDescription("Scroll IEMIS marks table right");
            left.setOnClickListener(v->browser.scrollMarks(-1));
            right.setOnClickListener(v->browser.scrollMarks(1));
            scroll.addView(left,new LinearLayout.LayoutParams(0,-2,1));
            scroll.addView(right,new LinearLayout.LayoutParams(0,-2,1));
            layout.addView(scroll,new LinearLayout.LayoutParams(-1,-2));
        }
        setContentView(layout);
        browser.open();
    }
    private void refreshAndFill(SmssIemisBrowserPlugin.FillRequest request,TextView notice,Button prepare){
        if(paused||filled)return;
        WebView portal=request.portal.get();
        if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){notice.setText("SMSS Login unavailable");return;}
        try{
            String source;try(InputStream in=getAssets().open("smss-iemis-refresh.js");ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>1024*1024)throw new IllegalStateException();}source=new String(out.toByteArray(),StandardCharsets.UTF_8);
            }
            notice.setText("Rechecking saved SMSS marks and Admin session…");
            String body="return await ("+source+")(JSON.parse("+JSONObject.quote(request.handoff.toString())+"),"+JSONObject.quote(request.sessionId)+",current);";
            refreshCall=new AsyncPageCall(portal);refreshCall.start(body,(packet,error)->{
                refreshCall=null;if(paused||isFinishing()||isDestroyed())return;
                if(error!=null||packet==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){notice.setText("Saved marks or Login could not be verified. Return to SMSS.");prepare.setEnabled(true);return;}
                browser.fillObservedMarks(request.school,packet,(result,fillError)->{
                    if(paused||isFinishing()||isDestroyed())return;
                    if(fillError!=null){notice.setText(fillError);prepare.setEnabled(true);return;}
                    filled=true;notice.setText("Fill complete. Review all marks on this official form. Save only using IEMIS itself if authorized.");
                });
            });
        }catch(Exception e){notice.setText("Native refresh unavailable");prepare.setEnabled(true);}
    }
    @Override protected void onResume(){super.onResume();paused=false;}
    @Override protected void onPause() {
        paused=true;if(refreshCall!=null){refreshCall.cancel();refreshCall=null;}
        if (browser != null) browser.suspend();
        super.onPause();
    }
    @Override protected void onDestroy() {
        if (browser != null) { browser.destroy(); browser = null; }
        super.onDestroy();
    }
}
