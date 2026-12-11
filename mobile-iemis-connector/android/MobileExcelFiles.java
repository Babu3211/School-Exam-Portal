package np.smss.iemis.mobile;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipEntry;

/** Local, bounded XLSX codec. No network, script bridge, or file persistence. */
final class MobileExcelFiles {
    static final int MAX_BYTES=524288;
    private static final String ORIGIN="https://smss-excel.invalid/";
    private final Context context;
    private WebView web;
    private AsyncPageCall operation;
    private boolean started,closed;
    MobileExcelFiles(Context context){this.context=context;}
    static byte[] readFile(Context context,Uri uri)throws Exception{
        if(uri==null||!"content".equals(uri.getScheme()))throw new IOException("Select a local XLSX");
        byte[] bytes;
        try(InputStream in=context.getContentResolver().openInputStream(uri);ByteArrayOutputStream out=new ByteArrayOutputStream()){
            if(in==null)throw new IOException("File unavailable");
            byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(out.size()+n>MAX_BYTES)throw new IOException("File exceeds 512 KiB");out.write(b,0,n);}
            bytes=out.toByteArray();
        }
        validateZip(bytes);return bytes;
    }
    static void validateZip(byte[] bytes)throws Exception{
        if(bytes==null||bytes.length<4||bytes.length>MAX_BYTES||bytes[0]!=80||bytes[1]!=75)throw new IOException("Invalid XLSX");
        int total=0,count=0;HashSet<String> seen=new HashSet<>();
        try(ZipInputStream zip=new ZipInputStream(new ByteArrayInputStream(bytes))){
            ZipEntry entry;byte[] b=new byte[8192];
            while((entry=zip.getNextEntry())!=null){
                String name=entry.getName(),lower=name.toLowerCase(java.util.Locale.ROOT);
                if(++count>200||!seen.add(name)||name.startsWith("/")||name.contains("..")||name.contains("\\")||lower.matches(".*(vbaproject|externallinks|embeddings|activex).*"))throw new IOException("Unsupported XLSX member");
                int size=0,n;boolean rel=lower.endsWith(".rels");
                ByteArrayOutputStream relation=rel?new ByteArrayOutputStream():null;
                while((n=zip.read(b))!=-1){
                    size+=n;total+=n;if(size>12*1024*1024||total>25*1024*1024||rel&&size>131072)throw new IOException("Oversized workbook");
                    if(rel)relation.write(b,0,n);
                }
                if(rel&&new String(relation.toByteArray(),StandardCharsets.UTF_8).toLowerCase(java.util.Locale.ROOT).matches("(?s).*targetmode\\s*=\\s*['\"]external['\"].*"))throw new IOException("External workbook link");
                zip.closeEntry();
            }
        }
        if(!seen.contains("[Content_Types].xml")||!seen.contains("xl/workbook.xml"))throw new IOException("Invalid workbook");
    }
    void run(JSONObject options,byte[] bytes,AsyncPageCall.Result callback){
        try{
            if(bytes!=null){validateZip(bytes);options.put("base64",android.util.Base64.encodeToString(bytes,android.util.Base64.NO_WRAP));}
            final String arg=JSONObject.quote(options.toString());
            web=new WebView(context);
            web.getSettings().setJavaScriptEnabled(true);
            web.getSettings().setAllowFileAccess(false);
            web.getSettings().setAllowContentAccess(false);
            web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
            web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            web.setWebViewClient(new WebViewClient(){
                @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return true;}
                @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                    String u=req.getUrl().toString(),asset=null;
                    if(u.equals(ORIGIN+"excel.js"))asset="smss-exceljs.js";
                    if(u.equals(ORIGIN+"transfer.js"))asset="smss-excel-transfer.js";
                    if(u.equals(ORIGIN+"codec.js"))asset="smss-excel-codec.js";
                    try{if(asset!=null&&"GET".equals(req.getMethod()))return new WebResourceResponse("application/javascript","UTF-8",context.getAssets().open(asset));}catch(Exception ignored){}
                    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                }
                @Override public void onPageFinished(WebView view,String url){
                    if(closed||started)return;started=true;
                    if(!url.startsWith(ORIGIN)){finish(callback,null,"Local Excel page unavailable");return;}
                    operation=new AsyncPageCall(web,90000);
                    operation.start("if(location.origin!=='https://smss-excel.invalid'||window.top!==window||!globalThis.ExcelJS||!globalThis.SmssIemisTransfer||!globalThis.SMSSExcel)throw Error('Local XLSX engine unavailable');try{return await globalThis.SMSSExcel(JSON.parse("+arg+"));}catch(e){return {excelError:String(e.message||e).slice(0,240)};}",(value,error)->finish(callback,value,error));
                }
            });
            web.loadDataWithBaseURL(ORIGIN,"<!doctype html><meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self'; connect-src 'none'\"><script src=transfer.js></script><script src=excel.js></script><script src=codec.js></script>", "text/html","UTF-8",null);
        }catch(Exception e){finish(callback,null,"Local Excel operation unavailable");}
    }
    private void finish(AsyncPageCall.Result callback,JSONObject value,String error){
        if(closed)return;close();callback.done(value,error);
    }
    void close(){if(closed)return;closed=true;if(operation!=null){operation.cancel();operation=null;}if(web!=null){web.stopLoading();web.destroy();web=null;}}
}
