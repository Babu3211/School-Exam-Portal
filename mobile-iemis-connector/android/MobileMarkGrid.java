package np.smss.iemis.mobile;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Locale;

/** Local native read-only table. No HTML, network, clipboard or editable marks. */
final class MobileMarkGrid {
    static final int BLUE=0xff125ba6, NAVY=0xff17395d, PALE=0xff194f85, LINE=0xffdce7f3, WHITE=Color.WHITE;
    private static final int[] TINT={0xffedf5ff,0xffeef8ef,0xfffff7e5,0xfff5efff,0xfffff0f2,0xffe8f8f8};
    private static final int[] HEAD={0xffd5e8ff,0xffd9efdc,0xfff8eac6,0xffe8ddf9,0xfff6dce2,0xffcceeee};
    private static final int[] EDGE={0xff87b6e8,0xff91be99,0xffd4b36b,0xffb39ad7,0xffd8a0ad,0xff83bdbf};
    private final ArrayList<android.view.View> pinned=new ArrayList<>();
    void pinIdentity(int offset){for(android.view.View v:pinned)v.setTranslationX(offset);}
    private void pin(android.view.View v){v.setElevation(dp(3));pinned.add(v);}
    void clear(){pinned.clear();table.removeAllViews();}
    // Compact pinned identity cells keep marks/months visible on small phones.
    // Retain the exact original text and expose the full name on tap.
    private TextView identityCell(String text,int index,int width,int height,int bg,boolean heading){
        TextView v=cell(text,width,height,bg,NAVY,heading||index==1,index==1);
        v.setPadding(dp(index<2?3:4),dp(2),dp(index<2?3:4),dp(2));
        v.setTextSize(index<2?12:11);
        v.setMaxLines(index==1?3:2);
        v.setEllipsize(android.text.TextUtils.TruncateAt.END);
        v.setContentDescription(text);
        if(index==1&&!heading)v.setOnClickListener(view->new android.app.AlertDialog.Builder(context).setTitle("Student Name").setMessage(text).setPositiveButton("OK",null).show());
        return v;
    }
    private void edge(android.view.View v,int color,int bg){
        android.graphics.drawable.GradientDrawable base=new GradientDrawable();base.setColor(bg);base.setStroke(dp(1),LINE);
        android.graphics.drawable.GradientDrawable stripe=new GradientDrawable();stripe.setColor(color);
        android.graphics.drawable.LayerDrawable layers=new android.graphics.drawable.LayerDrawable(new android.graphics.drawable.Drawable[]{base,stripe});
        layers.setLayerWidth(1,dp(3));layers.setLayerGravity(1,Gravity.LEFT|Gravity.FILL_VERTICAL);v.setBackground(layers);
    }
    static final int PAGE_SIZE=15;
    interface CellEditor {void edit(int row,int column,Object value,boolean absent);}
    private final Context context;
    private final LinearLayout table;
    MobileMarkGrid(Context c,LinearLayout t){context=c;table=t;}
    int dp(int n){return Math.round(n*context.getResources().getDisplayMetrics().density);}
    static String value(Object v){
        return v==null||v==JSONObject.NULL||String.valueOf(v).isEmpty()?"—":String.valueOf(v).replaceAll("[\\r\\n\\t]"," ");
    }
    static String label(String v){
        String s=v.toLowerCase(Locale.ROOT).replaceAll("[^a-z]","");
        if(s.equals("isabsent"))return "Is Absent";
        if(s.startsWith("nooflearning"))return "No. of Learning Achievement";
        if(s.startsWith("obtainedlearning"))return "Obtained Learning Achievement";
        return v;
    }
    static boolean absent(String v){return v.toLowerCase(Locale.ROOT).replaceAll("[^a-z]","").equals("isabsent");}
    static String shown(Object v,String heading){
        if(absent(heading)){
            String s=value(v);
            if(s.equalsIgnoreCase("true")||s.equalsIgnoreCase("yes")||s.equals("1"))return "☑";
            if(s.equalsIgnoreCase("false")||s.equalsIgnoreCase("no")||s.equals("0"))return "☐";
        }
        return value(v);
    }
    private TextView cell(String text,int width,int height,int bg,int fg,boolean bold,boolean left){
        TextView v=new TextView(context);v.setText(text);v.setTextSize(13);v.setTextColor(fg);
        v.setGravity(left?Gravity.CENTER_VERTICAL|Gravity.START:Gravity.CENTER);
        v.setPadding(dp(7),dp(4),dp(7),dp(4));
        if(bold)v.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        GradientDrawable border=bg==BLUE?new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{0xff2879cb,0xff125ba6}):new GradientDrawable();if(bg!=BLUE)border.setColor(bg);border.setStroke(dp(1),LINE);v.setBackground(border);
        v.setLayoutParams(new LinearLayout.LayoutParams(dp(width),dp(height)));
        return v;
    }
    private LinearLayout row(){LinearLayout r=new LinearLayout(context);r.setOrientation(LinearLayout.HORIZONTAL);table.addView(r,new LinearLayout.LayoutParams(-2,-2));return r;}
    static int componentWidth(String s){if(absent(s))return 72;return label(s).toLowerCase(Locale.ROOT).contains("learning")?144:104;}
    // Measure the entire wrapped heading at the actual device font scale,
    // then share the largest height across every cell of that header row.
    private TextView fullHeading(String text,int width,int bg,int fg){
        TextView v=cell(text,width,60,bg,fg,true,false);
        v.setTextSize(12);v.setPadding(dp(5),dp(5),dp(5),dp(5));
        v.setSingleLine(false);v.setMaxLines(Integer.MAX_VALUE);v.setEllipsize(null);
        v.setContentDescription(text);
        return v;
    }
    private void fitHeaderRow(LinearLayout row,int minHeight){
        int height=dp(minHeight);
        for(int i=0;i<row.getChildCount();i++){
            android.view.View v=row.getChildAt(i);
            v.measure(android.view.View.MeasureSpec.makeMeasureSpec(v.getLayoutParams().width,android.view.View.MeasureSpec.EXACTLY),android.view.View.MeasureSpec.makeMeasureSpec(0,android.view.View.MeasureSpec.UNSPECIFIED));
            height=Math.max(height,v.getMeasuredHeight());
        }
        for(int i=0;i<row.getChildCount();i++){
            android.view.View v=row.getChildAt(i);ViewGroup.LayoutParams p=v.getLayoutParams();p.height=height;v.setLayoutParams(p);
        }
    }
    int render(JSONObject grid,boolean compared,String selected,int page,java.util.Map<String,Object> drafts,CellEditor editor)throws Exception{
        JSONArray columns=grid.getJSONArray("columns"),rows=grid.getJSONArray("rows");
        JSONArray original=compared?grid.getJSONArray("originalRows"):rows,source=compared?grid.getJSONArray("sourceValues"):null;
        ArrayList<Integer> visible=new ArrayList<>();
        boolean attendance="attendance".equals(grid.optString("mode"));
        for(int i=0;i<columns.length();i++){
            JSONObject col=columns.getJSONObject(i);
            if(selected.isEmpty()||selected.equals(col.getString(attendance?"label":"subject")))visible.add(i);
        }
        if(visible.isEmpty())throw new IllegalStateException("No visible columns");
        int pages=Math.max(1,(rows.length()+PAGE_SIZE-1)/PAGE_SIZE);
        if(page<0||page>=pages)throw new IllegalArgumentException("Page");
        clear();
        java.util.LinkedHashMap<String,Integer> tones=new java.util.LinkedHashMap<>();
        for(int i=0;i<columns.length();i++){String name=columns.getJSONObject(i).getString("subject");if(!tones.containsKey(name))tones.put(name,tones.size()%6);}
        int[] widths={28,94,100,72};String[] identities={"S.N","Student Name","Regd. No.","Symbol No."};
        LinearLayout groups=row();
        groups.addView(fullHeading("Student details",widths[0]+widths[1]+widths[2]+widths[3],BLUE,WHITE));
        for(int p=0;p<visible.size();){
            JSONObject c=columns.getJSONObject(visible.get(p));String subject=c.getString("subject");
            int width=0,q=p;
            while(q<visible.size()&&subject.equals(columns.getJSONObject(visible.get(q)).getString("subject"))){
                width+=componentWidth(columns.getJSONObject(visible.get(q)).getString("label"));q++;
            }
            int tone=tones.get(subject);TextView group=fullHeading(subject,width,HEAD[tone],NAVY);edge(group,EDGE[tone],HEAD[tone]);groups.addView(group);p=q;
        }
        fitHeaderRow(groups,32);
        LinearLayout header=row();
        for(int i=0;i<4;i++){TextView identity=identityCell(identities[i],i,widths[i],60,0xffdbeaff,true);header.addView(identity);if(i<2)pin(identity);}
        String previous="";for(int i:visible){JSONObject c=columns.getJSONObject(i);String h=c.getString("label"),subject=c.getString("subject");int tone=tones.get(subject);TextView heading=fullHeading(label(h),componentWidth(h),HEAD[tone],NAVY);if(!subject.equals(previous))edge(heading,EDGE[tone],HEAD[tone]);header.addView(heading);previous=subject;}
        fitHeaderRow(header,60);
        for(int r=page*PAGE_SIZE;r<Math.min(rows.length(),(page+1)*PAGE_SIZE);r++){
            JSONArray values=rows.getJSONArray(r),before=original.getJSONArray(r);
            JSONArray saved=compared?source.getJSONArray(r):null;
            LinearLayout line=row();int bg=r%2==0?WHITE:0xfff7faff, height=compared?76:44;
            for(int i=0;i<4;i++){TextView identity=identityCell(value(values.opt(i)),i,widths[i],height,bg,false);line.addView(identity);if(i<2)pin(identity);}
            String lastSubject="";
            for(int i:visible){
                JSONObject col=columns.getJSONObject(i);String h=col.getString("label"),subject=col.getString("subject");int tone=tones.get(subject);boolean start=!subject.equals(lastSubject);lastSubject=subject;
                Object v=values.opt(i+4),old=before.opt(i+4),smss=compared?saved.opt(i):null;
                String key=r+":"+(i+4);boolean drafted=drafts.containsKey(key);
                if(drafted)v=drafts.get(key);
                boolean changed=drafted||compared&&!shown(v,h).equals(shown(old,h));
                String text=shown(v,h);
                if(compared)text+="\nSMSS: "+shown(smss,h)+"\nIEMIS: "+shown(old,h);
                JSONObject descriptor=grid.optJSONArray("cells")==null?null:grid.getJSONArray("cells").getJSONArray(r).optJSONObject(i+4);
                boolean editable=editor!=null&&descriptor!=null&&!descriptor.optBoolean("readonly",true)&&!descriptor.optBoolean("disabled",true)&&!descriptor.optBoolean("unavailable",true)&&!h.trim().equalsIgnoreCase("Full Marks");
                int tint=changed?0xffd6eaff:TINT[tone];TextView field=cell(text,componentWidth(h),height,tint,changed||editable?BLUE:NAVY,changed,false);
                if(start||changed)edge(field,changed?0xff2677d5:EDGE[tone],tint);
                if(editable){
                    final int rr=r,cc=i+4;
                    if(absent(h)){
                        android.widget.CheckBox tick=new android.widget.CheckBox(context);tick.setButtonTintList(android.content.res.ColorStateList.valueOf(BLUE));tick.setGravity(Gravity.CENTER);tick.setPadding(dp(18),0,0,0);tick.setBackground(field.getBackground());tick.setLayoutParams(field.getLayoutParams());
                        tick.setChecked("☑".equals(shown(v,h)));tick.setContentDescription(label(h)+" "+value(values.opt(1)));
                        tick.setOnCheckedChangeListener((button,on)->editor.edit(rr,cc,on,true));line.addView(tick);
                    }else{
                        android.widget.EditText input=new android.widget.EditText(context);
                        input.setSingleLine(true);input.setTextSize(14);input.setTextColor(NAVY);input.setGravity(Gravity.CENTER);input.setSelectAllOnFocus(true);
                        input.setInputType(android.text.InputType.TYPE_CLASS_NUMBER|android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL);
                        input.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_NEXT);input.setPadding(dp(4),0,dp(4),0);
                        input.setBackground(field.getBackground());input.setLayoutParams(field.getLayoutParams());input.setText(v==null||v==JSONObject.NULL?"":String.valueOf(v));
                        input.setContentDescription(label(h)+" "+value(values.opt(1)));
                        input.addTextChangedListener(new android.text.TextWatcher(){
                            public void beforeTextChanged(CharSequence text,int start,int count,int after){}
                            public void onTextChanged(CharSequence text,int start,int before,int count){editor.edit(rr,cc,text.toString(),false);}
                            public void afterTextChanged(android.text.Editable text){}
                        });line.addView(input);
                    }
                }else line.addView(field);
            }
        }
        return pages;
    }
}
