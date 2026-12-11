package np.smss.iemis.mobile;
import android.app.Activity;
import android.app.AlertDialog;
import android.webkit.WebView;
import org.json.JSONObject;
import org.json.JSONArray;
import android.widget.HorizontalScrollView;
import android.widget.ScrollView;
import android.graphics.Typeface;
import android.view.View;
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
    private AlertDialog fillProgress;
    private TextView fillProgressText;
    private boolean filled=false;
    private boolean paused=false;
    private SmssIemisBrowserPlugin.WorkspaceRequest workspace;
    private SmssIemisBrowserPlugin.FillRequest workspaceFillRequest;
    private JSONObject workspaceGrid;
    private JSONObject attendanceHandoff,excelPacket;
    private MobileExcelFiles excelCodec;
    private byte[] pendingExcelBytes,exportExcelBytes;
    private boolean excelPickerActive=false;
    private Button excelButton;
    private Button workspaceFetch,workspaceFill,workspacePrepare,workspaceRecovery,workspaceRead;
    private TextView workspaceScope,gridSummary,screenNotice,brandHeader;
    private String fillBlock="";
    private boolean recoveryFromFill=false,offerFillAfterRead=false;
    private LinearLayout reviewControls,officialTools,secondaryReviewControls;
    private Button clearReadData;
    private boolean fullView=false,manualMode=false;
    private final java.util.LinkedHashMap<String,Object> drafts=new java.util.LinkedHashMap<>();
    private Button editMode,applyManual;
    private LinearLayout manualControls;
    private android.widget.CheckBox overwriteControl;
    private LinearLayout workspaceTable,officialScroll;
    private ScrollView reviewVertical;
    private MobileMarkGrid markGrid;
    private JSONObject renderedGrid;
    private boolean renderedCompared;
    private int gridPage,gridPages;
    private Button previousPage,nextPage;
    private boolean direct(){return workspace!=null&&workspace.formFirst;}
    boolean matchesWorkspace(SmssIemisBrowserPlugin.WorkspaceRequest next){return direct()&&next.formFirst&&workspace.portal.get()!=null&&workspace.portal.get()==next.portal.get()&&workspace.sessionId.equals(next.sessionId)&&workspace.school.equals(next.school);}
    private boolean trainingRecording=false;
    private static final String IMPORTER_TITLE="SMSS • IEMIS Importer   |   V1.0.132";
    private void stopTrainingRecording(){
        trainingRecording=false;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if(brandHeader!=null)brandHeader.setText(IMPORTER_TITLE+" · Record");
    }
    private boolean trainingRoute(ConnectorBrowser.Snapshot snap){
        if(snap==null||!snap.ready||!ConnectorBrowser.allowed(ConnectorBrowser.Site.IEMIS,snap.url))return false;
        String path=android.net.Uri.parse(snap.url).getPath();
        return "/result-processing/result-entry".equals(path)||"/student-records/student-attendance".equals(path);
    }
    private void toggleTrainingRecording(){
        if(trainingRecording){stopTrainingRecording();return;}
        if(!direct()||paused||!workspaceAuthorized||workspaceBusy||browser==null||workspaceGrid==null||!workspaceGrid.optBoolean("loadVerified",false)||!trainingRoute(browser.snapshot())){
            if(screenNotice!=null)screenNotice.setText("For training recording, log in and Read a verified IEMIS form first.");
            return;
        }
        new AlertDialog.Builder(this).setTitle("Training screen recording")
            .setMessage("Use demonstration data only. Recording can expose visible student names, identifiers and marks. Do not record passwords or publish real student data. Recording permission ends on navigation or leaving this app. Start your phone recorder before enabling this mode.")
            .setNegativeButton("Cancel",null).setPositiveButton("Enable recording",(d,w)->{
                if(paused||!workspaceAuthorized||workspaceBusy||browser==null||workspaceGrid==null||!workspaceGrid.optBoolean("loadVerified",false))return;
                ConnectorBrowser.Snapshot before=browser.snapshot();
                if(!trainingRoute(before))return;
                browser.view().evaluateJavascript("(function(){return location.origin==='https://emis.cehrd.gov.np'&&window.top===window&&!Array.from(document.querySelectorAll('input[type=password]')).some(e=>e.getBoundingClientRect().height>0)})()",raw->{
                    if(paused||!workspaceAuthorized||workspaceBusy||browser==null||!"true".equals(raw)||workspaceGrid==null||!workspaceGrid.optBoolean("loadVerified",false))return;
                    ConnectorBrowser.Snapshot after=browser.snapshot();
                    if(!trainingRoute(after)||before.generation!=after.generation||!before.url.equals(after.url))return;
                    trainingRecording=true;
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    brandHeader.setText(IMPORTER_TITLE+" · REC ON");
                });
            }).show();
    }
    private void returnToPortal(){
        if(!direct()){if(filled)setResult(RESULT_OK);finish();return;}
        if(manualMode&&!drafts.isEmpty()){if(screenNotice!=null)screenNotice.setText("Apply or Cancel Edit before leaving.");return;}
        clearWorkspaceReview();pendingExcelBytes=null;exportExcelBytes=null;
        Intent intent=new Intent(this,com.smss.examportal.MainActivity.class);intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);startActivity(intent);
    }
    @Override public void onBackPressed(){returnToPortal();}
    private LinearLayout workspacePanel;
    private HorizontalScrollView workspaceHorizontal;
    private boolean workspaceBusy=false,workspaceAuthorized=false;
    private boolean replaceExisting=false;
    private Button subjectPicker;
    private String selectedSubject="", reviewedSubject="", attendanceTerm="";
    private void clearWorkspaceReview(){
        workspaceGrid=null;workspaceFillRequest=null;attendanceHandoff=null;excelPacket=null;fillBlock="";recoveryFromFill=false;offerFillAfterRead=false;workspaceBusy=false;manualMode=false;drafts.clear();
        updateManualControls();
        selectedSubject="";reviewedSubject="";attendanceTerm="";
        if(subjectPicker!=null){subjectPicker.setText("All Subjects");subjectPicker.setEnabled(false);}
        if(workspaceFetch!=null)workspaceFetch.setEnabled(false);
        if(workspaceFill!=null){workspaceFill.setEnabled(false);workspaceFill.setText("Fill IEMIS");}
        renderedGrid=null;renderedCompared=false;gridPage=0;gridPages=0;
        if(markGrid!=null)markGrid.clear();else if(workspaceTable!=null)workspaceTable.removeAllViews();
        if(workspaceHorizontal!=null)workspaceHorizontal.scrollTo(0,0);
        if(reviewVertical!=null)reviewVertical.scrollTo(0,0);
        showOfficialPane();
    }
    // Clear only app-owned read/preview/draft data; never touch the live form.
    private void confirmClearReadData(){
        if(!direct()||paused||!workspaceAuthorized||workspaceBusy||excelPickerActive||fillProgress!=null||(workspaceRead!=null&&!workspaceRead.isEnabled()&&!filled))return;
        if(workspaceGrid==null&&renderedGrid==null&&pendingExcelBytes==null){screenNotice.setText("No imported data to clear.");return;}
        new AlertDialog.Builder(this).setTitle("Clear Data?")
            .setMessage("Clear only data read into this importer, comparisons, selected Excel and local draft edits. IEMIS form, filled values and saved SMSS data remain unchanged. No Reload or Save.")
            .setNegativeButton("Cancel",null).setPositiveButton("Clear Data",(d,w)->{
                if(paused||!workspaceAuthorized||workspaceBusy||excelPickerActive||fillProgress!=null)return;
                clearWorkspaceReview();pendingExcelBytes=null;exportExcelBytes=null;filled=false;
                if(workspaceRead!=null)workspaceRead.setEnabled(true);
                if(workspaceRecovery!=null)workspaceRecovery.setVisibility(View.GONE);
                if(workspaceScope!=null)workspaceScope.setText("IEMIS Marks & Attendance Workspace");
                screenNotice.setText("Imported data cleared. Official IEMIS values unchanged. Read IEMIS again when needed.");
            }).show();
    }
    // Never retain an authorized Fill packet after cancel/failure. Keep the
    // same official WebView and restore Read controls only in an active session.
    private void recoverWorkspaceRead(Button prepare){
        clearWorkspaceReview();
        prepare.setEnabled(!paused&&!isFinishing()&&!isDestroyed());
        if(direct()&&!paused&&!isFinishing()&&!isDestroyed()&&workspaceAuthorized){
            if(workspaceRead!=null)workspaceRead.setEnabled(true);
            if(workspaceRecovery!=null){workspaceRecovery.setVisibility(View.VISIBLE);workspaceRecovery.setEnabled(true);}
        }
    }
    private void closeFillProgress(){
        if(fillProgress!=null){fillProgress.dismiss();fillProgress=null;}
        fillProgressText=null;
    }
    private void fillStage(String message){
        if(paused||isFinishing()||isDestroyed())return;
        if(fillProgressText!=null){fillProgressText.setText(message);return;}
        LinearLayout pane=new LinearLayout(this);pane.setOrientation(LinearLayout.HORIZONTAL);
        pane.setGravity(android.view.Gravity.CENTER_VERTICAL);pane.setPadding(dp(22),dp(18),dp(22),dp(18));
        android.widget.ProgressBar spinner=new android.widget.ProgressBar(this);
        spinner.setIndeterminate(true);spinner.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(MobileMarkGrid.BLUE));
        pane.addView(spinner,new LinearLayout.LayoutParams(dp(36),dp(36)));
        fillProgressText=new TextView(this);fillProgressText.setTextColor(MobileMarkGrid.NAVY);fillProgressText.setTextSize(15);fillProgressText.setPadding(dp(16),0,0,0);fillProgressText.setText(message);
        pane.addView(fillProgressText,new LinearLayout.LayoutParams(0,-2,1));
        fillProgress=new AlertDialog.Builder(this).setTitle("Fill IEMIS Marks").setView(pane).setCancelable(false).create();
        fillProgress.setCanceledOnTouchOutside(false);fillProgress.show();
    }
    private void fillResult(boolean success,String detail){
        closeFillProgress();
        if(paused||isFinishing()||isDestroyed())return;
        new AlertDialog.Builder(this).setTitle(success?"Fill Successful":"Fill Not Completed")
            .setMessage(detail).setPositiveButton("OK",null).show();
    }
    private String fillConfirmation(String subject){
        JSONObject c=workspaceGrid==null?null:workspaceGrid.optJSONObject("context");
        String scope=c==null?"":"Class "+c.optString("className")+" • "+c.optString("term")+" • "+c.optString("year")+"\n";
        int matched=renderedGrid==null?0:renderedGrid.optInt("matchedStudents");
        JSONArray changes=renderedGrid==null?null:renderedGrid.optJSONArray("changes");
        return scope+"Subject: "+(subject.isEmpty()?"All loaded subjects":subject)+"\n"+matched+" matched students • "+(changes==null?0:changes.length())+" proposed changes\n\nFill the current official form without Load or Refresh. Official Save remains manual.";
    }
    private String readAsset(String name)throws Exception{
        try(InputStream in=getAssets().open(name);ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>1024*1024)throw new IllegalStateException();}
            return new String(out.toByteArray(),StandardCharsets.UTF_8);
        }
    }
    private boolean marksGrid(JSONObject grid){return grid!=null&&"marks".equals(grid.optString("mode"));}
    private boolean attendanceGrid(JSONObject grid){return direct()&&grid!=null&&"attendance".equals(grid.optString("mode"))&&grid.optBoolean("loadVerified",false);}
    private void showCapture(JSONObject grid,TextView notice)throws Exception{
        workspaceGrid=grid;attendanceHandoff=null;excelPacket=null;drawWorkspace(grid,false);
        boolean marks=marksGrid(grid),attendance=attendanceGrid(grid);workspaceFetch.setEnabled(marks||attendance);
        if(subjectPicker!=null){subjectPicker.setEnabled(marks||attendance);subjectPicker.setText(marks?"All Subjects":"All Months");}
        JSONObject c=grid.getJSONObject("context");
        if(attendance)attendanceTerm=c.optString("nativeExamTerm","first");
        if(attendance&&attendanceTerm.isEmpty())attendanceTerm="first"; // legacy provider calendar key only; attendance is month-based
        if(pendingExcelBytes!=null)notice.setText("Excel ready; select the matching subject/month and review.");
        if(direct())workspaceScope.setText((attendance?"Attendance":"Marks")+" • Class "+c.optString("className")+" • "+c.optString("term")+" • "+c.optString("year"));
        if(direct())workspaceRecovery.setVisibility(grid.optBoolean("loadVerified",false)?View.GONE:View.VISIBLE);
        updateManualControls();
        notice.setText(marks?(grid.optBoolean("loadVerified",false)?"IEMIS Read complete. Read SMSS Data for selected subject(s).":"IEMIS table read-only until official Load is verified."):"Attendance: select one or all loaded months, then Read SMSS Data.");
        if("current-form".equals(grid.optString("proofKind")))notice.setText("Current loaded form verified by operator. Read SMSS, compare and Fill. No Reload.");
        if(pendingExcelBytes!=null)notice.setText("Excel selected. Choose matching subject/month, then Excel → Review selected Excel.");
    }
    private void chooseSubject(TextView notice){
        if(!direct()||!workspaceAuthorized||workspaceBusy||paused||(!marksGrid(workspaceGrid)&&!attendanceGrid(workspaceGrid))||filled)return;
        final JSONObject captured=workspaceGrid;
        try{
            java.util.LinkedHashSet<String> names=new java.util.LinkedHashSet<>();
            JSONArray cols=captured.getJSONArray("columns");
            boolean attendance=attendanceGrid(captured);
            for(int i=0;i<cols.length();i++)names.add(cols.getJSONObject(i).getString(attendance?"label":"subject"));
            String[] values=new String[names.size()+1];values[0]="";int pos=1;for(String n:names)values[pos++]=n;
            String[] labels=values.clone();labels[0]=attendance?"All loaded months":"All loaded subjects";
            new AlertDialog.Builder(this).setTitle(attendance?"Choose attendance month":"Choose subject for SMSS marks").setItems(labels,(dialog,which)->{
                if(paused||!workspaceAuthorized||workspaceBusy||workspaceGrid!=captured||filled)return;
                selectedSubject=values[which];reviewedSubject="";workspaceFillRequest=null;attendanceHandoff=null;excelPacket=null;fillBlock="";workspaceFill.setText("Fill IEMIS");workspaceFill.setEnabled(false);
                subjectPicker.setText(which==0?(attendance?"All Months":"All Subjects"):labels[which]);subjectPicker.setContentDescription(labels[which]);workspaceFetch.setEnabled(!manualMode);
                try{drawWorkspace(captured,false);notice.setText("Read SMSS Data for "+labels[which]+". No unselected values are changed.");}
                catch(Exception e){clearWorkspaceReview();notice.setText("Read IEMIS again.");}
            }).setNegativeButton("Cancel",null).show();
        }catch(Exception e){clearWorkspaceReview();notice.setText("Read IEMIS again.");}
    }
    private int dp(int v){return Math.round(v*getResources().getDisplayMetrics().density);}
    private void applyViewMode(){
        if(!direct())return;
        boolean reviewing=workspacePanel!=null&&workspacePanel.getVisibility()==View.VISIBLE;
        if(reviewControls!=null)reviewControls.setVisibility(reviewing?View.VISIBLE:View.GONE);
        if(secondaryReviewControls!=null)secondaryReviewControls.setVisibility(reviewing?View.VISIBLE:View.GONE);
        if(clearReadData!=null)clearReadData.setVisibility(View.VISIBLE);
        if(officialTools!=null)officialTools.setVisibility(reviewing?View.GONE:View.VISIBLE);
        if(screenNotice!=null)screenNotice.setVisibility(!reviewing&&fullView?View.GONE:View.VISIBLE);
        if(workspaceScope!=null)workspaceScope.setVisibility(!reviewing&&fullView?View.GONE:View.VISIBLE);
        if(brandHeader!=null)brandHeader.setVisibility(!reviewing&&fullView?View.GONE:View.VISIBLE);
    }
    private void showOfficialPane(){
        if(workspacePanel!=null)workspacePanel.setVisibility(View.GONE);
        if(browser!=null&&(!direct()||workspaceAuthorized)&&!paused)browser.view().setVisibility(View.VISIBLE);
        if(officialScroll!=null)officialScroll.setVisibility(View.VISIBLE);
        applyViewMode();
    }
    private void showReviewPane(){
        if(workspacePanel==null)return;
        // Keep the official WebView and observer alive, with the same size.
        browser.view().setVisibility(View.INVISIBLE);
        workspacePanel.setVisibility(View.VISIBLE);fullView=false;
        if(officialScroll!=null)officialScroll.setVisibility(View.VISIBLE);
        applyViewMode();
    }
    private void drawWorkspace(JSONObject grid,boolean compared)throws Exception{
        renderedGrid=grid;renderedCompared=compared;gridPage=0;renderPage();
        showReviewPane();
    }
    private void renderPage()throws Exception{
        if(renderedGrid==null)return;
        gridPages=markGrid.render(renderedGrid,renderedCompared,selectedSubject,gridPage,drafts,manualMode&&!workspaceBusy?this::editManualCell:null);
        gridSummary.setText((renderedCompared?"SMSS / IEMIS तुलना":("attendance".equals(renderedGrid.optString("mode"))?"IEMIS Attendance":"IEMIS Marks"))+
            " • "+renderedGrid.getJSONArray("rows").length()+" students • "+(gridPage+1)+"/"+gridPages+
            (manualMode?"\nType / tick absent · Apply Edits":renderedCompared?"\nBlue = changes · Save manual":"\nSwipe left/right"));
        previousPage.setEnabled(gridPage>0);nextPage.setEnabled(gridPage+1<gridPages);
        ((View)previousPage.getParent()).setVisibility(gridPages>1?View.VISIBLE:View.GONE);
        reviewVertical.scrollTo(0,0);workspaceHorizontal.scrollTo(0,0);markGrid.pinIdentity(0);
    }
    private android.graphics.drawable.GradientDrawable themeShape(int start,int end,int radius){
        android.graphics.drawable.GradientDrawable g=new android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TL_BR,new int[]{start,end});g.setCornerRadius(dp(radius));return g;
    }
    private Button blueButton(String text){
        Button b=new Button(this);b.setText(text);b.setAllCaps(false);b.setTextSize(direct()?11:13);b.setMinHeight(dp(0));b.setMinimumHeight(dp(0));b.setMinWidth(dp(0));b.setMinimumWidth(dp(0));b.setMaxLines(direct()?1:2);if(direct()){b.setSingleLine(true);b.setHorizontallyScrolling(false);b.setEllipsize(android.text.TextUtils.TruncateAt.END);if(android.os.Build.VERSION.SDK_INT>=26)b.setAutoSizeTextTypeUniformWithConfiguration(8,11,1,android.util.TypedValue.COMPLEX_UNIT_SP);}b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        b.setElevation(dp(1));b.setGravity(android.view.Gravity.CENTER);
        int start=0xff196ed9,end=0xff0945a9;
        boolean nav=text.contains("Left")||text.contains("Right")||text.startsWith("Zoom")||text.equals("Previous")||text.equals("Next")||text.startsWith("Mark Entry")||text.startsWith("Wide table");
        if(text.equals("Read IEMIS Data")||text.equals("Load & Read IEMIS")){start=0xff198744;end=0xff09652b;}
        if(text.equals("Read SMSS Data")||text.equals("Read IEMIS Data")&&direct()){start=0xff196ed9;end=0xff0945a9;}
        if(text.equals("Fill IEMIS")){start=0xff196ed9;end=0xff0945a9;}
        if(!direct()&&(text.equals("Apply Edits")||text.equals("Edit Marks")||text.equals("Full view"))){start=0xff963bdf;end=0xff6622bc;}
        if(!direct()&&text.startsWith("Back to official")){start=0xff7352ba;end=0xff472681;}
        if(nav&&!direct()){start=0xffe8edff;end=0xffd5e1fc;}
        android.graphics.drawable.GradientDrawable active=themeShape(start,end,direct()?6:10);
        android.graphics.drawable.GradientDrawable pressed=themeShape(end,start,direct()?6:10);
        if(nav&&!direct()){active.setStroke(dp(1),0xff9baee9);pressed.setStroke(dp(1),0xff758bd4);}
        android.graphics.drawable.GradientDrawable disabled=themeShape(0xffe4e0ee,0xffd8d2e6,10);
        android.graphics.drawable.StateListDrawable states=new android.graphics.drawable.StateListDrawable();states.addState(new int[]{-android.R.attr.state_enabled},disabled);states.addState(new int[]{android.R.attr.state_pressed},pressed);states.addState(new int[]{},active);
        b.setTextColor(new android.content.res.ColorStateList(new int[][]{new int[]{-android.R.attr.state_enabled},new int[]{}},new int[]{0xff625a74,nav&&!direct()?0xff30227a:0xffffffff}));
        b.setBackground(states);b.setPadding(dp(direct()?4:6),dp(direct()?1:3),dp(direct()?4:6),dp(direct()?1:3));
        return b;
    }
    private String readErrorMessage(String code){
        switch(code){
            case "M01":return "SMSS मा छानिएको कक्षा/Term/विषयको पूर्ण Saved Marks भेटिएन।";
            case "M02":return "IEMIS विषय र SMSS Subject Settings मिलेन। अर्को विषय छान्नुहोस्।";
            case "M03":return "Admin Login वा विद्यालय/वर्ष मिलेन। SMSS Portal मा जाँच्नुहोस्।";
            case "M04":return "विद्यार्थी IEMIS ID वा नाम मिलेन। Student Details जाँच्नुहोस्।";
            case "M05":return "Learning Achievement वा Full Marks मिलेन। Assessment Settings जाँच्नुहोस्।";
            case "M06":return "IEMIS मा पहिले अंक छन्। समीक्षा गरी Replace existing marks छान्नुहोस्।";
            case "M07":return "SMSS Read अनुमति उपलब्ध छैन। Admin Login जाँच्नुहोस्।";
            case "M08":return "SMSS Read सुरु गर्न सकिएन। फेरि प्रयास गर्नुहोस्।";
            case "M81":return "SMSS Portal module लोड भएन। Portal फेरि खोल्नुहोस्।";
            case "M82":return "SMSS saved-data provider उपलब्ध छैन। Portal फेरि खोल्नुहोस्।";
            case "M83":return "SMSS Fetch समयसीमा नाघ्यो। फेरि प्रयास गर्नुहोस्।";
            case "M84":return "SMSS WebView response असफल। फेरि प्रयास गर्नुहोस्।";
            case "M85":return "SMSS Portal origin वा session उपलब्ध छैन।";
            case "M86":return "SMSS Server/Firestore Read असफल। नेटवर्क र Saved Marks जाँच्नुहोस्।";
            case "M09":return "कक्षा, Term वा IEMIS component मिलेन। फाराम जाँच्नुहोस्।";
            default:return "SMSS Read/Review प्रमाणित भएन। फेरि प्रयास गर्नुहोस्।";
        }
    }
    private void retryMarks(JSONObject grid,TextView notice,Button prepare,Button review,String code){
        final boolean wasFill=offerFillAfterRead;
        workspaceFillRequest=null;fillBlock="";offerFillAfterRead=false;reviewedSubject="";workspaceBusy=false;workspaceFill.setText("Fill IEMIS");
        workspaceFill.setEnabled(false);prepare.setEnabled(true);review.setEnabled(true);
        if(subjectPicker!=null)subjectPicker.setEnabled(true);
        workspaceFetch.setEnabled(true);updateManualControls();
        try{drawWorkspace(grid,false);}catch(Exception e){recoverWorkspaceRead(prepare);}
        notice.setText(readErrorMessage(code)+" ("+code+")");
        if(wasFill)fillResult(false,notice.getText().toString()+"\nNo marks filled.");
    }
    private void fetchAttendance(TextView notice,Button prepare,Button review){
        if(!attendanceGrid(workspaceGrid)||workspaceBusy||paused||!workspaceAuthorized)return;
        final JSONObject grid=workspaceGrid;
        // The legacy saved-attendance provider requires an examTerm token for
        // its calendar key; dates are filtered exclusively by year/month.
        if(attendanceTerm.isEmpty())attendanceTerm="first";
        WebView portal=workspace.portal.get();
        if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){recoverWorkspaceRead(prepare);notice.setText("SMSS Login unavailable");return;}
        workspaceBusy=true;workspaceFillRequest=null;attendanceHandoff=null;workspaceFill.setEnabled(false);workspaceFetch.setEnabled(false);subjectPicker.setEnabled(false);review.setEnabled(false);
        try{
            drawWorkspace(grid,false);
            JSONObject options=new JSONObject().put("grid",grid).put("sessionId",workspace.sessionId).put("schoolCode",workspace.school).put("term",attendanceTerm).put("monthLabel",selectedSubject).put("overwrite",replaceExisting);
            String body="if(location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)throw Error('Portal changed');const guard=()=>{if(!current()||location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)throw Error('Portal changed');};const options=JSON.parse("+JSONObject.quote(options.toString())+");const provider=("+readAsset("smss-iemis-saved-provider.js")+")(options.grid,options.grid.context.year);return await ("+readAsset("smss-iemis-attendance-fill.js")+ ")({...options,guard,...provider});";
            notice.setText("Comparing saved SMSS attendance…");
            refreshCall=new AsyncPageCall(portal,90000);refreshCall.start(body,(packet,error)->{
                refreshCall=null;if(paused||isFinishing()||isDestroyed()||workspaceGrid!=grid)return;
                workspaceBusy=false;workspaceFillRequest=null;workspaceFill.setEnabled(false);review.setEnabled(true);subjectPicker.setEnabled(true);workspaceFetch.setEnabled(true);
                if(error!=null||packet==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){notice.setText("Attendance comparison unavailable. Return to SMSS, confirm Attendance Sync Calendar if shown, then Read IEMIS again. No values changed.");return;}
                try{
                    JSONObject result=packet.getJSONObject("result");
                    attendanceHandoff=packet.optJSONObject("handoff");
                    drawWorkspace(result,true);workspaceFill.setText("Fill Attendance");workspaceFill.setEnabled(attendanceHandoff!=null);
                    notice.setText("Attendance • "+result.optInt("matchedStudents")+" matched / "+result.getJSONArray("changes").length()+" changes. "+(attendanceHandoff==null?"No changes required.":"Review then Fill Attendance. Save manual."));
                }catch(Exception e){recoverWorkspaceRead(prepare);notice.setText("Attendance review rejected. Read again.");}
            });
        }catch(Exception e){recoverWorkspaceRead(prepare);notice.setText("Attendance review unavailable.");}
    }
    private void confirmAttendanceFill(TextView notice,Button prepare){
        if(!attendanceGrid(workspaceGrid)||attendanceHandoff==null||workspaceBusy||paused||!workspaceAuthorized)return;
        final JSONObject grid=workspaceGrid,handoff=attendanceHandoff;
        final String month=selectedSubject,term=attendanceTerm;
        final boolean overwrite=replaceExisting;
        new AlertDialog.Builder(this).setTitle("Fill reviewed attendance?")
            .setMessage("Class "+grid.optJSONObject("context").optString("className")+" • "+grid.optJSONObject("context").optString("year")+"\\nMonth: "+(month.isEmpty()?"All loaded months":month)+"\\nFill reviewed present-day totals only. No Load or automatic Save.")
            .setNegativeButton("Cancel",null).setPositiveButton("Fill",(d,w)->{
                if(paused||!workspaceAuthorized||workspaceBusy||workspaceGrid!=grid||attendanceHandoff!=handoff||!month.equals(selectedSubject)||!term.equals(attendanceTerm)||overwrite!=replaceExisting)return;
                workspaceBusy=true;attendanceHandoff=null;workspaceFill.setEnabled(false);workspaceFetch.setEnabled(false);subjectPicker.setEnabled(false);
                WebView portal=workspace.portal.get();
                if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){recoverWorkspaceRead(prepare);fillResult(false,"SMSS Login unavailable.");return;}
                try{
                    JSONObject options=new JSONObject().put("grid",grid).put("sessionId",workspace.sessionId).put("schoolCode",workspace.school).put("term",term).put("monthLabel",month).put("overwrite",overwrite).put("expected",handoff);
                    String body="if(location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)throw Error('Portal changed');const guard=()=>{if(!current()||location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)throw Error('Portal changed');};const options=JSON.parse("+JSONObject.quote(options.toString())+");const provider=("+readAsset("smss-iemis-saved-provider.js")+")(options.grid,options.grid.context.year);return await ("+readAsset("smss-iemis-attendance-fill.js")+")({...options,guard,...provider});";
                    fillStage("Step 1 of 2 · Checking saved attendance and calendar…");
                    refreshCall=new AsyncPageCall(portal,90000);refreshCall.start(body,(packet,error)->{
                        refreshCall=null;if(paused||isFinishing()||isDestroyed())return;
                        if(error!=null||packet==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){recoverWorkspaceRead(prepare);fillResult(false,"Attendance source, calendar or session changed. Read again. No values filled.");return;}
                        fullView=false;showOfficialPane();fillStage("Step 2 of 2 · Filling attendance… No automatic Save.");
                        browser.fillObservedAttendance(workspace.school,packet,(result,fillError)->{
                            if(paused||isFinishing()||isDestroyed())return;
                            if(fillError!=null){recoverWorkspaceRead(prepare);notice.setText(fillError);fillResult(false,fillError);return;}
                            workspaceBusy=false;filled=true;if(workspaceRead!=null)workspaceRead.setEnabled(true);
                            notice.setText("Attendance filled. Review official values before manual Save.");
                            fillResult(true,result.optInt("students")+" students • "+result.optInt("changes")+" attendance fields verified. Save has NOT been pressed.");
                        });
                    });
                }catch(Exception e){recoverWorkspaceRead(prepare);fillResult(false,"Attendance Fill unavailable. Read again.");}
            }).show();
    }
    private void closeExcelCodec(){if(excelCodec!=null){excelCodec.close();excelCodec=null;}}
    private JSONObject excelOptions(String operation,JSONObject grid,String selection,String term,boolean overwrite)throws Exception{
        return new JSONObject().put("operation",operation).put("grid",grid).put("selection",selection).put("term",term).put("overwrite",overwrite);
    }
    private void excelMenu(TextView notice,Button prepare){
        if(!direct()||paused||!workspaceAuthorized||workspaceBusy||manualMode||filled||workspaceGrid==null||!workspaceGrid.optBoolean("loadVerified",false))return;
        String[] actions={"Download Excel (current data)","Download blank sample","Choose Excel file","Review selected Excel","Discard selected Excel"};
        new AlertDialog.Builder(this).setTitle("Excel · "+(attendanceGrid(workspaceGrid)?"Attendance":"Marks"))
            .setItems(actions,(d,i)->{
                if(paused||!workspaceAuthorized||workspaceBusy||workspaceGrid==null)return;
                if(i==0||i==1){exportExcel(i==1,notice);return;}
                if(i==2){
                    pendingExcelBytes=null;excelPacket=null;workspaceFill.setEnabled(false);
                    Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
                    excelPickerActive=true;
                    try{startActivityForResult(pick,8201);}catch(Exception e){excelPickerActive=false;notice.setText("File picker unavailable.");}
                }else if(i==3){reviewExcel(notice,prepare);}else{pendingExcelBytes=null;excelPacket=null;workspaceFill.setEnabled(false);notice.setText("Selected Excel cleared.");}
            }).setNegativeButton("Cancel",null).show();
    }
    private void exportExcel(boolean blank,TextView notice){
        final JSONObject grid=workspaceGrid;
        try{
            JSONObject options=excelOptions("export",grid,selectedSubject,attendanceTerm,replaceExisting).put("blank",blank);
            workspaceBusy=true;updateManualControls();fillStage("Preparing local Excel workbook…");
            closeExcelCodec();excelCodec=new MobileExcelFiles(this);
            excelCodec.run(options,null,(value,error)->{
                excelCodec=null;closeFillProgress();workspaceBusy=false;updateManualControls();
                if(paused||!workspaceAuthorized||grid!=workspaceGrid)return;
                if(error!=null||value==null||!value.has("base64")){fillResult(false,value==null?"Excel export failed.":value.optString("excelError","Excel export failed."));return;}
                try{
                    exportExcelBytes=android.util.Base64.decode(value.getString("base64"),android.util.Base64.DEFAULT);
                    MobileExcelFiles.validateZip(exportExcelBytes);
                    JSONObject c=grid.getJSONObject("context");
                    String filename=("IEMIS-"+grid.optString("mode")+"-"+c.optString("year")+"-Class-"+c.optString("className")+(blank?"-Blank":"-Data")).replaceAll("[^A-Za-z0-9_-]","_")+".xlsx";
                    Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").putExtra(Intent.EXTRA_TITLE,filename);
                    excelPickerActive=true;startActivityForResult(save,8202);
                }catch(Exception e){excelPickerActive=false;exportExcelBytes=null;fillResult(false,"Excel file could not be created.");}
            });
        }catch(Exception e){workspaceBusy=false;updateManualControls();fillResult(false,"Excel export unavailable.");}
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode!=8201&&requestCode!=8202)return;
        excelPickerActive=false;
        android.net.Uri uri=data==null?null:data.getData();
        if(resultCode!=RESULT_OK||uri==null){exportExcelBytes=null;return;}
        try{
            if(requestCode==8201){
                pendingExcelBytes=MobileExcelFiles.readFile(this,uri);
                screenNotice.setText("Excel selected. Reconnect/Load IEMIS once, Read IEMIS, choose the matching subject/month, then Excel → Review selected Excel.");
            }else if(exportExcelBytes!=null){
                if(!"content".equals(uri.getScheme()))throw new IllegalStateException();
                try(java.io.OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IllegalStateException();out.write(exportExcelBytes);}
                screenNotice.setText("Excel downloaded to selected location. Read IEMIS again before Fill.");
            }
        }catch(Exception e){pendingExcelBytes=null;screenNotice.setText("XLSX rejected or file unavailable. Maximum 512 KiB; use current sample.");}
        finally{exportExcelBytes=null;}
    }
    private void reviewExcel(TextView notice,Button prepare){
        if(pendingExcelBytes==null){notice.setText("Choose the edited .xlsx file first.");return;}
        final JSONObject grid=workspaceGrid;
        if(attendanceGrid(grid)&&attendanceTerm.isEmpty())attendanceTerm="first";
        try{
            final JSONObject options=excelOptions("import",grid,selectedSubject,attendanceTerm,replaceExisting);
            workspaceBusy=true;excelPacket=null;workspaceFillRequest=null;attendanceHandoff=null;workspaceFill.setEnabled(false);workspaceFetch.setEnabled(false);subjectPicker.setEnabled(false);workspaceRead.setEnabled(false);updateManualControls();
            fillStage("Reading and validating local Excel workbook…");
            closeExcelCodec();excelCodec=new MobileExcelFiles(this);
            excelCodec.run(options,pendingExcelBytes,(value,error)->{
                excelCodec=null;closeFillProgress();workspaceBusy=false;updateManualControls();
                if(paused||!workspaceAuthorized||grid!=workspaceGrid)return;
                workspaceRead.setEnabled(true);workspaceFetch.setEnabled(true);subjectPicker.setEnabled(true);
                if(error!=null||value==null||value.has("excelError")){fillResult(false,value==null?"Excel review failed.":value.optString("excelError","Excel review failed."));return;}
                try{
                    JSONObject result=value.getJSONObject("result");
                    if(!"excel".equals(result.optString("sourceKind")))throw new IllegalStateException();
                    drawWorkspace(result,true);
                    excelPacket=value.optJSONObject("handoff")==null?null:value;
                    workspaceFill.setText("Fill from Excel");workspaceFill.setEnabled(excelPacket!=null);
                    notice.setText("Excel preview • "+result.getJSONArray("changes").length()+" proposed changes. No automatic Save.");
                }catch(Exception e){recoverWorkspaceRead(prepare);fillResult(false,"Excel preview rejected.");}
            });
        }catch(Exception e){recoverWorkspaceRead(prepare);fillResult(false,"Excel review unavailable.");}
    }
    private void confirmExcelFill(TextView notice,Button prepare){
        final JSONObject grid=workspaceGrid,review=excelPacket;
        final byte[] bytes=pendingExcelBytes;
        if(!direct()||paused||!workspaceAuthorized||workspaceBusy||review==null||bytes==null||grid==null||!grid.optBoolean("loadVerified",false))return;
        final String subject=selectedSubject,term=attendanceTerm;
        final boolean overwrite=replaceExisting;
        new AlertDialog.Builder(this).setTitle("Fill reviewed Excel values?")
            .setMessage("Manually edited Excel, not SMSS saved data. "+review.optJSONObject("result").optJSONArray("changes").length()+" proposed fields. Verify school, year, class and selected subject/month. No automatic Save.")
            .setNegativeButton("Cancel",null).setPositiveButton("Fill",(d,w)->{
                if(paused||!workspaceAuthorized||workspaceBusy||review!=excelPacket||grid!=workspaceGrid||bytes!=pendingExcelBytes||!subject.equals(selectedSubject)||!term.equals(attendanceTerm)||overwrite!=replaceExisting)return;
                workspaceBusy=true;excelPacket=null;workspaceFill.setEnabled(false);workspaceFetch.setEnabled(false);subjectPicker.setEnabled(false);workspaceRead.setEnabled(false);updateManualControls();
                WebView portal=workspace.portal.get();
                if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){recoverWorkspaceRead(prepare);fillResult(false,"SMSS Login unavailable.");return;}
                try{
                    JSONObject options=excelOptions("import",grid,subject,term,overwrite);
                    fillStage("Step 1 of 2 · Rechecking local Excel and school session…");
                    closeExcelCodec();excelCodec=new MobileExcelFiles(this);
                    excelCodec.run(options,bytes,(fresh,error)->{
                        excelCodec=null;
                        if(paused||!workspaceAuthorized||grid!=workspaceGrid)return;
                        if(error!=null||fresh==null||fresh.optJSONObject("handoff")==null||!review.optJSONObject("handoff").toString().equals(fresh.optJSONObject("handoff").toString())||!review.optJSONObject("source").toString().equals(fresh.optJSONObject("source").toString())){
                            recoverWorkspaceRead(prepare);fillResult(false,"Excel review changed. No values filled.");return;
                        }
                        try{
                            JSONObject packet=new JSONObject().put("handoff",fresh.getJSONObject("handoff")).put("source",fresh.getJSONObject("source")).put("confirmed",true);
                            String auth="if(location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)return {allowed:false};const s=await globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__();return {allowed:current()&&s?.admin===true&&s?.active===true&&s?.id==="+JSONObject.quote(workspace.sessionId)+"&&s?.schoolCode==="+JSONObject.quote(workspace.school)+"};";
                            refreshCall=new AsyncPageCall(portal);refreshCall.start(auth,(verified,authError)->{
                                refreshCall=null;if(paused||!workspaceAuthorized||grid!=workspaceGrid)return;
                                if(authError!=null||verified==null||!verified.optBoolean("allowed")||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){recoverWorkspaceRead(prepare);fillResult(false,"Admin session changed. No values filled.");return;}
                                fullView=false;showOfficialPane();fillStage("Step 2 of 2 · Filling reviewed Excel values…");
                                ConnectorBrowser.ReadResult done=(result,fillError)->{
                                    if(paused||isFinishing()||isDestroyed())return;
                                    if(fillError!=null){recoverWorkspaceRead(prepare);fillResult(false,fillError);return;}
                                    pendingExcelBytes=null;workspaceBusy=false;filled=true;workspaceRead.setEnabled(true);
                                    notice.setText("Excel Fill complete. Review official values before Save.");
                                    fillResult(true,result.optInt("students")+" students • "+result.optInt("changes")+" fields verified. Save has NOT been pressed.");
                                };
                                if(attendanceGrid(grid))browser.fillObservedAttendance(workspace.school,packet,done);else browser.fillObservedMarks(workspace.school,packet,done);
                            });
                        }catch(Exception e){recoverWorkspaceRead(prepare);fillResult(false,"Excel Fill unavailable. No automatic Save.");}
                    });
                }catch(Exception e){recoverWorkspaceRead(prepare);fillResult(false,"Excel Fill unavailable.");}
            }).show();
    }
    static String fillAction(boolean ready,boolean verified,String reviewError,int matched,int changes){
        if(ready&&verified&&reviewError.isEmpty()&&matched>0&&changes>0)return "";
        if(!verified)return "F03";
        if(!reviewError.isEmpty())return reviewError;
        if(matched>0&&changes==0)return "MATCHED";
        return "M10";
    }
    private void fetchWorkspace(TextView notice,Button prepare,Button review){
        if(manualMode)return;
        excelPacket=null;
        if(attendanceGrid(workspaceGrid)){fetchAttendance(notice,prepare,review);return;}
        if(workspace==null||!marksGrid(workspaceGrid)||workspaceBusy||paused||filled||(direct()&&!workspaceAuthorized))return;
        WebView portal=workspace.portal.get();
        if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){final boolean wasFill=offerFillAfterRead;clearWorkspaceReview();notice.setText("SMSS Login unavailable");if(wasFill)fillResult(false,"SMSS Login unavailable. No marks filled.");return;}
        final JSONObject grid=workspaceGrid;
        final String subject=direct()?selectedSubject:"";
        if(subjectPicker!=null)subjectPicker.setEnabled(false);
        workspaceBusy=true;workspaceFillRequest=null;fillBlock="";workspaceFill.setText("Fill IEMIS");workspaceFetch.setEnabled(false);workspaceFill.setEnabled(false);prepare.setEnabled(false);review.setEnabled(false);updateManualControls();
        try{
            drawWorkspace(grid,false);
            JSONObject selection=new JSONObject().put("sessionId",workspace.sessionId).put("schoolCode",workspace.school).put("className",workspace.className).put("term",workspace.term).put("overwrite",direct()?replaceExisting:workspace.overwrite);
            selection.put("formFirst",direct());
            String body="if(location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)throw Error('Portal changed');const guard=()=>{if(!current()||location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)throw Error('Portal changed');};const grid=JSON.parse("+JSONObject.quote(grid.toString())+"),provider=("+readAsset("smss-iemis-saved-provider.js")+")(grid,grid.context.year);return await ("+readAsset("smss-iemis-mark-review.js")+")({grid,selection:JSON.parse("+JSONObject.quote(selection.toString())+"),session:provider.session,readSaved:r=>("+readAsset("smss-iemis-subject-scope.js") +")(r,"+JSONObject.quote(subject)+",provider.readSaved,globalThis.SmssIemisTransfer),guard});";
            notice.setText("Reading saved SMSS marks and comparing with IEMIS…");
            refreshCall=new AsyncPageCall(portal,90000);refreshCall.start(body,(packet,error)->{
                refreshCall=null;if(paused||isFinishing()||isDestroyed()||workspaceGrid!=grid)return;
                workspaceBusy=false;prepare.setEnabled(true);updateManualControls();
                if(error!=null||packet==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){retryMarks(grid,notice,prepare,review,!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())?"M85":error!=null&&error.contains("expired")?"M83":"M84");return;}
                if(packet.has("readError")){retryMarks(grid,notice,prepare,review,packet.optString("readError","M10"));return;}
                try{
                    JSONObject result=packet.getJSONObject("result"),handoff=packet.optJSONObject("handoff");
                    drawWorkspace(result,true);
                    reviewedSubject=subject;
                    if(subjectPicker!=null)subjectPicker.setEnabled(true);
                    if(!packet.has("reviewError")&&handoff!=null&&grid.optBoolean("loadVerified",false))workspaceFillRequest=new SmssIemisBrowserPlugin.FillRequest(portal,handoff,workspace.sessionId,direct());
                    int matched=result.optInt("matchedStudents"),changes=result.getJSONArray("changes").length();
                    int converted=result.optJSONArray("conversions")==null?0:result.optJSONArray("conversions").length();
                    String reviewError=packet.optString("reviewError","");
                    if(direct()){
                        fillBlock=fillAction(workspaceFillRequest!=null,grid.optBoolean("loadVerified",false),reviewError,matched,changes);
                        // Read success is visibly actionable, even if the next
                        // step must verify Load or review an existing assessment.
                        workspaceFill.setText("Fill IEMIS");
                        workspaceFill.setEnabled(matched>0&&!workspaceBusy&&!manualMode);
                        review.setEnabled(true);
                        if("F03".equals(fillBlock))workspaceRecovery.setVisibility(View.VISIBLE);
                        String message=fillBlock.isEmpty()?"Ready to Fill IEMIS. Tap Fill.": "F03".equals(fillBlock)?"Tap Fill IEMIS to verify the current form without reloading.": "M06".equals(fillBlock)?"Tap Fill IEMIS to review existing marks before replacing them.": "MATCHED".equals(fillBlock)?"All reviewed marks already match IEMIS.":readErrorMessage(fillBlock)+" ("+fillBlock+")";
                        notice.setText((subject.isEmpty()?"All loaded subjects":subject)+" • "+grid.getJSONObject("context").optString("term")+" • "+matched+" matched / "+changes+" changes"+(converted>0?" / "+converted+" marks converted to IEMIS scale":"")+". "+message);
                    }else{
                        notice.setText(handoff==null?"No verified marks to fill.":"Review marks; Prepare Read and press official Load before Fill.");
                    }
                    workspaceFetch.setEnabled(true);
                    boolean continueFill=offerFillAfterRead;offerFillAfterRead=false;
                    if(continueFill){closeFillProgress();if(workspaceFillRequest!=null&&workspaceFill.isEnabled())workspaceFill.performClick();else fillResult(false,notice.getText().toString()+"\nNo marks filled.");}
                }catch(Exception e){retryMarks(grid,notice,prepare,review,"M10");}
            });
        }catch(Exception e){retryMarks(grid,notice,prepare,review,"M08");}
    }
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        String workspaceToken=getIntent().getStringExtra("workspaceToken");
        workspace=workspaceToken==null?null:SmssIemisBrowserPlugin.takeWorkspace(workspaceToken);
        if(workspaceToken!=null&&workspace==null){finish();return;}
        String token=getIntent().getStringExtra("fillToken");
        SmssIemisBrowserPlugin.FillRequest request=token==null?null:SmssIemisBrowserPlugin.takeFill(token);
        if(token!=null&&request==null){finish();return;}
        String school=workspace!=null?workspace.school:request==null?getIntent().getStringExtra("reviewSchool"):request.school;
        boolean pilot=school!=null&&school.matches("[0-9]{5,20}");
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);layout.setBackgroundColor(0xfff3f7fc);layout.setPadding(dp(4),dp(2),dp(4),dp(2));
        Button back = blueButton("Return to SMSS Exam Portal");
        back.setText("Return to SMSS Exam Portal");
        back.setOnClickListener(v -> returnToPortal());
        TextView notice = new TextView(this);notice.setTextColor(MobileMarkGrid.NAVY);notice.setTextSize(direct()?10:12);notice.setPadding(dp(5),dp(2),dp(5),dp(2));
        notice.setText("Official IEMIS • Login manually • Automatic Fetch / Fill unavailable");
        screenNotice=notice;
        if(direct()){
            brandHeader=new TextView(this);brandHeader.setText(IMPORTER_TITLE+" · Record");brandHeader.setContentDescription("Toggle training recording");brandHeader.setOnClickListener(v->toggleTrainingRecording());brandHeader.setTextSize(10);brandHeader.setSingleLine(true);brandHeader.setTypeface(Typeface.DEFAULT,Typeface.BOLD);brandHeader.setTextColor(0xffffffff);brandHeader.setPadding(dp(5),dp(1),dp(5),dp(1));brandHeader.setBackground(themeShape(0xff124f94,0xff2275c6,7));layout.addView(brandHeader,new LinearLayout.LayoutParams(-1,-2));getWindow().setStatusBarColor(0xff124f94);
        }
        LinearLayout topBar=new LinearLayout(this);
        if(direct()){
            back.setText("SMSS");
            topBar.addView(back,new LinearLayout.LayoutParams(0,-2,1));
            clearReadData=blueButton("Clear Data");clearReadData.setContentDescription("Clear importer data only");clearReadData.setOnClickListener(v->confirmClearReadData());
            layout.addView(topBar,new LinearLayout.LayoutParams(-1,-2));
            Button marks=blueButton("Marks"),attendance=blueButton("Attendance");
            topBar.addView(marks,new LinearLayout.LayoutParams(0,-2,1));topBar.addView(attendance,new LinearLayout.LayoutParams(0,-2,1));
            marks.setOnClickListener(v->{if(workspaceBusy||paused||!workspaceAuthorized||manualMode&&!drafts.isEmpty())return;clearWorkspaceReview();filled=false;browser.open();notice.setText("Open official Mark Entry, select class/term, Load once and Read IEMIS.");});
            attendance.setOnClickListener(v->{if(workspaceBusy||paused||!workspaceAuthorized||manualMode&&!drafts.isEmpty())return;clearWorkspaceReview();filled=false;browser.openAttendance();notice.setText("Attendance: select class, year and month, Load once, then Read IEMIS. Swipe left/right or up/down.");});
        }else layout.addView(back,new LinearLayout.LayoutParams(-1,-2));
        layout.addView(notice,new LinearLayout.LayoutParams(-1,-2));
        if(pilot){
            notice.setText(direct()?"IEMIS Login → select class/term → official Load once → select subjects → Read IEMIS.":request==null?"Login → Marks → choose Class, Term, Subjects → Prepare Read → official Load → Read IEMIS Data.":"Fill: choose the SAME Class, Term and Subjects first, Prepare, then official Load. Save is manual.");
            Button prepare=blueButton("Prepare Read"), review=blueButton("Read IEMIS Data");
            if(workspace!=null){workspacePrepare=prepare;workspaceRead=review;}
            prepare.setText(direct()?"Reconnect Reader":"Prepare Read");review.setText(request==null?"Read IEMIS Data":"Fill IEMIS");review.setEnabled(direct());
            if(direct())prepare.setVisibility(View.GONE);
            layout.addView(prepare,new LinearLayout.LayoutParams(-1,-2));
            if(direct()){review.setText("Read IEMIS");topBar.addView(review,new LinearLayout.LayoutParams(0,-2,1));topBar.addView(clearReadData,new LinearLayout.LayoutParams(0,-2,1));}
            else layout.addView(review,new LinearLayout.LayoutParams(-1,-2));
            if(direct()){
                workspaceRecovery=blueButton("Verify current IEMIS");workspaceRecovery.setText("Verify current IEMIS");workspaceRecovery.setVisibility(View.GONE);
                layout.addView(workspaceRecovery,new LinearLayout.LayoutParams(-1,-2));
            }
            if(workspace!=null){
                replaceExisting=workspace.overwrite;
                TextView scope=new TextView(this);scope.setTextColor(MobileMarkGrid.BLUE);scope.setTypeface(Typeface.DEFAULT,Typeface.BOLD);scope.setTextSize(direct()?11:13);scope.setPadding(dp(5),dp(2),dp(5),dp(2));workspaceScope=scope;scope.setText(direct()?"IEMIS Marks & Attendance Workspace":"IEMIS Marks Workspace • Class "+workspace.className+" / "+workspace.term+" • 2083");
                scope.setBackground(themeShape(0xffe7f0fb,0xffd9e9fc,7));layout.addView(scope,direct()?1:0,new LinearLayout.LayoutParams(-1,-2));
                reviewControls=new LinearLayout(this);reviewControls.setOrientation(LinearLayout.VERTICAL);
                layout.addView(reviewControls,new LinearLayout.LayoutParams(-1,-2));
                if(direct()){secondaryReviewControls=new LinearLayout(this);secondaryReviewControls.setOrientation(LinearLayout.HORIZONTAL);layout.addView(secondaryReviewControls,new LinearLayout.LayoutParams(-1,-2));}
                if(direct()){
                    android.widget.CheckBox overwrite=new android.widget.CheckBox(this);overwriteControl=overwrite;overwrite.setText("Replace");overwrite.setContentDescription("Replace existing values (optional)");overwrite.setChecked(replaceExisting);overwrite.setButtonTintList(android.content.res.ColorStateList.valueOf(MobileMarkGrid.BLUE));overwrite.setTextColor(MobileMarkGrid.NAVY);
                    overwrite.setOnCheckedChangeListener((b,checked)->{if(workspaceBusy||manualMode){b.setChecked(replaceExisting);return;}replaceExisting=checked;workspaceFillRequest=null;attendanceHandoff=null;excelPacket=null;fillBlock="";reviewedSubject="";workspaceFill.setText("Fill IEMIS");workspaceFill.setEnabled(false);if(workspaceGrid!=null){try{drawWorkspace(workspaceGrid,false);workspaceFetch.setEnabled(true);}catch(Exception e){clearWorkspaceReview();}}review.setEnabled(true);});
                    overwrite.setTextSize(10);overwrite.setMinHeight(dp(0));overwrite.setMinimumHeight(dp(0));overwrite.setPadding(dp(4),0,dp(4),0);secondaryReviewControls.addView(overwrite,new LinearLayout.LayoutParams(0,dp(36),1));
                    subjectPicker=blueButton("All loaded subjects");subjectPicker.setText("All Subjects");subjectPicker.setEnabled(false);subjectPicker.setOnClickListener(v->chooseSubject(notice));
                }
                LinearLayout actions=new LinearLayout(this);
                workspaceFetch=blueButton("Read SMSS Data");workspaceFill=blueButton("Fill IEMIS");
                workspaceFetch.setText(direct()?"Read SMSS":"Read SMSS Data");workspaceFill.setText("Fill IEMIS");
                workspaceFetch.setEnabled(false);workspaceFill.setEnabled(false);
                if(direct())actions.addView(subjectPicker,new LinearLayout.LayoutParams(0,-2,1));
                actions.addView(workspaceFetch,new LinearLayout.LayoutParams(0,-2,1));
                actions.addView(workspaceFill,new LinearLayout.LayoutParams(0,-2,1));
                reviewControls.addView(actions,new LinearLayout.LayoutParams(-1,-2));
                if(direct()){excelButton=blueButton("Excel");excelButton.setOnClickListener(v->excelMenu(notice,prepare));}
                if(direct()){manualControls=new LinearLayout(this);editMode=blueButton("Edit Marks");applyManual=blueButton("Apply Edits");manualControls.addView(editMode,new LinearLayout.LayoutParams(0,-2,1));manualControls.addView(applyManual,new LinearLayout.LayoutParams(0,-2,1));editMode.setOnClickListener(v->toggleManualMode());applyManual.setOnClickListener(v->confirmManualApply());updateManualControls();}
                if(direct()){
                    LinearLayout extras=new LinearLayout(this);extras.addView(excelButton,new LinearLayout.LayoutParams(0,-2,1));extras.addView(manualControls,new LinearLayout.LayoutParams(0,-2,1));secondaryReviewControls.addView(extras,new LinearLayout.LayoutParams(0,-2,2));
                }
                workspaceFetch.setOnClickListener(v->fetchWorkspace(notice,prepare,review));
                workspaceFill.setOnClickListener(v->{
                    if(workspaceBusy||paused||filled||manualMode||(direct()&&!workspaceAuthorized))return;
                    if(excelPacket!=null){confirmExcelFill(notice,prepare);return;}
                    if(attendanceGrid(workspaceGrid)){confirmAttendanceFill(notice,prepare);return;}
                    if(workspaceFillRequest==null){
                        if("F03".equals(fillBlock)){new AlertDialog.Builder(this).setTitle("Verify and continue Fill").setMessage("Confirm that official Load has already finished for the displayed school, year, class, term and selected subjects. Verify the current table without Reload. Nothing is filled until you review and confirm Fill.").setNegativeButton("Cancel",null).setPositiveButton("Verify",(d,w)->verifyCurrentForFill(notice,prepare,review,school)).show();return;}
                        if("M06".equals(fillBlock)&&overwriteControl!=null&&!replaceExisting){new AlertDialog.Builder(this).setTitle("Review existing IEMIS marks?").setMessage("Allow comparison of saved SMSS marks against existing IEMIS marks for the selected subject(s). No changes are sent until you explicitly confirm Fill.").setNegativeButton("Cancel",null).setPositiveButton("Review",(d,w)->{overwriteControl.setChecked(true);fetchWorkspace(notice,prepare,review);}).show();return;}
                        if("MATCHED".equals(fillBlock)){new AlertDialog.Builder(this).setTitle("Marks already match").setMessage("The reviewed SMSS and IEMIS values are identical. No marks need changing.").setPositiveButton("OK",null).show();return;}
                        if(!fillBlock.isEmpty())new AlertDialog.Builder(this).setTitle("Fill verification • "+fillBlock).setMessage(readErrorMessage(fillBlock)+" No values have been sent to IEMIS.").setPositiveButton("OK",null).show();
                        return;
                    }
                    SmssIemisBrowserPlugin.FillRequest approved=workspaceFillRequest;
                    final String approvedSubject=reviewedSubject;
                    if(!approvedSubject.equals(selectedSubject))return;
                    if(subjectPicker!=null)subjectPicker.setEnabled(false);
                    workspaceBusy=true;workspaceFill.setEnabled(false);workspaceFetch.setEnabled(false);prepare.setEnabled(false);review.setEnabled(false);
                    new AlertDialog.Builder(this).setTitle("Fill reviewed IEMIS marks?")
                        .setMessage(fillConfirmation(approvedSubject))
                        .setNegativeButton("Cancel",(d,w)->{recoverWorkspaceRead(prepare);notice.setText("Fill cancelled. Read IEMIS again to review fresh marks.");})
                        .setOnCancelListener(d->{recoverWorkspaceRead(prepare);notice.setText("Fill cancelled. Read IEMIS again to review fresh marks.");})
                        .setPositiveButton("Fill",(d,w)->{workspaceFillRequest=null;refreshAndFill(approved,notice,prepare,approvedSubject);}).show();
                });
            }
            prepare.setOnClickListener(v->{
                prepare.setEnabled(false);review.setEnabled(false);
                if(workspaceFill!=null)workspaceFill.setEnabled(false);
                browser.armMarkObserver((grid,error)->{
                    if(paused||isFinishing()||isDestroyed())return;
                    prepare.setEnabled(true);review.setEnabled(error==null);
                    if(workspaceFill!=null)workspaceFill.setEnabled(error==null&&workspaceFillRequest!=null&&!filled);
                    notice.setText(error==null?(request==null&&workspaceFillRequest==null?"Press official Load now. Wait until marks appear, then Read IEMIS Data. If selections change, Prepare and Load again.":"Press official Load on the same form. Do not change subjects after Load; then Fill IEMIS."):error);
                });
            });
            review.setOnClickListener(v->{
                if(direct()&&(!workspaceAuthorized||workspaceBusy))return;
                if(manualMode&&!drafts.isEmpty()){notice.setText("Apply or Cancel Edit before reading again.");return;}
                if(direct()){filled=false;fullView=false;applyViewMode();}
                prepare.setEnabled(false);review.setEnabled(false);
                if(request!=null){
                    new AlertDialog.Builder(this).setTitle("Fill reviewed marks?").setMessage("Confirm the school, class, term and subject. This fills form inputs only; Save is not automatic.").setNegativeButton("Cancel",(d,w)->prepare.setEnabled(true)).setOnCancelListener(d->prepare.setEnabled(true)).setPositiveButton("Fill",(d,w)->refreshAndFill(request,notice,prepare,"")).show();return;
                }
                if(workspace!=null)clearWorkspaceReview();
                ConnectorBrowser.ReadResult receive=(grid,error)->{
                    if(paused||isFinishing()||isDestroyed())return;
                    if(error!=null){notice.setText(error);prepare.setEnabled(true);if(direct()){review.setEnabled(true);workspaceRecovery.setVisibility(View.VISIBLE);}return;}
                    if(workspace!=null){
                        try{showCapture(grid,notice);}
                        catch(Exception e){clearWorkspaceReview();notice.setText("IEMIS review could not be displayed.");}
                        prepare.setEnabled(true);if(direct())review.setEnabled(true);return;
                    }
                    Intent result=new Intent();result.putExtra("reviewGrid",grid.toString());
                    setResult(RESULT_OK,result);finish();
                };
                if(direct())browser.captureObservedMarks(school,(grid,error)->{
                    if(paused||isFinishing()||isDestroyed())return;
                    if(error==null){receive.complete(grid,null);return;}
                    final String proofError=error;
                    notice.setText("Reading visible IEMIS table (read-only)…");
                    browser.readVisibleMarks(school,(visible,readError)->{receive.complete(visible,readError);if(readError==null)notice.setText("Read-only: "+proofError);});
                });else browser.captureObservedMarks(school,receive);
            });
            if(direct())workspaceRecovery.setOnClickListener(v->{
                if(paused||workspaceBusy||!workspaceAuthorized||manualMode&&!drafts.isEmpty())return;
                new AlertDialog.Builder(this).setTitle("Verify loaded IEMIS form")
                    .setMessage("Confirm that you already pressed official Load and the current school, year, class, term/attendance month and selected columns are correct. No Reload or Save.")
                    .setNegativeButton("Cancel",null).setPositiveButton("Verify current form",(d,w)->{
                        if(paused||workspaceBusy||!workspaceAuthorized)return;
                        if(marksGrid(workspaceGrid)&&renderedCompared){verifyCurrentForFill(notice,prepare,review,school);return;}
                        clearWorkspaceReview();workspaceBusy=true;workspaceRecovery.setEnabled(false);review.setEnabled(false);
                        fillStage("Checking current loaded IEMIS form…");
                        browser.verifyCurrentForm(school,(grid,error)->{
                            if(paused||isFinishing()||isDestroyed())return;
                            workspaceBusy=false;workspaceRecovery.setEnabled(true);review.setEnabled(true);closeFillProgress();
                            if(error!=null||grid==null){notice.setText(error==null?"Current form unavailable":error);fillResult(false,notice.getText().toString());return;}
                            try{showCapture(grid,notice);notice.setText("Current form verified. Read SMSS Data, review changes, then Fill. No Reload.");}
                            catch(Exception e){clearWorkspaceReview();fillResult(false,"Current form could not be displayed.");}
                        });
                    }).show();
            });
        }
        browser = new ConnectorBrowser(this, ConnectorBrowser.Site.IEMIS);
        if(direct()){browser.enableFormFirst();browser.setRecordingNavigationGuard(this::stopTrainingRecording);SmssIemisBrowserPlugin.rememberWorkspace(this);}
        android.widget.FrameLayout stage=new android.widget.FrameLayout(this);
        stage.addView(browser.view(),new android.widget.FrameLayout.LayoutParams(-1,-1));
        layout.addView(stage,new LinearLayout.LayoutParams(-1,0,1));
        if(workspace!=null){
            workspaceTable=new LinearLayout(this);workspaceTable.setOrientation(LinearLayout.VERTICAL);markGrid=new MobileMarkGrid(this,workspaceTable);
            workspaceHorizontal=new HorizontalScrollView(this);workspaceHorizontal.setFillViewport(false);workspaceHorizontal.setHorizontalScrollBarEnabled(true);workspaceHorizontal.setScrollbarFadingEnabled(false);
            workspaceHorizontal.addView(workspaceTable,new ViewGroup.LayoutParams(-2,-2));
            workspaceHorizontal.setOnScrollChangeListener((v,x,y,oldX,oldY)->markGrid.pinIdentity(x));
            workspacePanel=new LinearLayout(this);workspacePanel.setOrientation(LinearLayout.VERTICAL);workspacePanel.setBackgroundColor(0xfff3f7fc);
            gridSummary=new TextView(this);gridSummary.setTextColor(MobileMarkGrid.NAVY);gridSummary.setTextSize(direct()?10:12);gridSummary.setBackground(themeShape(0xffe7f0fb,0xffd9e9fc,7));gridSummary.setPadding(dp(5),dp(2),dp(5),dp(2));
            LinearLayout gridToolbar=new LinearLayout(this);gridToolbar.setGravity(android.view.Gravity.CENTER_VERTICAL);gridToolbar.addView(gridSummary,new LinearLayout.LayoutParams(0,-2,2));workspacePanel.addView(gridToolbar,new LinearLayout.LayoutParams(-1,-2));
            Button official=blueButton(direct()?"Official form":"Back to official IEMIS form");
            official.setOnClickListener(v->{if(workspaceBusy)return;if(manualMode&&!drafts.isEmpty()){notice.setText("Apply or Cancel Edit before leaving.");return;}clearWorkspaceReview();if(workspaceRead!=null)workspaceRead.setEnabled(true);notice.setText("Official IEMIS form · select and Load, then Read IEMIS.");});
            gridToolbar.addView(official,new LinearLayout.LayoutParams(0,-2,1));
            reviewVertical=new ScrollView(this);reviewVertical.addView(workspaceHorizontal,new ScrollView.LayoutParams(-1,-2));
            
            LinearLayout paging=new LinearLayout(this);previousPage=blueButton("Previous");nextPage=blueButton("Next");
            previousPage.setOnClickListener(v->{if(gridPage>0){gridPage--;try{renderPage();}catch(Exception e){clearWorkspaceReview();}}});
            nextPage.setOnClickListener(v->{if(gridPage+1<gridPages){gridPage++;try{renderPage();}catch(Exception e){clearWorkspaceReview();}}});
            paging.addView(previousPage,new LinearLayout.LayoutParams(0,-2,1));paging.addView(nextPage,new LinearLayout.LayoutParams(0,-2,1));workspacePanel.addView(paging,new LinearLayout.LayoutParams(-1,-2));
            workspacePanel.addView(reviewVertical,new LinearLayout.LayoutParams(-1,0,1));
            workspacePanel.setVisibility(View.GONE);stage.addView(workspacePanel,new android.widget.FrameLayout.LayoutParams(-1,-1));
        }
        if(direct()){
            applyViewMode();
        }
        spaceButtons(layout);
        setContentView(layout);
        browser.open();
    }
    private void spaceButtons(View root){
        if(root instanceof ViewGroup){ViewGroup g=(ViewGroup)root;
            for(int i=0;i<g.getChildCount();i++){View child=g.getChildAt(i);
                if(child instanceof Button&&child.getLayoutParams() instanceof LinearLayout.LayoutParams){
                    LinearLayout.LayoutParams lp=(LinearLayout.LayoutParams)child.getLayoutParams();lp.setMargins(dp(direct()?1:3),dp(direct()?1:2),dp(direct()?1:3),dp(direct()?1:2));
                    // Compact direct workspace actions: keep the weighted table as large as possible.
                    if(!(child instanceof android.widget.CheckBox)){lp.height=dp(direct()?36:44);}
                    child.setLayoutParams(lp);
                }
                if(!(child instanceof WebView))spaceButtons(child);
            }
        }
    }
    private void updateManualControls(){
        boolean eligible=direct()&&marksGrid(workspaceGrid)&&workspaceGrid.optBoolean("loadVerified",false)&&!filled;
        if(manualControls!=null)manualControls.setVisibility(eligible?View.VISIBLE:View.GONE);
        if(editMode!=null){editMode.setEnabled(eligible&&!workspaceBusy);editMode.setText(manualMode?"Cancel Edit":"Edit Marks");}
        if(applyManual!=null){applyManual.setVisibility(manualMode?View.VISIBLE:View.GONE);applyManual.setEnabled(eligible&&manualMode&&!drafts.isEmpty()&&!workspaceBusy);}
        if(overwriteControl!=null){overwriteControl.setEnabled(!manualMode&&!workspaceBusy);if(direct())overwriteControl.setVisibility(manualMode?View.GONE:View.VISIBLE);}
        if(excelButton!=null){excelButton.setEnabled(workspaceGrid!=null&&workspaceGrid.optBoolean("loadVerified",false)&&!workspaceBusy&&!manualMode&&!filled);excelButton.setVisibility(manualMode?View.GONE:View.VISIBLE);}
    }
    private void toggleManualMode(){
        if(!direct()||!workspaceAuthorized||paused||workspaceBusy||!marksGrid(workspaceGrid)||!workspaceGrid.optBoolean("loadVerified",false)||filled)return;
        if(manualMode&&!drafts.isEmpty()){new AlertDialog.Builder(this).setTitle("Discard manual edits?").setMessage("Nothing has been sent to IEMIS.").setNegativeButton("Keep editing",null).setPositiveButton("Discard",(d,w)->setManualMode(false)).show();return;}
        setManualMode(!manualMode);
    }
    private void setManualMode(boolean enabled){
        if(workspaceBusy||paused||!workspaceAuthorized||workspaceGrid==null)return;
        drafts.clear();manualMode=enabled;workspaceFillRequest=null;fillBlock="";reviewedSubject="";workspaceFill.setEnabled(false);workspaceFetch.setEnabled(!enabled);
        updateManualControls();
        try{drawWorkspace(workspaceGrid,false);screenNotice.setText(enabled?"Manual draft · type marks or tick absence directly. Apply Edits sends only entered changes to IEMIS; Save stays manual.":"Manual draft cleared. Read SMSS Data or Edit Marks.");}catch(Exception e){clearWorkspaceReview();}
    }
    private void editManualCell(int row,int column,Object value,boolean absent){
        if(!manualMode||workspaceBusy||paused||!workspaceAuthorized||workspaceGrid==null)return;
        try{
            JSONObject cell=workspaceGrid.getJSONArray("cells").getJSONArray(row).getJSONObject(column);
            if(cell.optBoolean("readonly",true)||cell.optBoolean("disabled",true)||cell.optBoolean("unavailable",true))return;
            Object original=workspaceGrid.getJSONArray("rows").getJSONArray(row).opt(column);
            String key=row+":"+column;
            boolean same=String.valueOf(original).equalsIgnoreCase(String.valueOf(value));
            if(!absent&&!same)try{same=Double.parseDouble(String.valueOf(original))==Double.parseDouble(String.valueOf(value));}catch(NumberFormatException ignored){}
            if(same)drafts.remove(key);else drafts.put(key,value);
            // Do not rebuild the grid or change the focused input while typing.
            updateManualControls();screenNotice.setText(drafts.size()+" manual changes · not sent or saved");
        }catch(Exception e){screenNotice.setText("This field is not editable.");}
    }
    private Object validatedManualValue(int row,int column,Object raw)throws Exception{
        JSONObject col=workspaceGrid.getJSONArray("columns").getJSONObject(column-4),cell=workspaceGrid.getJSONArray("cells").getJSONArray(row).getJSONObject(column);
        if(cell.optBoolean("readonly",true)||cell.optBoolean("disabled",true)||cell.optBoolean("unavailable",true))throw new IllegalArgumentException("Read-only cell");
        if(MobileMarkGrid.absent(col.getString("label"))){if(!(raw instanceof Boolean))throw new IllegalArgumentException("Invalid checkbox");return raw;}
        String v=String.valueOf(raw).trim();
        if(!v.matches("[0-9]+(?:[.][0-9]+)?"))throw new IllegalArgumentException("Enter a number in every changed mark cell.");
        double n=Double.parseDouble(v),max=cell.optDouble("max",Double.NaN);
        if(!Double.isFinite(n)||n<0||Double.isFinite(max)&&n>max)throw new IllegalArgumentException("Marks exceed allowed limit.");
        String h=col.optString("label").toLowerCase(java.util.Locale.ROOT);
        if(h.startsWith("no.")&&(n!=Math.floor(n)||n>5000))throw new IllegalArgumentException("Invalid learning achievement count.");
        return n;
    }
    private boolean validManualDraft(){
        if(drafts.isEmpty()||drafts.size()>1500)return false;
        try{for(java.util.Map.Entry<String,Object> e:drafts.entrySet()){String[] k=e.getKey().split(":");validatedManualValue(Integer.parseInt(k[0]),Integer.parseInt(k[1]),e.getValue());}return true;}
        catch(Exception e){if(screenNotice!=null)screenNotice.setText("Check changed mark cells: "+e.getMessage());return false;}
    }
    private void confirmManualApply(){
        if(!manualMode||drafts.isEmpty()||workspaceBusy||paused||!workspaceAuthorized||workspaceGrid==null||!validManualDraft())return;
        new AlertDialog.Builder(this).setTitle("Apply manual edits to IEMIS?").setMessage(drafts.size()+" edited fields only. Fresh form and Admin session are verified. Official Save remains manual.").setNegativeButton("Cancel",null).setPositiveButton("Apply",(d,w)->applyManualDrafts()).show();
    }
    private void applyManualDrafts(){
        if(!manualMode||drafts.isEmpty()||workspaceBusy||paused||!workspaceAuthorized||workspaceGrid==null||!validManualDraft())return;
        final JSONObject grid=workspaceGrid;WebView portal=workspace.portal.get();
        if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){recoverWorkspaceRead(workspacePrepare);screenNotice.setText("SMSS Login unavailable");return;}
        try{
            JSONArray edits=new JSONArray();for(java.util.Map.Entry<String,Object> e:drafts.entrySet()){String[] k=e.getKey().split(":");edits.put(new JSONObject().put("row",Integer.parseInt(k[0])).put("column",Integer.parseInt(k[1])).put("value",validatedManualValue(Integer.parseInt(k[0]),Integer.parseInt(k[1]),e.getValue())));}
            workspaceBusy=true;workspaceFetch.setEnabled(false);workspaceFill.setEnabled(false);workspaceRead.setEnabled(false);subjectPicker.setEnabled(false);updateManualControls();
            String body="if(location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)return {allowed:false};const s=await globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__();return {allowed:current()&&s?.admin===true&&s?.active===true&&/^(?:20|21)[0-9]{2}$/.test(s?.year)&&s?.id==="+JSONObject.quote(workspace.sessionId)+"&&s?.schoolCode==="+JSONObject.quote(workspace.school)+"};";
            refreshCall=new AsyncPageCall(portal);refreshCall.start(body,(packet,error)->{
                refreshCall=null;if(paused||isFinishing()||isDestroyed()||workspaceGrid!=grid)return;
                if(error!=null||packet==null||!packet.optBoolean("allowed")){recoverWorkspaceRead(workspacePrepare);screenNotice.setText("Admin verification failed. No edits sent.");return;}
                fullView=false;showOfficialPane();
                browser.applyManualMarks(workspace.school,grid,edits,(result,fail)->{
                    if(paused||isFinishing()||isDestroyed())return;
                    if(fail!=null){recoverWorkspaceRead(workspacePrepare);screenNotice.setText(fail);return;}
                    clearWorkspaceReview();filled=true;workspaceRead.setEnabled(true);screenNotice.setText("Manual edits applied to official form. Check marks and Save in IEMIS only if authorized.");
                });
            });
        }catch(Exception e){recoverWorkspaceRead(workspacePrepare);screenNotice.setText("Manual Apply unavailable.");}
    }
    // Preserve the already open form. Never call official Load during Fill.
    // If genuine Load evidence is missing, ask the operator to Load once.
    private void verifyCurrentForFill(TextView notice,Button prepare,Button review,String school){
        if(!direct()||!workspaceAuthorized||workspaceBusy||paused||!marksGrid(workspaceGrid))return;
        final JSONObject prior=workspaceGrid;
        final String subject=selectedSubject;
        workspaceBusy=true;workspaceFill.setEnabled(false);workspaceFetch.setEnabled(false);review.setEnabled(false);
        if(subjectPicker!=null)subjectPicker.setEnabled(false);
        fullView=false;showOfficialPane();
        notice.setText("Checking current IEMIS form without Load or refresh…");
        fillStage("Verifying current IEMIS form and selected subjects…\nNo Load or Refresh.");
        browser.verifyCurrentForm(school,(grid,error)->{
            if(paused||isFinishing()||isDestroyed()||workspaceGrid!=prior)return;
            workspaceBusy=false;review.setEnabled(true);
            if(error!=null||grid==null||!grid.optBoolean("loadVerified",false)){
                clearWorkspaceReview();browser.observeOfficialForm();
                workspaceRecovery.setVisibility(View.VISIBLE);
                notice.setText((error==null?"IEMIS Load not verified.":error)+" Press Verify current IEMIS to reconnect reader if needed. No automatic refresh or Fill.");
                fillResult(false,notice.getText().toString()+"\nNo marks filled.");
                return;
            }
            try{
                JSONObject a=prior.getJSONObject("context"),b=grid.getJSONObject("context");
                boolean same=marksGrid(grid);
                for(String k:new String[]{"schoolCode","year","className","term","section"})same=same&&a.optString(k).equals(b.optString(k));
                JSONArray ac=prior.getJSONArray("columns"),bc=grid.getJSONArray("columns"),ar=prior.getJSONArray("rows"),br=grid.getJSONArray("rows");
                same=same&&ac.length()==bc.length()&&ar.length()==br.length();
                for(int c=0;same&&c<ac.length();c++){JSONObject x=ac.getJSONObject(c),y=bc.getJSONObject(c);same=x.optString("subject").equals(y.optString("subject"))&&x.optString("label").equals(y.optString("label"));}
                for(int r=0;same&&r<ar.length();r++)for(int c=0;same&&c<4;c++)same=ar.getJSONArray(r).optString(c).equals(br.getJSONArray(r).optString(c));
                clearWorkspaceReview();showCapture(grid,notice);
                if(!same){notice.setText("IEMIS scope changed. Review the current form and Read SMSS again. No values filled.");fillResult(false,notice.getText().toString());return;}
                selectedSubject=subject;subjectPicker.setText(subject.isEmpty()?"All Subjects":subject);
                offerFillAfterRead=true;fillStage("Reading saved SMSS marks and preparing comparison…");fetchWorkspace(notice,prepare,review);
            }catch(Exception e){recoverWorkspaceRead(prepare);notice.setText("Current IEMIS form could not be verified. Read again; no values filled.");fillResult(false,notice.getText().toString());}
        });
    }
    private void refreshAndFill(SmssIemisBrowserPlugin.FillRequest request,TextView notice,Button prepare,String subject){
        if(paused||filled||(direct()&&!workspaceAuthorized)){recoverWorkspaceRead(prepare);closeFillProgress();return;}
        WebView portal=request.portal.get();
        if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){notice.setText("SMSS Login unavailable");recoverWorkspaceRead(prepare);fillResult(false,"SMSS Login unavailable. No marks filled.");return;}
        try{
            String source;try(InputStream in=getAssets().open("smss-iemis-refresh.js");ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>1024*1024)throw new IllegalStateException();}source=new String(out.toByteArray(),StandardCharsets.UTF_8);
            }
            notice.setText("Rechecking saved SMSS marks and Admin session…");
            fillStage("Step 1 of 2 · Checking saved SMSS marks and Admin session…");
            String body="return await ("+source+")(JSON.parse("+JSONObject.quote(request.handoff.toString())+"),"+JSONObject.quote(request.sessionId)+",current,"+JSONObject.quote(subject)+","+(workspaceGrid==null?"null":"JSON.parse("+JSONObject.quote(workspaceGrid.toString())+")")+");";
            refreshCall=new AsyncPageCall(portal,90000);refreshCall.start(body,(packet,error)->{
                refreshCall=null;if(paused||isFinishing()||isDestroyed())return;
                if(error!=null||packet==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){notice.setText(error!=null&&error.contains("expired")?"F01: Fresh SMSS Read timed out. Read again.":"F02: Saved marks or Admin session could not be verified. Read again.");recoverWorkspaceRead(prepare);fillResult(false,notice.getText().toString()+"\nNo marks filled.");return;}
                fullView=false;showOfficialPane();
                fillStage("Step 2 of 2 · Filling and checking IEMIS marks…\nDo not close the app. No automatic Save.");
                browser.fillObservedMarks(request.school,packet,(result,fillError)->{
                    if(paused||isFinishing()||isDestroyed())return;
                    if(fillError!=null){notice.setText(fillError);recoverWorkspaceRead(prepare);fillResult(false,fillError+"\nDo not Save until the official form is checked.");return;}
                    filled=true;workspaceBusy=false;if(direct()&&workspaceRead!=null)workspaceRead.setEnabled(true);notice.setText("Fill complete. Review all marks on this official form. Save only using IEMIS itself if authorized.");
                    fillResult(true,result.optInt("students")+" students • "+result.optInt("changes")+" fields filled and verified.\n\nMarks are filled in the official form only. Save has NOT been pressed. Review before saving.");
                });
            });
        }catch(Exception e){notice.setText("Native refresh unavailable. Read IEMIS again.");recoverWorkspaceRead(prepare);fillResult(false,notice.getText().toString());}
    }
    @Override protected void onResume(){
        super.onResume();paused=false;
        if(workspacePrepare!=null&&!filled)workspacePrepare.setEnabled(true);
        if(!direct()||browser==null)return;
        WebView portal=workspace.portal.get();
        workspaceAuthorized=false;browser.view().setVisibility(View.INVISIBLE);
        if(portal==null||!ConnectorBrowser.allowed(ConnectorBrowser.Site.PORTAL,portal.getUrl())){finish();return;}
        String body="if(location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)return {allowed:false};const s=await globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__();return {allowed:current()&&s?.admin===true&&s?.active===true&&/^(?:20|21)[0-9]{2}$/.test(s?.year)&&s?.id==="+JSONObject.quote(workspace.sessionId)+"&&s?.schoolCode==="+JSONObject.quote(workspace.school)+"};";
        refreshCall=new AsyncPageCall(portal);refreshCall.start(body,(value,error)->{
            refreshCall=null;
            if(paused||isFinishing()||isDestroyed())return;
            if(error!=null||value==null||!value.optBoolean("allowed")){finish();return;}
            workspaceAuthorized=true;browser.view().setVisibility(View.VISIBLE);
            if(workspaceRead!=null)workspaceRead.setEnabled(true);
            if(workspaceRecovery!=null)workspaceRecovery.setEnabled(true);
            browser.observeOfficialForm();
        });
    }
    @Override protected void onPause() {
        stopTrainingRecording();paused=true;closeFillProgress();closeExcelCodec();if(!excelPickerActive){pendingExcelBytes=null;exportExcelBytes=null;}workspaceAuthorized=false;clearWorkspaceReview();if(refreshCall!=null){refreshCall.cancel();refreshCall=null;}
        if (browser != null) {if(direct())browser.view().setVisibility(View.INVISIBLE);browser.suspend();}
        super.onPause();
    }
    @Override protected void onDestroy() {
        stopTrainingRecording();closeFillProgress();closeExcelCodec();pendingExcelBytes=null;exportExcelBytes=null;SmssIemisBrowserPlugin.forgetWorkspace(this);
        if (browser != null) { browser.destroy(); browser = null; }
        super.onDestroy();
    }
}
