package np.smss.iemis.mobile;
import android.app.Activity;
import android.os.Bundle;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
/** Official IEMIS browser in the same SMSS preview APK. */
public final class IemisBrowserActivity extends Activity {
    private ConnectorBrowser browser;
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        Button back = new Button(this);
        back.setText("Return to SMSS Exam Portal");
        back.setOnClickListener(v -> finish());
        TextView notice = new TextView(this);
        notice.setText("Official IEMIS • Login manually • Automatic Fetch / Fill unavailable");
        layout.addView(back, new LinearLayout.LayoutParams(-1, -2));
        layout.addView(notice, new LinearLayout.LayoutParams(-1, -2));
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
