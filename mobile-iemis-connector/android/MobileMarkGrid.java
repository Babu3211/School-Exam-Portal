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
    static final int BLUE=0xff662cb5, NAVY=0xff241744, PALE=0xff6846a6, LINE=0xffd8cfea, WHITE=Color.WHITE;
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
        GradientDrawable border=bg==BLUE?new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{0xff8044c1,0xff51228d}):new GradientDrawable();if(bg!=BLUE)border.setColor(bg);border.setStroke(dp(1),LINE);v.setBackground(border);
        v.setLayoutParams(new LinearLayout.LayoutParams(dp(width),dp(height)));
        return v;
    }
    private LinearLayout row(){LinearLayout r=new LinearLayout(context);r.setOrientation(LinearLayout.HORIZONTAL);table.addView(r,new LinearLayout.LayoutParams(-2,-2));return r;}
    static int componentWidth(String s){if(absent(s))return 72;return s.toLowerCase(Locale.ROOT).contains("learning")?116:88;}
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
        table.removeAllViews();
        int[] widths={40,138,144,94};String[] identities={"S.N","Student Name","Regd. No.","Symbol No."};
        LinearLayout groups=row();
        groups.addView(cell("Student details",widths[0]+widths[1]+widths[2]+widths[3],32,BLUE,WHITE,true,false));
        for(int p=0;p<visible.size();){
            JSONObject c=columns.getJSONObject(visible.get(p));String subject=c.getString("subject");
            int width=0,q=p;
            while(q<visible.size()&&subject.equals(columns.getJSONObject(visible.get(q)).getString("subject"))){
                width+=componentWidth(columns.getJSONObject(visible.get(q)).getString("label"));q++;
            }
            groups.addView(cell(subject,width,32,BLUE,WHITE,true,false));p=q;
        }
        LinearLayout header=row();
        for(int i=0;i<4;i++)header.addView(cell(identities[i],widths[i],54,PALE,WHITE,true,i==1));
        for(int i:visible){String h=columns.getJSONObject(i).getString("label");header.addView(cell(label(h),componentWidth(h),60,PALE,WHITE,true,false));}
        for(int r=page*PAGE_SIZE;r<Math.min(rows.length(),(page+1)*PAGE_SIZE);r++){
            JSONArray values=rows.getJSONArray(r),before=original.getJSONArray(r);
            JSONArray saved=compared?source.getJSONArray(r):null;
            LinearLayout line=row();int bg=r%2==0?WHITE:0xfff8f5ff, height=compared?76:44;
            for(int i=0;i<4;i++)line.addView(cell(value(values.opt(i)),widths[i],height,bg,NAVY,i==1,i==1));
            for(int i:visible){
                String h=columns.getJSONObject(i).getString("label");
                Object v=values.opt(i+4),old=before.opt(i+4),smss=compared?saved.opt(i):null;
                String key=r+":"+(i+4);boolean drafted=drafts.containsKey(key);
                if(drafted)v=drafts.get(key);
                boolean changed=drafted||compared&&!shown(v,h).equals(shown(old,h));
                String text=shown(v,h);
                if(compared&&smss!=null&&smss!=JSONObject.NULL)text+="\nSMSS: "+shown(smss,h)+"\nIEMIS: "+shown(old,h);
                JSONObject descriptor=grid.optJSONArray("cells")==null?null:grid.getJSONArray("cells").getJSONArray(r).optJSONObject(i+4);
                boolean editable=editor!=null&&descriptor!=null&&!descriptor.optBoolean("readonly",true)&&!descriptor.optBoolean("disabled",true)&&!descriptor.optBoolean("unavailable",true)&&!h.trim().equalsIgnoreCase("Full Marks");
                TextView field=cell(text,componentWidth(h),height,changed?0xffe7d9ff:editable?0xfff2eaff:bg,changed||editable?BLUE:NAVY,changed,false);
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
