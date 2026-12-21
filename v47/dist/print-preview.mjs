// Shared print helper for V47 salary and accounts pages: opens a print window, or, where
// pop-ups are blocked (phones, embedded views), shows the same page inside this page.
export function openPrintable(html,title='Print'){
 const auto=html.replace('</body>','<script>onload=()=>setTimeout(()=>print(),300)<\/script></body>');
 let w=null;try{w=open('','_blank')}catch{}
 if(w){w.document.write(auto);w.document.close();return true}
 document.getElementById('smssPrintOverlay')?.remove();
 const box=document.createElement('div');box.id='smssPrintOverlay';
 box.style.cssText='position:fixed;inset:0;z-index:9999;background:#0008;display:flex;flex-direction:column;padding:10px;gap:8px';
 const bar=document.createElement('div');bar.style.cssText='display:flex;gap:8px;align-items:center;background:#fff;border-radius:8px;padding:8px';
 const t=document.createElement('strong');t.textContent=title;t.style.flex='1';
 const frame=document.createElement('iframe');frame.style.cssText='flex:1;width:100%;background:#fff;border:0;border-radius:8px';frame.title=title;frame.srcdoc=html;
 const pr=document.createElement('button');pr.type='button';pr.textContent='प्रिन्ट';pr.onclick=()=>{try{frame.contentWindow.focus();frame.contentWindow.print()}catch{}};
 const close=document.createElement('button');close.type='button';close.textContent='बन्द गर्नुहोस्';close.onclick=()=>box.remove();
 bar.append(t,pr,close);box.append(bar,frame);document.body.append(box);return false;
}
