package np.smss.iemis.mobile;
import android.app.Activity;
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
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        String school=getIntent().getStringExtra("reviewSchool");
        boolean pilot=school!=null&&school.matches("[0-9]{5,20}");
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        Button back = new Button(this);
        back.setText("Return to SMSS Exam Portal");
        back.setOnClickListener(v -> finish());
        TextView notice = new TextView(this);
        notice.setText("Official IEMIS • Login manually • Automatic Fetch / Fill unavailable");
        layout.addView(back, new LinearLayout.LayoutParams(-1, -2));
        layout.addView(notice, new LinearLayout.LayoutParams(-1, -2));
        if(pilot){
            notice.setText("Read-only review pilot: Login manually, open Marks, Prepare, then press IEMIS Load.");
            Button prepare=new Button(this), review=new Button(this);
            prepare.setText("Prepare Read");review.setText("Review Loaded Marks");review.setEnabled(false);
            layout.addView(prepare,new LinearLayout.LayoutParams(-1,-2));
            layout.addView(review,new LinearLayout.LayoutParams(-1,-2));
            prepare.setOnClickListener(v->{
                prepare.setEnabled(false);review.setEnabled(false);
                browser.armMarkObserver((grid,error)->{
                    if(isFinishing()||isDestroyed())return;
                    prepare.setEnabled(true);review.setEnabled(error==null);
                    notice.setText(error==null?"Now press Load on the official form, then Review Loaded Marks.":error);
                });
            });
            review.setOnClickListener(v->{
                prepare.setEnabled(false);review.setEnabled(false);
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
        setContentView(layout);
        browser.open();
    }
    @Override protected void onPause() {
        if (browser != null) browser.invalidate();
        super.onPause();
    }
    @Override protected void onDestroy() {
        if (browser != null) { browser.destroy(); browser = null; }
        super.onDestroy();
    }
}
