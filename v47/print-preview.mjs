// Shared print helper for V47 salary and accounts pages: opens a print window, or, where
// pop-ups are blocked (phones, embedded views), shows the same page inside this page.
// A phone shows the whole A4 page across its screen; two fingers enlarge it. Printing is unchanged.
const landscapePage=html=>/@page[^}]*landscape/.test(html);
export const paperWidth=html=>landscapePage(html)?1123:794;
const phoneFit=html=>'<script>(()=>{if(Math.min(screen.width,screen.height)>700)return;let m=document.querySelector("meta[name=viewport]");if(!m){m=document.createElement("meta");m.name="viewport";document.head.append(m)}const fit=w=>{m.content="width="+w+",initial-scale="+Math.min(1,screen.width/w).toFixed(4)+",minimum-scale=.1"};fit('+paperWidth(html)+');addEventListener("load",()=>{const w=document.documentElement.scrollWidth;if(w>'+(paperWidth(html)+2)+')fit(w)})})()<\/script>';
export function openPrintable(html,title='Print'){
 const auto=html.replace('</body>',()=>phoneFit(html)+'<script>onload=()=>setTimeout(()=>print(),300)<\/script></body>');
 let w=null;try{w=open('','_blank')}catch{}
 if(w){w.document.write(auto);w.document.close();return true}
 document.getElementById('smssPrintOverlay')?.remove();
 const box=document.createElement('div');box.id='smssPrintOverlay';
 box.style.cssText='position:fixed;inset:0;z-index:9999;background:#0008;display:flex;flex-direction:column;padding:10px;gap:8px';
 const bar=document.createElement('div');bar.style.cssText='display:flex;gap:8px;align-items:center;background:#fff;border-radius:8px;padding:8px';
 const t=document.createElement('strong');t.textContent=title;t.style.flex='1';
 // On a narrow screen the page keeps its paper width and is scaled down as a whole.
 const view=document.createElement('div');view.style.cssText='flex:1;min-height:0;width:100%;overflow:hidden;background:#fff;border-radius:8px';
 const frame=document.createElement('iframe');frame.style.cssText='display:block;width:100%;height:100%;background:#fff;border:0;transform-origin:0 0';frame.title=title;frame.srcdoc=html;
 const fit=()=>{
  if(!box.isConnected){removeEventListener('resize',fit);return}
  let paper=paperWidth(html);const room=view.clientWidth;
  if(room>=paper){frame.style.width=frame.style.height='100%';frame.style.transform='';return}
  frame.style.width=paper+'px';const natural=frame.contentDocument?.documentElement?.scrollWidth||0;if(natural>paper)paper=natural;
  const scale=room/paper;frame.style.width=paper+'px';frame.style.height=view.clientHeight/scale+'px';frame.style.transform='scale('+scale+')';
 };
 frame.onload=fit;addEventListener('resize',fit);
 const pr=document.createElement('button');pr.type='button';pr.textContent='प्रिन्ट';pr.onclick=()=>{try{frame.contentWindow.focus();frame.contentWindow.print()}catch{}};
 const close=document.createElement('button');close.type='button';close.textContent='बन्द गर्नुहोस्';close.onclick=()=>{removeEventListener('resize',fit);box.remove()};
 for(const b of [pr,close])b.style.cssText='min-height:44px;padding:8px 12px;border:1px solid #bcd2e8;border-radius:8px;background:#e9f1fb;color:#174f86;font:inherit;font-weight:600';
 view.append(frame);bar.append(t,pr,close);box.append(bar,view);document.body.append(box);fit();return false;
}
